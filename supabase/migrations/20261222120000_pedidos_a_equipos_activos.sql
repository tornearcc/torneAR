-- ============================================================
-- Destrabar los pedidos de ingreso (P3-52, mejora 9) · 22/12/2026
-- ------------------------------------------------------------
-- El 22/12 había 90 pedidos sin responder y 87 tenían más de 3 días. Los
-- capitanes que usan la app responden: de 97 pedidos de la semana se
-- contestaron 80. Los trabados van a equipos abandonados: en 54 el capitán y el
-- subcapitán no abrían la app hacía más de 14 días, y 59 eran a equipos de una
-- sola persona. El recordatorio (20261215160000) les llegó a 85 de los 90.
-- La causa es la lista «equipos de tu zona que buscan jugadores»: mostraba
-- cualquier equipo activo, y 673 de los 1.009 tienen el capitán dormido.
--
-- 1. teams_looking_for_players(zona): la lista solo trae equipos cuyo capitán
--    o subcapitán abrió la app en los últimos 14 días («Apertura del día» en
--    app_logs, que la app no puede leer: por eso es una función).
-- 2. expire_join_requests(): un pedido sin respuesta vence a los 7 días (los
--    recordatorios al capitán salen a las 24 h y a los 4 días). Se borra, como
--    si el jugador lo hubiera cancelado: un estado nuevo no lo entienden las
--    versiones instaladas. A quien no tiene equipo le llega UN aviso por
--    corrida, con todos sus pedidos vencidos, que abre «Sumarme a un equipo».
--    A quien ya tiene equipo no se le avisa (decisión de Agustín, 22/12). Cada
--    pedido vencido queda en app_logs («Pedido de ingreso vencido») para
--    medir.
--
-- El aviso no lleva `team_id`: las versiones viejas, con un ANUNCIO que trae
-- `team_id`, abren la gestión de ese equipo, y el jugador no es miembro.
--
-- Cron: 14:00 y 21:00 UTC (11 y 18 h en Argentina), en :00 como el
-- recordatorio (los cron van en cuartos de hora: 20260929170000).
-- ============================================================


-- ─── Índice para «quién abrió la app hace poco» ─────────────────────────────
CREATE INDEX IF NOT EXISTS app_logs_daily_open_idx
  ON public.app_logs (user_id, created_at DESC)
  WHERE message = 'Apertura del día';


-- ─── 1. Equipos de la zona que buscan jugadores, con capitán activo ──────────
CREATE OR REPLACE FUNCTION public.teams_looking_for_players(p_zone text, p_limit integer DEFAULT 8)
RETURNS TABLE (
  id uuid,
  name text,
  zone text,
  category text,
  preferred_format text,
  elo_rating integer,
  shield_url text,
  members integer,
  missing integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH me AS (
    SELECT p.id FROM public.profiles p WHERE p.auth_user_id = auth.uid()
  ),
  candidatos AS (
    SELECT t.id, t.name, t.zone, t.category::text AS category,
           t.preferred_format::text AS preferred_format, t.elo_rating, t.shield_url,
           (SELECT count(*) FROM public.team_members m WHERE m.team_id = t.id)::int AS members,
           CASE t.preferred_format::text
             WHEN 'FUTBOL_6' THEN 6 WHEN 'FUTBOL_7' THEN 7 WHEN 'FUTBOL_8' THEN 8
             WHEN 'FUTBOL_9' THEN 9 WHEN 'FUTBOL_11' THEN 11 ELSE 5
           END AS en_cancha,
           (SELECT max(l.created_at)
              FROM public.team_members c
              JOIN public.profiles cp ON cp.id = c.profile_id
              JOIN public.app_logs l  ON l.user_id = cp.auth_user_id AND l.message = 'Apertura del día'
             WHERE c.team_id = t.id AND c.role IN ('CAPITAN', 'SUBCAPITAN')) AS ultima_apertura
      FROM public.teams t
     WHERE t.zone = p_zone
       AND t.is_active
       AND NOT t.tournament_only
       AND NOT EXISTS (SELECT 1 FROM public.team_members m JOIN me ON me.id = m.profile_id
                        WHERE m.team_id = t.id)
  )
  SELECT c.id, c.name, c.zone, c.category, c.preferred_format, c.elo_rating, c.shield_url,
         c.members, c.en_cancha - c.members AS missing
    FROM candidatos c
   WHERE c.ultima_apertura > now() - interval '14 days'
     AND c.members < c.en_cancha
   ORDER BY c.members DESC, c.ultima_apertura DESC, c.id
   LIMIT least(greatest(coalesce(p_limit, 8), 1), 50);
$function$;

COMMENT ON FUNCTION public.teams_looking_for_players(text, integer) IS
  'P3-52 (9). «Sumarme a un equipo»: equipos de la zona que no completan su formato y cuyo capitán o subcapitán abrió la app en los últimos 14 días. Excluye los equipos de quien consulta y los de torneo.';
REVOKE ALL ON FUNCTION public.teams_looking_for_players(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.teams_looking_for_players(text, integer) TO authenticated;


-- ─── 2. Vencer los pedidos sin respuesta a los 7 días ───────────────────────
CREATE OR REPLACE FUNCTION public.expire_join_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_expired integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('expire_join_requests'));

  WITH vencidos AS (
    SELECT r.id AS request_id, r.team_id, t.name AS equipo, r.profile_id, p.auth_user_id, r.updated_at,
           NOT EXISTS (SELECT 1 FROM public.team_members m WHERE m.profile_id = r.profile_id)
             AND p.username NOT LIKE 'usuario\_eliminado\_%' AS avisar
      FROM public.team_join_requests r
      JOIN public.teams t    ON t.id = r.team_id
      JOIN public.profiles p ON p.id = r.profile_id
     WHERE r.status = 'PENDIENTE'
       AND r.updated_at <= now() - interval '7 days'
  ),
  -- Un aviso por persona sin equipo, con todos sus pedidos vencidos.
  avisos AS (
    INSERT INTO public.notifications (profile_id, type, title, body, data)
    SELECT g.profile_id,
           'ANUNCIO',
           CASE WHEN g.n = 1 THEN '⏳ ' || g.equipos[1] || ' no respondió tu pedido'
                ELSE '⏳ ' || g.n || ' equipos no respondieron tus pedidos' END,
           'Pasó una semana sin respuesta, así que cerramos '
             || CASE WHEN g.n = 1 THEN 'el pedido' ELSE 'los pedidos' END
             || '. Mirá los equipos de tu zona cuyos capitanes están usando la app.',
           jsonb_build_object(
             'kind', 'join_request_expired',
             'expired_team_ids', to_jsonb(g.team_ids),
             'count', g.n,
             'url', 'tornear://team-join'
           )
      FROM (
        SELECT v.profile_id,
               count(*)::int                                            AS n,
               array_agg(v.equipo  ORDER BY v.updated_at, v.request_id) AS equipos,
               array_agg(v.team_id ORDER BY v.updated_at, v.request_id) AS team_ids
          FROM vencidos v
         WHERE v.avisar
         GROUP BY v.profile_id
      ) g
  ),
  registro AS (
    INSERT INTO public.app_logs (level, message, details, user_id)
    SELECT 'info', 'Pedido de ingreso vencido',
           jsonb_build_object(
             'scope', 'expire_join_requests',
             'request_id', v.request_id,
             'team_id', v.team_id,
             'profile_id', v.profile_id,
             'requested_at', v.updated_at,
             'notified', v.avisar
           ),
           v.auth_user_id
      FROM vencidos v
  ),
  borrados AS (
    DELETE FROM public.team_join_requests r
     USING vencidos v
     WHERE r.id = v.request_id
       -- Si el capitán respondió justo ahora, su respuesta gana.
       AND r.status = 'PENDIENTE'
    RETURNING r.id
  )
  SELECT count(*)::int INTO v_expired FROM borrados;

  RETURN v_expired;
END;
$function$;

COMMENT ON FUNCTION public.expire_join_requests() IS
  'P3-52 (9). Borra los pedidos de ingreso PENDIENTE con más de 7 días (desde updated_at) y le manda un aviso (ANUNCIO + push, abre «Sumarme a un equipo») a cada jugador que sigue sin equipo. Cada pedido queda en app_logs. Lo corre el cron expire-join-requests; devuelve cuántos pedidos venció.';
REVOKE ALL ON FUNCTION public.expire_join_requests() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'expire-join-requests',
  '0 14,21 * * *',
  $$SELECT public.expire_join_requests()$$
);
