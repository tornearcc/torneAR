-- ============================================================
-- Capitanes que no responden (P3-37) · 11/12/2026
-- ------------------------------------------------------------
-- Datos del 11/12: 104 desafíos ENVIADA (84 con más de 3 días) y 438
-- postulaciones a avisos de equipo PENDIENTE contra 20 respondidas. Los 5
-- avisos de equipo activos tenían postulados esperando hace más de 3 días
-- (337). Avisar más no alcanzó (prueba del 26/11, mvps/06): cambia la regla.
--
-- 1. Los desafíos sin respuesta vencen a los 3 días y no a los 14
--    (app_settings.sweep_challenge_expiry_days). El recordatorio de
--    20261210170000 sigue a las 48 h: queda un día de aviso antes de vencer.
-- 2. Recordatorio y vencimientos van UNO POR PERSONA con todos sus desafíos
--    («Tenés 3 desafíos sin responder: A, B y C») en lugar de uno por desafío.
--    El 10/12 una persona recibió 4 recordatorios y otra 5 vencimientos.
-- 3. Un aviso de equipo del Mercado con postulados esperando (PENDIENTE o
--    VISTA) hace más de 3 días, y sin ninguna respuesta del equipo en esos 3
--    días, se oculta solo (hide_unanswered_team_posts). A quien lo publicó le
--    llega un aviso para responder y volver a publicarlo. Si lo reactiva, las
--    postulaciones viejas ya no cuentan (`auto_hidden_at`): solo las que
--    lleguen después, si vuelven a esperar 3 días.
--
-- Decidido con Agustín el 11/12: ocultar ya, sin esperar al video del Mercado
-- (un aviso donde nadie contesta espanta más que un Mercado vacío).
-- ============================================================


-- ─── Lista de nombres para los avisos: «A», «A y B», «A, B y C», «A, B, C y 2 más»
CREATE OR REPLACE FUNCTION public.lista_nombres(p_nombres text[])
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $$
  SELECT CASE
    WHEN coalesce(array_length(p_nombres, 1), 0) = 0 THEN ''
    WHEN array_length(p_nombres, 1) = 1 THEN p_nombres[1]
    WHEN array_length(p_nombres, 1) <= 3 THEN
      array_to_string(p_nombres[1:array_length(p_nombres, 1) - 1], ', ')
        || ' y ' || p_nombres[array_length(p_nombres, 1)]
    ELSE
      array_to_string(p_nombres[1:3], ', ') || ' y '
        || (array_length(p_nombres, 1) - 3)::text || ' más'
  END
$$;

COMMENT ON FUNCTION public.lista_nombres(text[]) IS
  'P3-37. Arma «A», «A y B», «A, B y C» o «A, B, C y N más» para los avisos agrupados por persona.';

REVOKE ALL ON FUNCTION public.lista_nombres(text[]) FROM PUBLIC, anon, authenticated;


-- ─── 1. Desafíos: de 14 a 3 días ──────────────────────────────────────────
UPDATE public.app_settings
   SET value = 3,
       description = 'Días sin respuesta tras los cuales un desafío ENVIADA se rechaza solo y libera el emparejamiento entre los dos equipos. 14 hasta el 11/12/2026; 3 desde P3-37 (el recordatorio sale a las 48 h).'
 WHERE key = 'sweep_challenge_expiry_days';


-- ─── 2a. Vencimientos agrupados (cuerpo de 20260731001000 con la rama 4 nueva)
CREATE OR REPLACE FUNCTION public.sweep_stale_matches()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pending_days    numeric := coalesce((select value from app_settings where key = 'sweep_pending_no_date_days'), 14);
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
  for r in
    select m.id, m.team_a_id, m.team_b_id
    from matches m
    where m.status = 'PENDIENTE'
      and coalesce(m.scheduled_at, m.created_at) < now() - (v_pending_days || ' days')::interval
  loop
    update matches set status = 'CANCELADO' where id = r.id;

    -- CANCELADO no dispara notify_match_status_change (ese trigger sólo cubre
    -- CONFIRMADO/FINALIZADO/EN_DISPUTA), así que el aviso se inserta acá.
    insert into notifications (profile_id, type, title, body, data, is_read)
    select tm.profile_id,
           'PARTIDO_CANCELADO',
           'Partido cancelado automáticamente',
           'Un partido quedó sin coordinar durante ' || v_pending_days::int
             || ' días y se canceló solo. Podés volver a desafiar cuando quieras.',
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
    where m.status = 'CONFIRMADO'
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
    where m.status = 'EN_VIVO'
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

COMMENT ON FUNCTION public.sweep_stale_matches() IS
  'Barrido horario de partidos huérfanos (D3/D4/E6) y de desafíos sin responder (E8). Idempotente: cada rama mueve la fila a un estado que ya no matchea su WHERE. Umbrales en app_settings (sweep_*). No toca partidos con un wo_claim en PENDIENTE_REVISION. El estado del auto-WO va casteado explícitamente a match_status (hotfix 20260731001000). Desde P3-37 (11/12/2026) los desafíos vencen a los 3 días y avisan uno por persona.';


-- ─── 2b. Recordatorio agrupado (reemplaza al de 20261210170000) ────────────
CREATE OR REPLACE FUNCTION public.remind_pending_challenges()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_sent integer := 0;
BEGIN
  WITH elegibles AS (
    SELECT c.id
      FROM public.challenges c
      JOIN public.teams ft ON ft.id = c.from_team_id
      JOIN public.teams tt ON tt.id = c.to_team_id
     WHERE c.status = 'ENVIADA'
       AND c.reminder_sent_at IS NULL
       AND c.created_at <= now() - interval '48 hours'
       AND c.created_at >  now() - interval '7 days'
       AND ft.is_active
       AND tt.is_active
     FOR UPDATE OF c SKIP LOCKED
  ),
  marcados AS (
    UPDATE public.challenges c
       SET reminder_sent_at = now()
      FROM elegibles e
     WHERE c.id = e.id
    RETURNING c.id, c.from_team_id, c.to_team_id
  ),
  aviso AS (
    INSERT INTO public.notifications (profile_id, type, title, body, data)
    SELECT g.profile_id,
           'DESAFIO_RECIBIDO',
           CASE WHEN g.n = 1 THEN '⏳ Tenés un desafío sin responder'
                ELSE '⏳ Tenés ' || g.n || ' desafíos sin responder' END,
           CASE WHEN g.n = 1
                THEN g.nombres[1] || ' los desafió hace un par de días y espera tu respuesta. '
                     || 'Aceptalo para arreglar día y cancha, o rechazalo. Si no respondés, vence mañana.'
                ELSE public.lista_nombres(g.nombres) || ' los desafiaron y esperan tu respuesta. '
                     || 'Aceptá para arreglar día y cancha, o rechazá. Si no respondés, vencen mañana.'
           END,
           jsonb_build_object(
             'kind', 'challenge_reminder',
             'challengeId', g.ids[1],
             'challengeIds', to_jsonb(g.ids),
             'count', g.n,
             'url', 'tornear://challenge-inbox'
           )
      FROM (
        SELECT m.profile_id,
               count(*)::int                       AS n,
               array_agg(x.id ORDER BY x.id)       AS ids,
               array_agg(ft.name ORDER BY x.id)    AS nombres
          FROM marcados x
          JOIN public.teams ft ON ft.id = x.from_team_id
          JOIN public.team_members m ON m.team_id = x.to_team_id
                                    AND m.role IN ('CAPITAN', 'SUBCAPITAN')
          JOIN public.profiles p ON p.id = m.profile_id
         WHERE p.username NOT LIKE 'usuario\_eliminado\_%'
         GROUP BY m.profile_id
      ) g
    RETURNING 1
  )
  SELECT count(*) INTO v_sent FROM marcados;

  RETURN v_sent;
END;
$function$;

COMMENT ON FUNCTION public.remind_pending_challenges() IS
  'Embudo 10/12, agrupado en P3-37 (11/12). Marca challenges.reminder_sent_at en los desafíos ENVIADA de 48 h a 7 días y manda UN recordatorio (DESAFIO_RECIBIDO + push) por capitán o subcapitán con todos los suyos. Lo corre el cron remind-pending-challenges; devuelve cuántos desafíos recordó.';

REVOKE ALL ON FUNCTION public.remind_pending_challenges() FROM PUBLIC, anon, authenticated;


-- ─── 3. Mercado: avisos de equipo sin respuesta se ocultan solos ──────────
ALTER TABLE public.market_team_posts
  ADD COLUMN IF NOT EXISTS auto_hidden_at timestamptz;

COMMENT ON COLUMN public.market_team_posts.auto_hidden_at IS
  'P3-37. Cuándo lo ocultó hide_unanswered_team_posts por postulados sin respuesta. Si el equipo lo reactiva, solo cuentan las postulaciones posteriores a esta fecha.';

CREATE OR REPLACE FUNCTION public.hide_unanswered_team_posts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_hidden integer := 0;
BEGIN
  WITH candidatos AS (
    SELECT p.id, p.team_id, p.created_by,
           count(*) FILTER (
             WHERE a.status IN ('PENDIENTE', 'VISTA')
               AND a.created_at > coalesce(p.auto_hidden_at, '-infinity'::timestamptz)
           )::int AS esperando
      FROM public.market_team_posts p
      JOIN public.market_team_post_applications a ON a.post_id = p.id
     WHERE p.is_active
     GROUP BY p.id
    HAVING bool_or(a.status IN ('PENDIENTE', 'VISTA')
                   AND a.created_at < now() - interval '3 days'
                   AND a.created_at > coalesce(p.auto_hidden_at, '-infinity'::timestamptz))
       AND NOT bool_or(a.status IN ('ACEPTADA', 'RECHAZADA')
                       AND a.updated_at > now() - interval '3 days')
  ),
  ocultos AS (
    UPDATE public.market_team_posts p
       SET is_active = false, auto_hidden_at = now(), updated_at = now()
      FROM candidatos c
     WHERE p.id = c.id
    RETURNING p.id
  ),
  aviso AS (
    INSERT INTO public.notifications (profile_id, type, title, body, data)
    SELECT c.created_by,
           'ANUNCIO',
           '🙈 Ocultamos tu aviso del Mercado',
           'Tenías ' || c.esperando
             || CASE WHEN c.esperando = 1 THEN ' jugador esperando' ELSE ' jugadores esperando' END
             || ' respuesta hace más de 3 días. Respondeles y volvé a publicarlo cuando quieras.',
           jsonb_build_object(
             'kind', 'market_post_hidden',
             'post_id', c.id,
             'team_id', c.team_id,
             'url', 'tornear://market-applications?postId=' || c.id || '&postType=TEAM'
           )
      FROM candidatos c
      JOIN public.profiles pr ON pr.id = c.created_by
     WHERE pr.username NOT LIKE 'usuario\_eliminado\_%'
    RETURNING 1
  )
  SELECT count(*) INTO v_hidden FROM ocultos;

  RETURN v_hidden;
END;
$function$;

COMMENT ON FUNCTION public.hide_unanswered_team_posts() IS
  'P3-37 (11/12/2026). Oculta los avisos de equipo del Mercado con postulados PENDIENTE o VISTA de más de 3 días y sin ninguna respuesta del equipo en esos 3 días; marca auto_hidden_at y le avisa a quien lo publicó. Cron hide-unanswered-team-posts; devuelve cuántos ocultó.';

REVOKE ALL ON FUNCTION public.hide_unanswered_team_posts() FROM PUBLIC, anon, authenticated;

-- Una vez por día a las 14:00 UTC (11 h en Argentina), en :00 como los otros
-- avisos (20260929170000, Disk IO): el aviso no cae de madrugada.
SELECT cron.schedule(
  'hide-unanswered-team-posts',
  '0 14 * * *',
  $$SELECT public.hide_unanswered_team_posts()$$
);
