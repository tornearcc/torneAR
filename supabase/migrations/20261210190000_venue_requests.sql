-- ============================================================
-- Pedidos de canchas y ciudades · 10/12/2026 («Sumar una cancha», punto 3)
-- ------------------------------------------------------------
-- Reemplaza el DM de Instagram de «¿No está tu cancha / tu ciudad?» (D-75).
-- Desde el 03/12 el atajo se tocó 98 veces y los pedidos llegaban incompletos.
-- Diseño: tornear/docs/superpowers/specs/2026-12-10-sumar-cancha-design.md
--
-- El usuario solo INSERTA pedidos propios y PENDIENTES, y lee los suyos. Nadie
-- más que las RPCs admin_* (20261210190100) resuelve pedidos ni escribe en
-- venues: una cancha con coordenadas a elección saltearía el geofence de 500 m
-- del check-in (20260728140000_geofence_hardening).
--
-- Límite: 5 pedidos PENDIENTE por persona (VENUE_REQUEST_LIMIT).
-- ============================================================

CREATE TABLE public.venue_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid NOT NULL DEFAULT public.current_profile_id()
                    REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('CANCHA', 'CIUDAD')),
  name            text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  province        text CHECK (province IS NULL OR char_length(btrim(province)) BETWEEN 2 AND 60),
  zone_id         uuid REFERENCES public.zones(id) ON DELETE SET NULL,
  formats         public.team_format[] NOT NULL DEFAULT '{}',
  lat             numeric(10,7),
  lng             numeric(10,7),
  -- De dónde salieron lat/lng: GPS de quien pidió, el link de Maps (lo resuelve
  -- el panel) o cargadas/corregidas por un admin. ADMIN y las coordenadas de
  -- MAPS_LINK solo las escribe admin_set_venue_request_location.
  location_source text CHECK (location_source IN ('GPS', 'MAPS_LINK', 'ADMIN')),
  maps_url        text CHECK (
                    maps_url IS NULL OR (
                      char_length(maps_url) <= 2000
                      AND maps_url ~ '^https://(maps\.app\.goo\.gl|goo\.gl|(www\.)?google\.com(\.ar)?|maps\.google\.com)/'
                    )
                  ),
  notes           text CHECK (notes IS NULL OR char_length(notes) <= 300),
  status          text NOT NULL DEFAULT 'PENDIENTE'
                    CHECK (status IN ('PENDIENTE', 'APROBADO', 'YA_EXISTIA', 'RECHAZADO')),
  venue_id        uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  reject_reason   text CHECK (reject_reason IS NULL OR char_length(reject_reason) <= 300),
  resolved_by     uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT venue_requests_cancha_complete CHECK (
    kind <> 'CANCHA' OR (
      zone_id IS NOT NULL
      AND cardinality(formats) >= 1
      AND location_source IS NOT NULL
      AND ((lat IS NOT NULL AND lng IS NOT NULL) OR maps_url IS NOT NULL)
    )
  ),
  CONSTRAINT venue_requests_ciudad_complete CHECK (
    kind <> 'CIUDAD' OR province IS NOT NULL
  ),
  CONSTRAINT venue_requests_latlng_pair CHECK ((lat IS NULL) = (lng IS NULL)),
  -- Mismo rango que admin_set_venue_request_location: nada fuera de Argentina.
  CONSTRAINT venue_requests_latlng_argentina CHECK (
    lat IS NULL OR (lat BETWEEN -56 AND -21 AND lng BETWEEN -74 AND -53)
  ),
  CONSTRAINT venue_requests_location_source_consistent CHECK (
    location_source IS NULL
    OR (location_source = 'GPS' AND lat IS NOT NULL AND maps_url IS NULL)
    OR (location_source = 'MAPS_LINK' AND maps_url IS NOT NULL)
    OR (location_source = 'ADMIN' AND lat IS NOT NULL)
  )
);

COMMENT ON TABLE public.venue_requests IS
  'Pedidos de canchas y ciudades que faltan (10/12). El usuario inserta y lee los suyos; las resoluciones van solo por RPCs admin_*.';

CREATE INDEX venue_requests_profile_status_idx ON public.venue_requests (profile_id, status);
CREATE INDEX venue_requests_status_created_idx ON public.venue_requests (status, created_at);

-- ─── Límite de pendientes por persona ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.venue_requests_enforce_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.status = 'PENDIENTE' AND (
    SELECT count(*) FROM public.venue_requests
     WHERE profile_id = NEW.profile_id AND status = 'PENDIENTE'
  ) >= 5 THEN
    RAISE EXCEPTION 'VENUE_REQUEST_LIMIT: ya tenés 5 pedidos pendientes';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.venue_requests_enforce_limit() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER venue_requests_limit
  BEFORE INSERT ON public.venue_requests
  FOR EACH ROW EXECUTE FUNCTION public.venue_requests_enforce_limit();

-- ─── RLS ─────────────────────────────────────────────────────────────────────
ALTER TABLE public.venue_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.venue_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.venue_requests TO authenticated;

CREATE POLICY venue_requests_insert_own ON public.venue_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    profile_id = public.current_profile_id()
    AND status = 'PENDIENTE'
    AND venue_id IS NULL
    AND reject_reason IS NULL
    AND resolved_by IS NULL
    AND resolved_at IS NULL
    -- El panel muestra el origen de las coordenadas: un pedido con link llega
    -- sin coordenadas (las saca el panel) y nadie se marca como admin.
    AND (location_source IS DISTINCT FROM 'MAPS_LINK' OR lat IS NULL)
    AND location_source IS DISTINCT FROM 'ADMIN'
  );

CREATE POLICY venue_requests_select_own ON public.venue_requests
  FOR SELECT TO authenticated
  USING (profile_id = public.current_profile_id());
