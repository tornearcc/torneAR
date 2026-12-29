-- P3-73 · Desafíos sin respuesta: elegir rivales activos (29/12/2026)
--   1. Activo = el capitán o subcapitán abrió la app, el equipo desafió o se creó.
--      Los demás registros no cuentan: algunos los escribe el servidor.
--   2. search_teams: los activos primero y con su franja. Al inactivo no se lo marca.
--   3. get_team_activity: la franja de un equipo, para avisar antes de desafiarlo.
--   4. get_suggested_rivals: misma regla, y p_only_active para ofrecer otros rivales.
--   5. El aviso de desafío vencido abre rivales activos.
-- Compatible con las versiones anteriores de la app: solo se agregan datos.

create or replace function public.team_leaders_last_active()
 returns table(team_id uuid, last_active timestamptz)
 language sql stable security definer
 set search_path to 'public'
as $function$
  select x.team_id, max(x.t)
    from (
      select m.team_id, l.created_at t
        from app_logs l
        join profiles p on p.auth_user_id = l.user_id
        join team_members m on m.profile_id = p.id and m.role in ('CAPITAN', 'SUBCAPITAN')
       where l.message = 'Apertura del día' and l.created_at > now() - interval '30 days'
      union all
      select c.from_team_id, c.created_at from challenges c where c.created_at > now() - interval '30 days'
      union all
      select t.id, t.created_at from teams t where t.created_at > now() - interval '30 days'
    ) x
   group by x.team_id;
$function$;
revoke all on function public.team_leaders_last_active() from public, anon, authenticated;

-- HOY (día argentino), SEMANA (7 días) o null.
create or replace function public.team_activity_band(p_last timestamptz)
 returns text
 language sql stable
 set search_path to 'public'
as $function$
  select case
    when p_last is null or p_last <= now() - interval '7 days' then null
    when (p_last at time zone 'America/Argentina/Buenos_Aires')::date
       = (now() at time zone 'America/Argentina/Buenos_Aires')::date then 'HOY'
    else 'SEMANA' end;
$function$;
revoke all on function public.team_activity_band(timestamptz) from public, anon, authenticated;

create or replace function public.get_team_activity(p_team_id uuid)
 returns text
 language sql stable security definer
 set search_path to 'public'
as $function$
  select coalesce(team_activity_band(
    (select a.last_active from team_leaders_last_active() a where a.team_id = t.id)), 'INACTIVO')
    from teams t where t.id = p_team_id;
$function$;
revoke all on function public.get_team_activity(uuid) from public, anon;
grant execute on function public.get_team_activity(uuid) to authenticated, service_role;

drop function public.search_teams(text, text, team_category, team_format, integer, integer);
CREATE OR REPLACE FUNCTION public.search_teams(p_search text DEFAULT NULL::text, p_zone text DEFAULT NULL::text, p_category team_category DEFAULT NULL::team_category, p_format team_format DEFAULT NULL::team_format, p_min_elo integer DEFAULT 0, p_max_elo integer DEFAULT 9999)
 RETURNS TABLE(team_id uuid, team_name text, shield_url text, zone text, category team_category, preferred_format team_format, elo_rating integer, fair_play_score numeric, season_wins integer, season_losses integer, season_draws integer, matches_played integer, in_ranking boolean, activity text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    t.id, t.name, t.shield_url, t.zone, t.category, t.preferred_format, t.elo_rating,
    t.fair_play_score, t.season_wins, t.season_losses, t.season_draws, t.matches_played, t.in_ranking,
    team_activity_band(a.last_active)
  from teams t
  left join team_leaders_last_active() a on a.team_id = t.id
  where t.is_active AND NOT t.tournament_only
    and (p_search is null or p_search = '' or t.name ilike '%' || p_search || '%')
    and (p_zone is null or t.zone = p_zone)
    and (p_category is null or t.category = p_category)
    and (p_format is null or t.preferred_format = p_format)
    and t.elo_rating between p_min_elo and p_max_elo
  order by (team_activity_band(a.last_active) is not null) desc, t.elo_rating desc limit 50;
$function$;
revoke all on function public.search_teams(text, text, team_category, team_format, integer, integer) from public, anon;
grant execute on function public.search_teams(text, text, team_category, team_format, integer, integer) to authenticated, service_role;

drop function public.get_suggested_rivals(uuid, integer);
CREATE OR REPLACE FUNCTION public.get_suggested_rivals(p_team_id uuid, p_limit integer DEFAULT 10, p_only_active boolean DEFAULT false)
 RETURNS TABLE(team_id uuid, team_name text, shield_url text, zone text, preferred_format team_format, elo_rating integer, matches_played integer, member_count integer, distance_km numeric, has_rival_post boolean, rival_post_when text, last_active_at timestamp with time zone, score numeric, reasons text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_me       teams%rowtype;
  v_lat      numeric;
  v_lng      numeric;
  v_max_km   numeric := coalesce((SELECT value FROM app_settings WHERE key = 'rival_suggest_max_km'), 60);
  v_slots    integer := greatest(coalesce((SELECT value FROM app_settings WHERE key = 'confirm_guest_slots'), 1)::integer, 0);
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM team_members tm JOIN profiles p ON p.id = tm.profile_id
     WHERE tm.team_id = p_team_id AND p.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'No autorizado: no sos parte de este equipo';
  END IF;

  SELECT * INTO v_me FROM teams WHERE id = p_team_id;
  SELECT zc.lat, zc.lng INTO v_lat, v_lng FROM zone_centroids() zc WHERE zc.zone_name = v_me.zone;

  RETURN QUERY
  WITH zc AS (SELECT * FROM zone_centroids()),
  act AS MATERIALIZED (SELECT * FROM team_leaders_last_active()),
  base AS (
    SELECT t.*,
           CASE WHEN t.zone = v_me.zone THEN 0::numeric
                ELSE geo_distance_km(v_lat, v_lng, z.lat, z.lng) END AS km
      FROM teams t
      LEFT JOIN zc z ON z.zone_name = t.zone
     WHERE t.is_active AND NOT t.tournament_only
       AND t.id <> p_team_id
       AND t.category = v_me.category
  ),
  cand AS (
    SELECT b.*,
           (SELECT count(*)::integer FROM team_members m WHERE m.team_id = b.id) AS members,
           a.last_active,
           rp.team_id IS NOT NULL AS has_post,
           CASE WHEN rp.team_id IS NOT NULL
                THEN rival_post_when(rp.days, rp.time_slots, rp.match_date, rp.match_time) END AS post_when,
           (SELECT count(*) FROM challenges c
             WHERE c.to_team_id = b.id AND c.created_at > now() - interval '60 days') AS recv,
           (SELECT count(*) FROM challenges c
             WHERE c.to_team_id = b.id AND c.created_at > now() - interval '60 days'
               AND c.status = 'ACEPTADA') AS recv_ok,
           fr.min_players_to_start AS min_players
      FROM base b
      LEFT JOIN act a ON a.team_id = b.id
      LEFT JOIN rival_posts rp ON rp.team_id = b.id AND rp.closed_at IS NULL AND rp.expires_at > now()
      LEFT JOIN format_rules fr ON fr.format = b.preferred_format
     WHERE (b.km IS NOT NULL AND b.km <= v_max_km)
       -- Sólo activos: tampoco vuelve a ofrecer al que hace poco no respondió o rechazó.
       AND (NOT p_only_active OR (
             a.last_active > now() - interval '7 days'
         AND NOT EXISTS (
               SELECT 1 FROM challenges c
                WHERE c.from_team_id = p_team_id AND c.to_team_id = b.id
                  AND c.status = 'RECHAZADA' AND c.updated_at > now() - interval '14 days')))
       AND NOT EXISTS (
         SELECT 1 FROM team_members a JOIN team_members x ON x.profile_id = a.profile_id
          WHERE a.team_id = b.id AND x.team_id = p_team_id)
       AND NOT EXISTS (
         SELECT 1 FROM challenges c
          WHERE c.status = 'ENVIADA'
            AND ((c.from_team_id = b.id AND c.to_team_id = p_team_id)
              OR (c.from_team_id = p_team_id AND c.to_team_id = b.id)))
       AND NOT EXISTS (
         SELECT 1 FROM matches mt
          WHERE mt.status IN ('PENDIENTE', 'CONFIRMADO', 'EN_VIVO', 'EN_DISPUTA')
            AND ((mt.team_a_id = b.id AND mt.team_b_id = p_team_id)
              OR (mt.team_a_id = p_team_id AND mt.team_b_id = b.id)))
       AND NOT EXISTS (
         SELECT 1 FROM team_members a
           JOIN team_members x ON x.team_id = p_team_id
           JOIN user_blocks ub
             ON (ub.blocker_profile_id = a.profile_id AND ub.blocked_profile_id = x.profile_id)
             OR (ub.blocker_profile_id = x.profile_id AND ub.blocked_profile_id = a.profile_id)
          WHERE a.team_id = b.id)
  ),
  scored AS (
    SELECT c.*,
           abs(coalesce(c.elo_rating, 1000) - coalesce(v_me.elo_rating, 1000)) AS elo_gap,
           format_gap(c.preferred_format, v_me.preferred_format) AS fgap,
           (c.members >= greatest(coalesce(c.min_players, 1) - v_slots, 1)) AS squad_ok
      FROM cand c
  ),
  final AS (
    SELECT s.*,
      round((
          0.35 * exp(-s.km / 15.0)
        + 0.25 * CASE
                   WHEN s.last_active > now() - interval '2 days'  THEN 1.0
                   WHEN s.last_active > now() - interval '7 days'  THEN 0.8
                   WHEN s.last_active > now() - interval '30 days' THEN 0.4
                   ELSE 0.1 END
        + 0.20 * greatest(0, 1 - s.elo_gap / 400.0)
        + 0.10 * CASE WHEN s.squad_ok THEN 1.0 WHEN s.members >= 2 THEN 0.4 ELSE 0 END
        + 0.10 * CASE s.fgap WHEN 0 THEN 1.0 WHEN 1 THEN 0.5 ELSE 0.1 END
        + CASE WHEN s.has_post THEN 0.5 ELSE 0 END
        - CASE WHEN s.recv >= 3 AND s.recv_ok = 0 THEN 0.3 ELSE 0 END
      )::numeric, 4) AS pts
    FROM scored s
  )
  SELECT f.id, f.name, f.shield_url, f.zone, f.preferred_format, f.elo_rating, f.matches_played,
         f.members, round(f.km, 1), f.has_post, f.post_when, f.last_active, f.pts,
         array_remove(ARRAY[
           CASE WHEN f.has_post THEN 'Busca rival · ' || f.post_when END,
           CASE WHEN f.elo_gap <= 100 THEN 'Nivel parecido' END,
           CASE team_activity_band(f.last_active)
                WHEN 'HOY' THEN 'Activo hoy'
                WHEN 'SEMANA' THEN 'Activo esta semana' END,
           CASE WHEN f.squad_ok THEN 'Plantel completo' END,
           CASE WHEN f.fgap = 0 THEN 'Mismo formato' END
         ], NULL)
    FROM final f
   ORDER BY f.pts DESC, f.km ASC, f.id
   LIMIT least(greatest(coalesce(p_limit, 10), 1), 30);
END;
$function$;
revoke all on function public.get_suggested_rivals(uuid, integer, boolean) from public, anon;
grant execute on function public.get_suggested_rivals(uuid, integer, boolean) to authenticated, service_role;

-- Solo cambia el aviso al que desafió (texto, equipo y destino).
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
  v_present        int;
begin
  -- ═══════════════════════════════════════════════════════════
  -- 1. PENDIENTE que nunca se coordinó → CANCELADO
  -- ═══════════════════════════════════════════════════════════
  -- `coalesce(scheduled_at, created_at)` cubre las dos formas del zombi: el
  -- partido creado por accept_challenge que nunca recibió propuesta (fecha
  -- NULL) y el que tuvo una propuesta cuya fecha ya pasó sin confirmarse.
  -- P3-62: si además nadie propuso ni escribió nada, alcanza con
  -- `sweep_pending_untouched_days`.
  -- Una propuesta sin responder con fecha futura frena el cierre: el rival
  -- todavía puede aceptarla.
  for r in
    select m.id, m.team_a_id, m.team_b_id,
           coalesce(m.scheduled_at, m.created_at) >= now() - (v_pending_days || ' days')::interval as sin_tocar
    from matches m
    where m.status = 'PENDIENTE' and m.tournament_id is null
      and not exists (select 1 from match_proposals mp
                       where mp.match_id = m.id and mp.status = 'PENDIENTE' and mp.scheduled_at > now())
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
    select m.id, m.team_a_id, m.team_b_id, m.checkin_team_a_at, m.checkin_team_b_at,
           m.match_type, m.format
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

    -- P3-64: a un amistoso lo presenta una sola persona. Para dar un 3-0 en
    -- automático se sigue pidiendo el mínimo de siempre; sin él, se cancela y
    -- ninguno de los dos pierde.
    if v_winner_team_id is not null and r.match_type = 'AMISTOSO' then
      select count(*) into v_present
        from match_participants mp
       where mp.match_id = r.id and mp.team_id = v_winner_team_id
         and (mp.did_checkin or mp.lineup_role = 'TITULAR');

      if v_present < public.checkin_min_players(r.format) then
        update matches set status = 'CANCELADO' where id = r.id;

        insert into notifications (profile_id, type, title, body, data, is_read)
        select tm.profile_id,
               'PARTIDO_CANCELADO',
               'Amistoso cancelado',
               'Uno de los dos equipos no marcó su llegada, así que el amistoso se cerró solo. No cuenta para ninguno.',
               jsonb_build_object('match_id', r.id, 'reason', 'AMISTOSO_SIN_RIVAL'),
               false
        from team_members tm
        where tm.team_id in (r.team_a_id, r.team_b_id);

        v_noshow_cancelled := v_noshow_cancelled + 1;
        v_winner_team_id := null;
        v_loser_team_id  := null;
      end if;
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
                     || ' días. Buscá otro rival que esté activo cerca tuyo.'
                else public.lista_nombres(g.nombres) || ' no respondieron en ' || v_challenge_days::int
                     || ' días. Buscá otros rivales que estén activos cerca tuyo.'
           end,
           jsonb_build_object('challenge_id', g.ids[1], 'challenge_ids', to_jsonb(g.ids),
                              'reason', 'SIN_RESPUESTA',
                              'from_team_id', g.from_team_id,
                              'url', 'tornear://rival-search?expired=1&teamId=' || g.from_team_id),
           false
      from (
        select tm.profile_id,
               count(*)::int                                                  as n,
               (array_agg(e.from_team_id order by e.id))[1]                   as from_team_id,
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
