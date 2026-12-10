-- ============================================================
-- Pedidos de canchas y ciudades: RPCs de admin, avisos y resumen · 10/12/2026
-- ------------------------------------------------------------
-- Las usa la página «Pedidos de canchas» del panel (dashboard/), con la
-- sesión del admin (nunca service_role). Son el ÚNICO camino que resuelve un
-- pedido y el único de este módulo que escribe en venues.
--
-- Cada resolución bloquea el pedido (FOR UPDATE) y exige PENDIENTE: si dos
-- admins aprueban a la vez, el segundo recibe NOT_PENDING y no se crea una
-- segunda cancha.
--
-- Avisos: ANUNCIO a quien pidió (data.kind = 'venue_request_result'); el push
-- sale por trg_dispatch_push. A los admins, un resumen diario a las 11 h de
-- Argentina (14:00 UTC) solo si hay pendientes (decisión de Agustín, 10/12:
-- ~14 pedidos por día hacían ruidoso un aviso por pedido).
--
-- Errores (el panel los traduce): NOT_AUTHORIZED, NOT_FOUND, NOT_PENDING,
-- WRONG_KIND, LOCATION_REQUIRED, OUT_OF_RANGE, INVALID_SOURCE, REASON_REQUIRED, NAME_INVALID,
-- ZONE_REQUIRED, FORMATS_REQUIRED, VENUE_NOT_FOUND.
-- ============================================================

-- ─── Helpers internos ────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.venue_request_require_admin()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_admin uuid;
BEGIN
  SELECT id INTO v_admin
    FROM public.profiles
   WHERE auth_user_id = auth.uid() AND is_admin = true;
  IF v_admin IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED: se requiere is_admin';
  END IF;
  RETURN v_admin;
END;
$function$;

REVOKE ALL ON FUNCTION public.venue_request_require_admin() FROM PUBLIC, anon, authenticated;

-- Bloquea el pedido y valida que exista, sea del tipo pedido y siga PENDIENTE.
CREATE OR REPLACE FUNCTION public.venue_request_lock_pending(p_id uuid, p_kind text)
RETURNS public.venue_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_req public.venue_requests;
BEGIN
  SELECT * INTO v_req FROM public.venue_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: no existe el pedido %', p_id;
  END IF;
  IF p_kind IS NOT NULL AND v_req.kind <> p_kind THEN
    RAISE EXCEPTION 'WRONG_KIND: el pedido es de tipo %', v_req.kind;
  END IF;
  IF v_req.status <> 'PENDIENTE' THEN
    RAISE EXCEPTION 'NOT_PENDING: el pedido ya está %', v_req.status;
  END IF;
  RETURN v_req;
END;
$function$;

REVOKE ALL ON FUNCTION public.venue_request_lock_pending(uuid, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.venue_request_notify(
  p_req public.venue_requests, p_status text, p_title text, p_body text
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
  INSERT INTO public.notifications (profile_id, type, title, body, data)
  VALUES (
    p_req.profile_id, 'ANUNCIO', p_title, p_body,
    jsonb_build_object('kind', 'venue_request_result', 'request_id', p_req.id, 'status', p_status)
  );
$function$;

REVOKE ALL ON FUNCTION public.venue_request_notify(public.venue_requests, text, text, text) FROM PUBLIC, anon, authenticated;

-- ─── Lectura ─────────────────────────────────────────────────────────────────
-- p_status: 'PENDIENTE' (más viejos primero) o 'RESUELTOS' (últimos 100).
CREATE OR REPLACE FUNCTION public.admin_list_venue_requests(p_status text DEFAULT 'PENDIENTE')
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.venue_request_require_admin();

  RETURN coalesce((
    SELECT jsonb_agg(row_json ORDER BY sort_key)
      FROM (
        SELECT
          row_number() OVER (
            ORDER BY CASE WHEN p_status = 'PENDIENTE' THEN r.created_at END ASC,
                     r.resolved_at DESC
          ) AS sort_key,
          jsonb_build_object(
            'id', r.id,
            'kind', r.kind,
            'name', r.name,
            'province', r.province,
            'zone_id', r.zone_id,
            'zone_name', z.name,
            'formats', to_jsonb(r.formats),
            'lat', r.lat,
            'lng', r.lng,
            'location_source', r.location_source,
            'maps_url', r.maps_url,
            'notes', r.notes,
            'status', r.status,
            'venue_id', r.venue_id,
            'venue_name', rv.name,
            'reject_reason', r.reject_reason,
            'created_at', r.created_at,
            'resolved_at', r.resolved_at,
            'requester', jsonb_build_object(
              'profile_id', p.id, 'username', p.username, 'full_name', p.full_name
            ),
            'nearby', CASE WHEN r.lat IS NULL THEN '[]'::jsonb ELSE coalesce((
              SELECT jsonb_agg(
                       jsonb_build_object('id', v.id, 'name', v.name, 'address', v.address,
                                          'distance_m', round(d.m))
                       ORDER BY d.m)
                FROM public.venues v
                CROSS JOIN LATERAL (
                  SELECT extensions.ST_Distance(
                    extensions.ST_SetSRID(extensions.ST_MakePoint(v.lng::float8, v.lat::float8), 4326)::extensions.geography,
                    extensions.ST_SetSRID(extensions.ST_MakePoint(r.lng::float8, r.lat::float8), 4326)::extensions.geography
                  ) AS m
                ) d
               WHERE v.is_active
                 -- Recorte previo barato (~1 km) antes de medir.
                 AND v.lat BETWEEN r.lat - 0.01 AND r.lat + 0.01
                 AND v.lng BETWEEN r.lng - 0.012 AND r.lng + 0.012
                 AND d.m < 300
            ), '[]'::jsonb) END
          ) AS row_json
        FROM public.venue_requests r
        JOIN public.profiles p ON p.id = r.profile_id
        LEFT JOIN public.zones z ON z.id = r.zone_id
        LEFT JOIN public.venues rv ON rv.id = r.venue_id
       WHERE CASE WHEN p_status = 'RESUELTOS' THEN r.status <> 'PENDIENTE'
                  ELSE r.status = p_status END
       ORDER BY CASE WHEN p_status = 'PENDIENTE' THEN r.created_at END ASC,
                r.resolved_at DESC
       LIMIT 100
      ) q
  ), '[]'::jsonb);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_count_pending_venue_requests()
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.venue_request_require_admin();
  RETURN (SELECT count(*)::int FROM public.venue_requests WHERE status = 'PENDIENTE');
END;
$function$;

-- ─── Ubicación: desde el link de Maps o corregida por el admin ───────────────
-- p_source: 'MAPS_LINK' cuando el panel la sacó del link que pegó la persona;
-- 'ADMIN' (default) cuando el admin la cargó o la corrigió a mano. Así el panel
-- puede decir de dónde salen las coordenadas antes de aprobar.
CREATE OR REPLACE FUNCTION public.admin_set_venue_request_location(
  p_id uuid, p_lat numeric, p_lng numeric, p_source text DEFAULT 'ADMIN'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_req public.venue_requests;
BEGIN
  PERFORM public.venue_request_require_admin();
  v_req := public.venue_request_lock_pending(p_id, 'CANCHA');

  IF p_source IS NULL OR p_source NOT IN ('ADMIN', 'MAPS_LINK')
     OR (p_source = 'MAPS_LINK' AND v_req.maps_url IS NULL) THEN
    RAISE EXCEPTION 'INVALID_SOURCE: origen de coordenadas inválido';
  END IF;

  IF p_lat IS NULL OR p_lng IS NULL
     OR p_lat NOT BETWEEN -56 AND -21 OR p_lng NOT BETWEEN -74 AND -53 THEN
    RAISE EXCEPTION 'OUT_OF_RANGE: las coordenadas no caen en Argentina';
  END IF;

  UPDATE public.venue_requests
     SET lat = p_lat, lng = p_lng, location_source = p_source
   WHERE id = p_id;
END;
$function$;

-- ─── Resoluciones ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_approve_venue_request(
  p_id uuid, p_name text, p_address text, p_zone_id uuid, p_formats public.team_format[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_admin uuid := public.venue_request_require_admin();
  v_req   public.venue_requests;
  v_name  text := btrim(coalesce(p_name, ''));
  v_zone  text;
  v_venue uuid;
BEGIN
  v_req := public.venue_request_lock_pending(p_id, 'CANCHA');

  IF v_req.lat IS NULL OR v_req.lng IS NULL THEN
    RAISE EXCEPTION 'LOCATION_REQUIRED: el pedido todavía no tiene coordenadas';
  END IF;
  IF char_length(v_name) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'NAME_INVALID: el nombre tiene que tener entre 2 y 80 caracteres';
  END IF;
  SELECT name INTO v_zone FROM public.zones WHERE id = p_zone_id;
  IF v_zone IS NULL THEN
    RAISE EXCEPTION 'ZONE_REQUIRED: elegí una zona válida';
  END IF;
  IF coalesce(cardinality(p_formats), 0) = 0 THEN
    RAISE EXCEPTION 'FORMATS_REQUIRED: elegí al menos un formato';
  END IF;

  INSERT INTO public.venues (name, address, zone_id, lat, lng, formats)
  VALUES (v_name, nullif(btrim(coalesce(p_address, '')), ''), p_zone_id, v_req.lat, v_req.lng, p_formats)
  RETURNING id INTO v_venue;

  UPDATE public.venue_requests
     SET status = 'APROBADO', venue_id = v_venue, resolved_by = v_admin, resolved_at = now()
   WHERE id = p_id;

  PERFORM public.venue_request_notify(
    v_req, 'APROBADO', 'Ya está tu cancha ✅',
    'Ya está «' || v_name || '» en ' || v_zone || ' 🙌 Buscala por nombre cuando armes el partido.'
  );

  RETURN v_venue;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_link_venue_request(p_id uuid, p_venue_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_admin uuid := public.venue_request_require_admin();
  v_req   public.venue_requests;
  v_venue text;
  v_zone  text;
BEGIN
  v_req := public.venue_request_lock_pending(p_id, 'CANCHA');

  SELECT v.name, z.name INTO v_venue, v_zone
    FROM public.venues v
    LEFT JOIN public.zones z ON z.id = v.zone_id
   WHERE v.id = p_venue_id AND v.is_active;
  IF v_venue IS NULL THEN
    RAISE EXCEPTION 'VENUE_NOT_FOUND: la cancha elegida no existe o está inactiva';
  END IF;

  UPDATE public.venue_requests
     SET status = 'YA_EXISTIA', venue_id = p_venue_id, resolved_by = v_admin, resolved_at = now()
   WHERE id = p_id;

  PERFORM public.venue_request_notify(
    v_req, 'YA_EXISTIA', 'Tu cancha ya estaba',
    'La cancha ya estaba como «' || v_venue || '»' || coalesce(' en ' || v_zone, '') || '.'
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_reject_venue_request(p_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_admin  uuid := public.venue_request_require_admin();
  v_req    public.venue_requests;
  v_reason text := rtrim(btrim(coalesce(p_reason, '')), '.');
BEGIN
  IF v_reason = '' THEN
    RAISE EXCEPTION 'REASON_REQUIRED: indicá el motivo';
  END IF;
  IF char_length(v_reason) > 300 THEN
    RAISE EXCEPTION 'REASON_REQUIRED: el motivo tiene que tener hasta 300 caracteres';
  END IF;

  v_req := public.venue_request_lock_pending(p_id, NULL);

  UPDATE public.venue_requests
     SET status = 'RECHAZADO', reject_reason = v_reason, resolved_by = v_admin, resolved_at = now()
   WHERE id = p_id;

  PERFORM public.venue_request_notify(
    v_req, 'RECHAZADO', 'No pudimos sumar tu pedido',
    'No pudimos sumar «' || v_req.name || '»: ' || v_reason || '.'
  );
END;
$function$;

-- Ciudad: la zona se carga por migración + scraper; esto la marca cargada y avisa.
CREATE OR REPLACE FUNCTION public.admin_resolve_city_request(p_id uuid, p_zone_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_admin  uuid := public.venue_request_require_admin();
  v_req    public.venue_requests;
  v_zone   text;
  v_count  integer;
BEGIN
  v_req := public.venue_request_lock_pending(p_id, 'CIUDAD');

  SELECT name INTO v_zone FROM public.zones WHERE id = p_zone_id;
  IF v_zone IS NULL THEN
    RAISE EXCEPTION 'ZONE_REQUIRED: elegí la zona ya cargada';
  END IF;

  SELECT count(*)::int INTO v_count FROM public.venues WHERE zone_id = p_zone_id AND is_active;

  UPDATE public.venue_requests
     SET status = 'APROBADO', zone_id = p_zone_id, resolved_by = v_admin, resolved_at = now()
   WHERE id = p_id;

  PERFORM public.venue_request_notify(
    v_req, 'APROBADO', 'Ya está tu ciudad ✅',
    'Ya está ' || v_zone || ' en TorneAR' ||
    CASE v_count WHEN 0 THEN '.' WHEN 1 THEN ' con 1 cancha.' ELSE ' con ' || v_count || ' canchas.' END
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_list_venue_requests(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_count_pending_venue_requests() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_venue_request_location(uuid, numeric, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_approve_venue_request(uuid, text, text, uuid, public.team_format[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_link_venue_request(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_reject_venue_request(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_resolve_city_request(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_list_venue_requests(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_count_pending_venue_requests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_venue_request_location(uuid, numeric, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_approve_venue_request(uuid, text, text, uuid, public.team_format[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_link_venue_request(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reject_venue_request(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolve_city_request(uuid, uuid) TO authenticated;

-- ─── Resumen diario a los admins ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.notify_admins_venue_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_pending integer;
  v_sent    integer;
BEGIN
  SELECT count(*)::int INTO v_pending FROM public.venue_requests WHERE status = 'PENDIENTE';
  IF v_pending = 0 THEN
    RETURN 0;
  END IF;

  INSERT INTO public.notifications (profile_id, type, title, body, data)
  SELECT p.id,
         'ANUNCIO',
         CASE v_pending WHEN 1 THEN 'Tenés 1 pedido de canchas para revisar'
                        ELSE 'Tenés ' || v_pending || ' pedidos de canchas para revisar' END,
         'Entrá al panel, en Pedidos de canchas.',
         jsonb_build_object('kind', 'venue_requests_digest', 'pending', v_pending)
    FROM public.profiles p
   WHERE p.is_admin = true;

  GET DIAGNOSTICS v_sent = ROW_COUNT;
  RETURN v_sent;
END;
$function$;

COMMENT ON FUNCTION public.notify_admins_venue_requests() IS
  'Sumar una cancha (10/12). Resumen diario (ANUNCIO + push) a cada admin con los pedidos PENDIENTE; no manda nada si no hay. Lo corre el cron notify-admins-venue-requests; devuelve cuántos avisos mandó.';

REVOKE ALL ON FUNCTION public.notify_admins_venue_requests() FROM PUBLIC, anon, authenticated;

-- 14:00 UTC = 11 h en Argentina, en :00 como pide 20260929170000 (Disk IO).
SELECT cron.schedule(
  'notify-admins-venue-requests',
  '0 14 * * *',
  $$SELECT public.notify_admins_venue_requests()$$
);
