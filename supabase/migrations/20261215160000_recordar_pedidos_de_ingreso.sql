-- ============================================================
-- Recordarle al capitán los pedidos de ingreso sin responder (P3-52, mejora 8)
-- 15/12/2026
-- ------------------------------------------------------------
-- El 15/12 había 79 pedidos sin responder, 40 con más de 3 días. El único aviso
-- sale cuando el jugador lo manda.
--
-- remind_join_requests() manda UN aviso por persona con todos sus pedidos:
--   · a capitán y subcapitán de equipos activos;
--   · el primero cuando un pedido cumple 24 h y el segundo, que es el último,
--     a los 4 días (y al menos 3 días después del primero: los pedidos que ya
--     eran viejos al estrenar esto no reciben los dos seguidos);
--   · como mucho uno por persona por día.
-- Los pedidos no vencen: siguen esperando en la gestión del equipo.
--
-- La antigüedad sale de `updated_at`: volver a pedir reusa la fila y empieza de
-- nuevo. join_request_nudges guarda qué se mandó, por persona y pedido.
--
-- Va como ANUNCIO con `team_id` y `url`: en todas las versiones de la app, la
-- lista y el push abren la gestión del equipo.
--
-- Cron: 14:00 y 21:00 UTC (11 y 18 h en Argentina), en :00 (20260929170000).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.join_request_nudges (
  request_id uuid        NOT NULL REFERENCES public.team_join_requests(id) ON DELETE CASCADE,
  profile_id uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  stage      smallint    NOT NULL CHECK (stage IN (1, 2)),
  sent_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id, profile_id, stage)
);
CREATE INDEX IF NOT EXISTS idx_join_request_nudges_profile ON public.join_request_nudges (profile_id);

COMMENT ON TABLE public.join_request_nudges IS
  'P3-52 (8). Recordatorios de pedidos de ingreso sin responder, por pedido y destinatario (remind_join_requests). Los anteriores al updated_at del pedido son de una vuelta vieja y no cuentan.';

ALTER TABLE public.join_request_nudges ENABLE ROW LEVEL SECURITY;
-- Sin policies: solo la escribe y la lee la función (SECURITY DEFINER).
REVOKE ALL ON public.join_request_nudges FROM anon, authenticated;


CREATE OR REPLACE FUNCTION public.remind_join_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_sent integer := 0;
BEGIN
  -- Dos corridas a la vez mandarían el aviso dos veces.
  PERFORM pg_advisory_xact_lock(hashtext('remind_join_requests'));

  WITH pendientes AS (
    SELECT m.profile_id, r.id AS request_id, r.team_id, t.name AS equipo, r.updated_at,
           coalesce(nullif(btrim(j.full_name), ''), j.username) AS jugador,
           n.enviados, n.ultimo
      FROM public.team_join_requests r
      JOIN public.teams t        ON t.id = r.team_id AND t.is_active
      JOIN public.profiles j     ON j.id = r.profile_id AND j.username NOT LIKE 'usuario\_eliminado\_%'
      JOIN public.team_members m ON m.team_id = r.team_id AND m.role IN ('CAPITAN', 'SUBCAPITAN')
      JOIN public.profiles c     ON c.id = m.profile_id AND c.username NOT LIKE 'usuario\_eliminado\_%'
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS enviados, max(x.sent_at) AS ultimo
          FROM public.join_request_nudges x
         WHERE x.request_id = r.id AND x.profile_id = m.profile_id AND x.sent_at >= r.updated_at
      ) n
     WHERE r.status = 'PENDIENTE'
       AND NOT EXISTS (SELECT 1 FROM public.team_members y
                        WHERE y.team_id = r.team_id AND y.profile_id = r.profile_id)
  ),
  toca AS (
    SELECT p.*,
           (p.enviados = 1
            AND p.updated_at <= now() - interval '4 days'
            -- Una hora de margen: el cron no corre al segundo.
            AND p.ultimo <= now() - interval '71 hours') AS segundo
      FROM pendientes p
  ),
  personas AS (
    SELECT t.profile_id
      FROM toca t
     GROUP BY t.profile_id
    HAVING bool_or(t.segundo OR (t.enviados = 0 AND t.updated_at <= now() - interval '24 hours'))
       AND NOT EXISTS (
         SELECT 1 FROM public.join_request_nudges x
          WHERE x.profile_id = t.profile_id AND x.sent_at > now() - interval '23 hours')
  ),
  -- Los que van por primera vez se marcan todos, también el de hace un rato: ya
  -- salen en este aviso y no necesitan otro mañana.
  marcados AS (
    INSERT INTO public.join_request_nudges (request_id, profile_id, stage, sent_at)
    SELECT t.request_id, t.profile_id, CASE WHEN t.enviados = 0 THEN 1 ELSE 2 END, now()
      FROM toca t
      JOIN personas p ON p.profile_id = t.profile_id
     WHERE t.enviados = 0 OR t.segundo
    ON CONFLICT (request_id, profile_id, stage) DO UPDATE SET sent_at = excluded.sent_at
  ),
  agrupados AS (
    SELECT t.profile_id,
           count(*)::int                                                     AS n,
           count(DISTINCT t.team_id)::int                                    AS n_equipos,
           array_agg(t.jugador    ORDER BY t.updated_at, t.request_id)       AS jugadores,
           array_agg(t.request_id ORDER BY t.updated_at, t.request_id)       AS pedidos,
           (array_agg(t.team_id   ORDER BY t.updated_at, t.request_id))[1]   AS team_id,
           (array_agg(t.equipo    ORDER BY t.updated_at, t.request_id))[1]   AS equipo
      FROM toca t
      JOIN personas p ON p.profile_id = t.profile_id
     GROUP BY t.profile_id
  )
  INSERT INTO public.notifications (profile_id, type, title, body, data)
  SELECT g.profile_id,
         'ANUNCIO',
         CASE WHEN g.n = 1 THEN '⏳ Un jugador espera tu respuesta'
              ELSE '⏳ ' || g.n || ' jugadores esperan tu respuesta' END,
         public.lista_nombres(g.jugadores)
           || CASE WHEN g.n = 1 THEN ' quiere' ELSE ' quieren' END
           || CASE WHEN g.n_equipos = 1 THEN ' sumarse a ' || g.equipo ELSE ' sumarse a tus equipos' END
           || '. Aceptá o rechazá desde la gestión del equipo.',
         jsonb_build_object(
           'kind', 'join_request_reminder',
           'team_id', g.team_id,
           'request_ids', to_jsonb(g.pedidos),
           'count', g.n,
           'url', 'tornear://team-manage?teamId=' || g.team_id::text
         )
    FROM agrupados g;
  GET DIAGNOSTICS v_sent = ROW_COUNT;

  RETURN v_sent;
END;
$function$;

COMMENT ON FUNCTION public.remind_join_requests() IS
  'P3-52 (8). Un aviso (ANUNCIO + push) por capitán o subcapitán con todos sus pedidos de ingreso sin responder: a las 24 h y, último, a los 4 días; máximo uno por persona por día. Lo corre el cron remind-join-requests; devuelve cuántas personas avisó.';
REVOKE ALL ON FUNCTION public.remind_join_requests() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'remind-join-requests',
  '0 14,21 * * *',
  $$SELECT public.remind_join_requests()$$
);
