-- ============================================================
-- Pedidos de canchas: ajustes de la revisión final de «Sumar una cancha»
-- 2026-12-10
-- ------------------------------------------------------------
-- 1. La fecha del pedido la pone el servidor. La policy de INSERT no miraba
--    created_at, así que un cliente podía mandar una fecha vieja y colarse
--    primero en la cola del panel (que ordena por fecha).
-- 2. El límite de 5 pendientes contaba sin lock: dos inserts simultáneos de la
--    misma persona podían pasar los dos con 4. Ahora toma un advisory lock
--    por persona dentro de la transacción antes de contar.
-- 3. Una ciudad no se marca cargada con una zona inactiva: la persona recibía
--    «Ya está X en TorneAR» y no la encontraba en la app.
-- ============================================================

CREATE OR REPLACE FUNCTION public.venue_requests_enforce_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  NEW.created_at := now();

  IF NEW.status = 'PENDIENTE' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('venue_requests:' || NEW.profile_id::text, 0));
    IF (
      SELECT count(*) FROM public.venue_requests
       WHERE profile_id = NEW.profile_id AND status = 'PENDIENTE'
    ) >= 5 THEN
      RAISE EXCEPTION 'VENUE_REQUEST_LIMIT: ya tenés 5 pedidos pendientes';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.venue_requests_enforce_limit() FROM PUBLIC, anon, authenticated;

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

  SELECT name INTO v_zone FROM public.zones WHERE id = p_zone_id AND is_active;
  IF v_zone IS NULL THEN
    RAISE EXCEPTION 'ZONE_REQUIRED: elegí una zona activa ya cargada';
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

REVOKE ALL ON FUNCTION public.admin_resolve_city_request(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_resolve_city_request(uuid, uuid) TO authenticated;
