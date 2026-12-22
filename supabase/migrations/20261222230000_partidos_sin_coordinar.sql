-- ============================================================
-- P3-62. Partidos aceptados que nadie coordina
-- ============================================================
-- Desde el 23/11, de 66 partidos nacidos de un desafío aceptado se jugó 1.
-- Después de aceptar, nada le recordaba a nadie que faltaba poner fecha.
--
-- 1. `remind_uncoordinated_matches` (cron 11 y 18 h de Argentina): un aviso por
--    capitán o subcapitán y corrida, una sola vez por etapa:
--      SIN_PROPUESTA  24 h desde que se aceptó y nadie propuso → los dos equipos
--      SIN_RESPONDER  propuesta vigente con 24 h sin respuesta → el que la recibió
--      PROPONER_OTRA  la última venció o fue rechazada         → los dos equipos
-- 2. `sweep_stale_matches`: si nadie propuso ni escribió, cierra a los 7 días
--    en vez de 14.
--
-- Los avisos van como PROPUESTA_PARTIDO con `match_id`: la app ya abre el
-- partido con ese tipo, no hace falta una OTA.
-- ============================================================

-- Sin FK a profiles: con dos FK, PostgREST toma la tabla como puente entre
-- matches y profiles y los embeds quedan ambiguos (pasó en 20261215160000).
CREATE TABLE IF NOT EXISTS public.match_coordination_nudges (
  match_id   uuid        NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  profile_id uuid        NOT NULL,
  stage      text        NOT NULL CHECK (stage IN ('SIN_PROPUESTA', 'SIN_RESPONDER', 'PROPONER_OTRA')),
  -- La propuesta que originó el aviso; en SIN_PROPUESTA, el partido.
  ref_id     uuid        NOT NULL,
  sent_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, profile_id, stage, ref_id)
);

COMMENT ON TABLE public.match_coordination_nudges IS
  'P3-62. Recordatorios de partidos sin coordinar ya mandados, por persona y etapa (remind_uncoordinated_matches).';

ALTER TABLE public.match_coordination_nudges ENABLE ROW LEVEL SECURITY;
-- Sin policies: solo la usan las funciones (SECURITY DEFINER).
REVOKE ALL ON public.match_coordination_nudges FROM anon, authenticated;


-- ─── 1. A quién le toca qué ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.uncoordinated_match_nudges()
RETURNS TABLE (
  match_id    uuid,
  profile_id  uuid,
  stage       text,
  ref_id      uuid,
  rival       text,
  propuesta   timestamptz,
  vencida     boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH abiertos AS (
    SELECT m.id, m.created_at, m.team_a_id, m.team_b_id, ta.name AS nombre_a, tb.name AS nombre_b
      FROM public.matches m
      JOIN public.teams ta ON ta.id = m.team_a_id AND ta.is_active
      JOIN public.teams tb ON tb.id = m.team_b_id AND tb.is_active
     WHERE m.status = 'PENDIENTE'
       AND m.tournament_id IS NULL
       -- Con una cancelación pedida no tiene sentido insistir con la fecha.
       AND NOT EXISTS (SELECT 1 FROM public.cancellation_requests c
                        WHERE c.match_id = m.id AND c.status = 'PENDIENTE')
  ),
  lados AS (
    SELECT a.id, a.created_at, a.team_a_id AS team_id, a.nombre_b AS rival FROM abiertos a
    UNION ALL
    SELECT a.id, a.created_at, a.team_b_id, a.nombre_a FROM abiertos a
  ),
  etapas AS (
    SELECT l.id AS match_id, l.team_id, l.rival,
           CASE WHEN ult.id IS NULL THEN 'SIN_PROPUESTA'
                WHEN recibida.id IS NOT NULL THEN 'SIN_RESPONDER'
                WHEN NOT vig.hay THEN 'PROPONER_OTRA' END AS stage,
           coalesce(recibida.id, ult.id, l.id) AS ref_id,
           coalesce(recibida.scheduled_at, ult.scheduled_at) AS propuesta,
           ult.status = 'PENDIENTE' AS vencida,
           CASE WHEN ult.id IS NULL THEN l.created_at
                WHEN recibida.id IS NOT NULL THEN recibida.created_at
                -- Vencida: desde que pasó la fecha ya se puede avisar.
                WHEN ult.status = 'PENDIENTE' THEN ult.scheduled_at - interval '24 hours'
                ELSE ult.created_at END AS desde
      FROM lados l
      LEFT JOIN LATERAL (
        SELECT p.id, p.scheduled_at, p.created_at, p.status::text AS status
          FROM public.match_proposals p
         WHERE p.match_id = l.id
         ORDER BY p.created_at DESC, p.id LIMIT 1
      ) ult ON true
      LEFT JOIN LATERAL (
        SELECT p.id, p.scheduled_at, p.created_at
          FROM public.match_proposals p
         WHERE p.match_id = l.id AND p.status = 'PENDIENTE' AND p.scheduled_at > now()
           AND p.from_team_id <> l.team_id
         ORDER BY p.created_at DESC, p.id LIMIT 1
      ) recibida ON true
      CROSS JOIN LATERAL (
        SELECT EXISTS (SELECT 1 FROM public.match_proposals p
                        WHERE p.match_id = l.id AND p.status = 'PENDIENTE' AND p.scheduled_at > now()) AS hay
      ) vig
  )
  -- DISTINCT ON: quien dirige los dos equipos recibe uno solo.
  SELECT DISTINCT ON (e.match_id, tm.profile_id)
         e.match_id, tm.profile_id, e.stage, e.ref_id, e.rival, e.propuesta, coalesce(e.vencida, false)
    FROM etapas e
    JOIN public.team_members tm ON tm.team_id = e.team_id AND tm.role IN ('CAPITAN', 'SUBCAPITAN')
    JOIN public.profiles p ON p.id = tm.profile_id AND p.username NOT LIKE 'usuario\_eliminado\_%'
   WHERE e.stage IS NOT NULL
     AND e.desde <= now() - interval '24 hours'
     AND NOT EXISTS (
       SELECT 1 FROM public.match_coordination_nudges x
        WHERE x.match_id = e.match_id AND x.profile_id = tm.profile_id
          AND x.stage = e.stage AND x.ref_id = e.ref_id)
   ORDER BY e.match_id, tm.profile_id, e.stage DESC;
$function$;

COMMENT ON FUNCTION public.uncoordinated_match_nudges() IS
  'P3-62. Recordatorios de partidos sin coordinar que faltan mandar, uno por partido y persona. Solo lee.';
REVOKE ALL ON FUNCTION public.uncoordinated_match_nudges() FROM PUBLIC, anon, authenticated;


-- ─── 2. Mandarlos ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.remind_uncoordinated_matches()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_sent integer := 0;
BEGIN
  -- Dos corridas a la vez mandarían el aviso dos veces.
  PERFORM pg_advisory_xact_lock(hashtext('remind_uncoordinated_matches'));

  WITH toca AS (
    SELECT n.*, n.propuesta AT TIME ZONE 'America/Argentina/Buenos_Aires' AS dia,
           CASE n.stage WHEN 'SIN_RESPONDER' THEN 1 WHEN 'PROPONER_OTRA' THEN 2 ELSE 3 END AS orden
      FROM public.uncoordinated_match_nudges() n
  ),
  marcados AS (
    INSERT INTO public.match_coordination_nudges (match_id, profile_id, stage, ref_id)
    SELECT t.match_id, t.profile_id, t.stage, t.ref_id FROM toca t
  ),
  -- Con varios partidos, el aviso abre el más urgente y nombra a todos.
  primero AS (
    SELECT DISTINCT ON (t.profile_id) t.*,
           count(*) OVER (PARTITION BY t.profile_id)::int AS n
      FROM toca t
     ORDER BY t.profile_id, t.orden, t.match_id
  ),
  grupo AS (
    SELECT t.profile_id,
           array_agg(t.rival    ORDER BY t.orden, t.match_id) AS rivales,
           array_agg(t.match_id ORDER BY t.orden, t.match_id) AS partidos
      FROM toca t GROUP BY t.profile_id
  )
  INSERT INTO public.notifications (profile_id, type, title, body, data)
  SELECT p.profile_id,
         'PROPUESTA_PARTIDO',
         CASE WHEN p.n > 1 THEN '📅 Tenés ' || p.n || ' partidos sin coordinar'
              WHEN p.stage = 'SIN_RESPONDER' THEN '⏳ ' || p.rival || ' espera tu respuesta'
              WHEN p.stage = 'PROPONER_OTRA' THEN '📅 Falta otra fecha contra ' || p.rival
              ELSE '📅 Falta la fecha contra ' || p.rival END,
         CASE WHEN p.n > 1 THEN
                'Contra ' || public.lista_nombres(g.rivales)
                  || '. Entrá a cada partido para responder o proponer día y cancha.'
              WHEN p.stage = 'SIN_RESPONDER' THEN
                'Te propuso jugar el '
                  || (ARRAY['domingo','lunes','martes','miércoles','jueves','viernes','sábado'])[extract(dow FROM p.dia)::int + 1]
                  || to_char(p.dia, ' DD/MM "a las" HH24:MI')
                  || '. Aceptá, o rechazá y proponé otra fecha.'
              WHEN p.stage = 'PROPONER_OTRA' AND p.vencida THEN
                'La fecha propuesta pasó sin respuesta. Proponé otra desde el partido.'
              WHEN p.stage = 'PROPONER_OTRA' THEN
                'La última propuesta no salió y nadie mandó otra. Proponé otra desde el partido.'
              ELSE
                'El desafío está aceptado, pero nadie propuso día y cancha. Proponelos desde el partido: '
                  || 'si nadie propone ni escribe, se cancela solo.' END,
         jsonb_build_object(
           'kind', 'match_coordination_reminder',
           'stage', p.stage,
           'match_id', p.match_id,
           'match_ids', to_jsonb(g.partidos),
           'count', p.n,
           'url', 'tornear://match-detail?matchId=' || p.match_id::text
         )
    FROM primero p
    JOIN grupo g ON g.profile_id = p.profile_id;
  GET DIAGNOSTICS v_sent = ROW_COUNT;

  RETURN v_sent;
END;
$function$;

COMMENT ON FUNCTION public.remind_uncoordinated_matches() IS
  'P3-62. Manda los recordatorios de uncoordinated_match_nudges, un aviso por persona. Lo corre el cron remind-uncoordinated-matches; devuelve cuántos avisos mandó.';
REVOKE ALL ON FUNCTION public.remind_uncoordinated_matches() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'remind-uncoordinated-matches',
  '0 14,21 * * *',
  $$SELECT public.remind_uncoordinated_matches()$$
);


-- ─── 3. Cerrar a los 7 días si nadie propuso ni escribió ────────────────────
INSERT INTO public.app_settings (key, value, description) VALUES
  ('sweep_pending_untouched_days', 7,
   'Días tras los cuales un partido PENDIENTE sin ninguna propuesta ni mensaje se cancela solo. Con movimiento rige sweep_pending_no_date_days.')
ON CONFLICT (key) DO NOTHING;

-- Igual a la vigente (20261211163000) salvo la rama 1.
CREATE OR REPLACE FUNCTION public.sweep_stale_matches()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pending_days    numeric := coalesce((select value from app_settings where key = 'sweep_pending_no_date_days'), 14);
  v_untouched_days  numeric := coalesce((select value from app_settings where key = 'sweep_pending_untouched_days'), 7);
  v_confirmed_hours numeric := coalesce((select value from app_settings where key = 'sweep_confirmed_grace_hours'), 4);
  v_live_hours      numeric := coalesce((select value from app_settings where key = 'sweep_live_timeout_hours'), 24);
  v_challenge_days  numeric := coalesce((select value from app_settings where key = 'sweep_challenge_expiry_days'), 14);

  v_pending_cancelled int := 0;
  v_noshow_cancelled  int := 0;
  v_auto_wo           int := 0;
  v_live_cancelled    int := 0;
  v_live_disputed     int := 0;
  v_challenges_expired int := 0;

  r record;
  v_winner_team_id uuid;
  v_loser_team_id  uuid;
  v_submitter      uuid;
  v_winner_name    text;
  v_loser_name     text;
begin
  -- ═══════════════════════════════════════════════════════════
  -- 1. PENDIENTE que nunca se coordinó → CANCELADO
  -- ═══════════════════════════════════════════════════════════
  -- `coalesce(scheduled_at, created_at)` cubre las dos formas del zombi: el
  -- partido creado por accept_challenge que nunca recibió propuesta (fecha
  -- NULL) y el que tuvo una propuesta cuya fecha ya pasó sin confirmarse.
  -- P3-62: si además nadie propuso ni escribió nada, alcanza con
  -- `sweep_pending_untouched_days`.
  for r in
    select m.id, m.team_a_id, m.team_b_id,
           coalesce(m.scheduled_at, m.created_at) >= now() - (v_pending_days || ' days')::interval as sin_tocar
    from matches m
    where m.status = 'PENDIENTE' and m.tournament_id is null
      and (
        coalesce(m.scheduled_at, m.created_at) < now() - (v_pending_days || ' days')::interval
        or (
          m.scheduled_at is null
          and m.created_at < now() - (v_untouched_days || ' days')::interval
          and not exists (select 1 from match_proposals mp where mp.match_id = m.id)
          and not exists (select 1 from conversations c join messages g on g.conversation_id = c.id
                           where c.match_id = m.id)
        )
      )
  loop
    update matches set status = 'CANCELADO' where id = r.id;

    -- CANCELADO no dispara notify_match_status_change (ese trigger sólo cubre
    -- CONFIRMADO/FINALIZADO/EN_DISPUTA), así que el aviso se inserta acá.
    insert into notifications (profile_id, type, title, body, data, is_read)
    select tm.profile_id,
           'PARTIDO_CANCELADO',
           'Partido cancelado automáticamente',
           case when r.sin_tocar
                then 'Pasaron ' || v_untouched_days::int || ' días y nadie propuso fecha ni escribió, así que el partido se canceló solo. '
                     || 'En el Mercado, «Buscan rival» muestra equipos que quieren jugar.'
                else 'Un partido quedó sin coordinar durante ' || v_pending_days::int
                     || ' días y se canceló solo. Podés volver a desafiar cuando quieras.' end,
           jsonb_build_object('match_id', r.id, 'reason', 'PENDIENTE_SIN_COORDINAR'),
           false
    from team_members tm
    where tm.team_id in (r.team_a_id, r.team_b_id);

    v_pending_cancelled := v_pending_cancelled + 1;
  end loop;

  -- ═══════════════════════════════════════════════════════════
  -- 2. CONFIRMADO con la gracia vencida
  -- ═══════════════════════════════════════════════════════════
  for r in
    select m.id, m.team_a_id, m.team_b_id, m.checkin_team_a_at, m.checkin_team_b_at
    from matches m
    where m.status = 'CONFIRMADO' and m.tournament_id is null
      and m.scheduled_at is not null
      and m.scheduled_at < now() - (v_confirmed_hours || ' hours')::interval
      -- Nunca pisar un reclamo que un admin todavía está evaluando.
      and not exists (
        select 1 from wo_claims wc
        where wc.match_id = m.id and wc.status = 'PENDIENTE_REVISION'
      )
  loop
    if r.checkin_team_a_at is null and r.checkin_team_b_at is null then
      -- ── Nadie se presentó ────────────────────────────────────────────────
      -- Sin check-in de ninguno de los dos, claim_wo era inalcanzable para
      -- ambos: éste era el agujero exacto de D4. No se penaliza Fair Play (no
      -- hay cancellation_request tardía de por medio): el objetivo es cerrar
      -- el ciclo y liberar a los convocados, no repartir culpas sin evidencia.
      update matches set status = 'CANCELADO' where id = r.id;

      insert into notifications (profile_id, type, title, body, data, is_read)
      select tm.profile_id,
             'PARTIDO_CANCELADO',
             'Partido cancelado por ausencia',
             'Ningún equipo registró check-in y el partido se cerró automáticamente.',
             jsonb_build_object('match_id', r.id, 'reason', 'SIN_CHECKIN_DE_NINGUNO'),
             false
      from team_members tm
      where tm.team_id in (r.team_a_id, r.team_b_id);

      v_noshow_cancelled := v_noshow_cancelled + 1;

    elsif r.checkin_team_a_at is not null and r.checkin_team_b_at is null then
      v_winner_team_id := r.team_a_id;
      v_loser_team_id  := r.team_b_id;
    elsif r.checkin_team_b_at is not null and r.checkin_team_a_at is null then
      v_winner_team_id := r.team_b_id;
      v_loser_team_id  := r.team_a_id;
    else
      -- Los dos con check-in: el partido debería haber pasado a EN_VIVO solo.
      -- Estado inconsistente; se deja para inspección manual antes que
      -- inventar un ganador.
      v_winner_team_id := null;
      v_loser_team_id  := null;
    end if;

    if v_winner_team_id is not null then
      -- ── WO automático por no presentación ────────────────────────────────
      -- `submitted_by` es NOT NULL: se usa el perfil que efectivamente hizo el
      -- check-in del equipo presente. Es el equivalente automático de lo que
      -- resolve_wo_claim guarda como `claimed_by`.
      select mp.profile_id into v_submitter
      from match_participants mp
      where mp.match_id = r.id
        and mp.team_id = v_winner_team_id
        and mp.did_checkin = true
      order by mp.is_result_loader desc, mp.checkin_at asc
      limit 1;

      if v_submitter is not null then
        -- El 3-0 no lo necesita apply_match_outcome (para WO_* lo hardcodea),
        -- pero sí la pantalla de detalle y el historial: sin esta fila el
        -- partido se ve sin marcador. Mismo criterio que resolve_wo_claim.
        insert into match_results (match_id, team_id, submitted_by, goals_scored, goals_against)
        values (r.id, v_winner_team_id, v_submitter, 3, 0)
        on conflict (match_id, team_id) do nothing;
      end if;

      -- ⚠️ El `::match_status` NO es decorativo. Un literal suelto
      -- (`set status = 'WO_A'`) se castea implícitamente al tipo de la columna,
      -- pero dentro de un CASE las dos ramas se resuelven a `text` y Postgres
      -- deja de coercionar: sin el cast, esto aborta con 42804 y —al cortar la
      -- función entera— el barrido deja de procesar TAMBIÉN las ramas de
      -- PENDIENTE y EN_VIVO. Venía así desde 20260728181000 (D3/D4) y lo
      -- destapó la primera corrida real de 300-sweep-stale-matches.spec.sql.
      update matches
        set status = (case when v_winner_team_id = r.team_a_id then 'WO_A' else 'WO_B' end)::match_status
        where id = r.id;

      select name into v_winner_name from teams where id = v_winner_team_id;
      select name into v_loser_name  from teams where id = v_loser_team_id;

      insert into notifications (profile_id, type, title, body, data, is_read)
      select tm.profile_id,
             'WO_AUTOMATICO',
             '🏆 Ganaste por no presentación',
             coalesce(v_loser_name, 'El rival') || ' no registró check-in y el partido se te dio 3-0.',
             jsonb_build_object('match_id', r.id, 'reason', 'NO_PRESENTACION'),
             false
      from team_members tm
      where tm.team_id = v_winner_team_id;

      insert into notifications (profile_id, type, title, body, data, is_read)
      select tm.profile_id,
             'WO_AUTOMATICO',
             '⚠️ Partido perdido por no presentación',
             'Tu equipo no registró check-in y ' || coalesce(v_winner_name, 'el rival')
               || ' ganó 3-0. Esto impacta en tu Fair Play.',
             jsonb_build_object('match_id', r.id, 'reason', 'NO_PRESENTACION'),
             false
      from team_members tm
      where tm.team_id = v_loser_team_id;

      v_auto_wo := v_auto_wo + 1;
      v_winner_team_id := null;
      v_loser_team_id  := null;
    end if;
  end loop;

  -- ═══════════════════════════════════════════════════════════
  -- 3. EN_VIVO que nunca se cerró
  -- ═══════════════════════════════════════════════════════════
  for r in
    select m.id, m.team_a_id, m.team_b_id,
           (select count(*) from match_results mr where mr.match_id = m.id) as result_count
    from matches m
    where m.status = 'EN_VIVO' and m.tournament_id is null
      and coalesce(m.started_at, m.scheduled_at) is not null
      and coalesce(m.started_at, m.scheduled_at) < now() - (v_live_hours || ' hours')::interval
  loop
    if r.result_count = 0 then
      -- Ver decisión (a) del encabezado: sin resultados, EN_DISPUTA sería
      -- irresoluble por construcción.
      update matches set status = 'CANCELADO' where id = r.id;

      insert into notifications (profile_id, type, title, body, data, is_read)
      select tm.profile_id,
             'PARTIDO_CANCELADO',
             'Partido cerrado sin resultado',
             'Pasaron ' || v_live_hours::int || ' horas y ningún equipo cargó el resultado, '
               || 'así que el partido se cerró sin computar.',
             jsonb_build_object('match_id', r.id, 'reason', 'EN_VIVO_SIN_RESULTADO'),
             false
      from team_members tm
      where tm.team_id in (r.team_a_id, r.team_b_id);

      v_live_cancelled := v_live_cancelled + 1;
    else
      -- Un solo resultado cargado: se fuerza la instancia de disputa para que
      -- voten los que hicieron check-in. El trigger notify_match_status_change
      -- ya avisa el paso a EN_DISPUTA, así que acá no se inserta nada.
      update matches set status = 'EN_DISPUTA' where id = r.id;
      v_live_disputed := v_live_disputed + 1;
    end if;
  end loop;

  -- ═══════════════════════════════════════════════════════════
  -- 4. Desafíos ENVIADA sin respuesta (E8; P3-37 del 11/12/2026)
  -- ═══════════════════════════════════════════════════════════
  -- Idempotente por la misma razón que las ramas de arriba: la fila sale de
  -- 'ENVIADA' y deja de matchear este WHERE. Al salir, también libera el índice
  -- único parcial `uq_challenges_active_pair` y los dos equipos vuelven a
  -- poder desafiarse.
  --
  -- P3-37: el plazo bajó de 14 a 3 días (app_settings) y los avisos van UNO
  -- POR PERSONA con todos sus desafíos vencidos en esa corrida. Antes salía uno
  -- por desafío: el 10/12 un capitán recibió 5 «Tu desafío venció» seguidos.
  -- `challenge_id` sigue siendo el primero (compatibilidad); `challenge_ids`
  -- trae todos.
  with exp as (
    update challenges c
       set status = 'RECHAZADA', updated_at = now()
     where c.status = 'ENVIADA'
       and c.created_at < now() - (v_challenge_days || ' days')::interval
    returning c.id, c.from_team_id, c.to_team_id
  ),
  -- Al que desafió: sus desafíos se cayeron y puede probar con otros.
  aviso_desafiante as (
    insert into notifications (profile_id, type, title, body, data, is_read)
    select g.profile_id,
           'DESAFIO_RECHAZADO',
           case when g.n = 1 then '⌛ Tu desafío venció'
                else '⌛ Vencieron ' || g.n || ' desafíos tuyos' end,
           case when g.n = 1
                then g.nombres[1] || ' no respondió en ' || v_challenge_days::int
                     || ' días, así que el desafío se cerró solo. Ya podés desafiar a otro equipo.'
                else public.lista_nombres(g.nombres) || ' no respondieron en ' || v_challenge_days::int
                     || ' días, así que los desafíos se cerraron solos. Probá con otros equipos de tu zona.'
           end,
           jsonb_build_object('challenge_id', g.ids[1], 'challenge_ids', to_jsonb(g.ids),
                              'reason', 'SIN_RESPUESTA'),
           false
      from (
        select tm.profile_id,
               count(*)::int                                                  as n,
               array_agg(e.id order by e.id)                                  as ids,
               array_agg(coalesce(tt.name, 'El equipo rival') order by e.id)  as nombres
          from exp e
          join team_members tm on tm.team_id = e.from_team_id
                              and tm.role in ('CAPITAN', 'SUBCAPITAN')
          left join teams tt on tt.id = e.to_team_id
         group by tm.profile_id
      ) g
    returning 1
  ),
  -- Al que no respondió: que se entere de que dejó vencer lo suyo.
  aviso_desafiado as (
    insert into notifications (profile_id, type, title, body, data, is_read)
    select g.profile_id,
           'DESAFIO_RECHAZADO',
           case when g.n = 1 then '⌛ Desafío vencido'
                else '⌛ Vencieron ' || g.n || ' desafíos' end,
           case when g.n = 1
                then 'El desafío de ' || g.nombres[1] || ' venció sin respuesta.'
                else 'Los desafíos de ' || public.lista_nombres(g.nombres) || ' vencieron sin respuesta.'
           end,
           jsonb_build_object('challenge_id', g.ids[1], 'challenge_ids', to_jsonb(g.ids),
                              'reason', 'SIN_RESPUESTA'),
           false
      from (
        select tm.profile_id,
               count(*)::int                                                as n,
               array_agg(e.id order by e.id)                                as ids,
               array_agg(coalesce(ft.name, 'otro equipo') order by e.id)    as nombres
          from exp e
          join team_members tm on tm.team_id = e.to_team_id
                              and tm.role in ('CAPITAN', 'SUBCAPITAN')
          left join teams ft on ft.id = e.from_team_id
         group by tm.profile_id
      ) g
    returning 1
  )
  select count(*) into v_challenges_expired from exp;

  return jsonb_build_object(
    'pendingCancelled',  v_pending_cancelled,
    'noShowCancelled',   v_noshow_cancelled,
    'autoWo',            v_auto_wo,
    'liveCancelled',     v_live_cancelled,
    'liveDisputed',      v_live_disputed,
    'challengesExpired', v_challenges_expired,
    'ranAt',             now()
  );
end;
$function$;
