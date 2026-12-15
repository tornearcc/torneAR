-- ============================================================
-- Arreglo: la gestión del equipo no cargaba (PGRST201) · 15/12/2026
-- ------------------------------------------------------------
-- join_request_nudges (20261215160000) tenía claves foráneas a
-- team_join_requests y a profiles, las dos dentro de su clave primaria. Para
-- PostgREST eso es una tabla puente: aparecía un segundo camino entre pedidos y
-- perfiles, y `team_join_requests` → `profiles(...)`, que usa la app en la
-- gestión del equipo, quedaba ambiguo y fallaba.
--
-- Se saca la clave foránea a profiles. La tabla es un registro interno: sus
-- filas se borran con el pedido.
-- ============================================================
ALTER TABLE public.join_request_nudges
  DROP CONSTRAINT IF EXISTS join_request_nudges_profile_id_fkey;

COMMENT ON COLUMN public.join_request_nudges.profile_id IS
  'Destinatario (profiles.id). Sin clave foránea a propósito: con ella PostgREST toma la tabla como puente entre team_join_requests y profiles y rompe las consultas de la app (20261215170000).';

NOTIFY pgrst, 'reload schema';
