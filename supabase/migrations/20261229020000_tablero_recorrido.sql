-- P3-70: tablero «Recorrido» (de la cuenta nueva al primer partido), partidos
-- comunes separados de los de torneo y días cortados a la medianoche argentina.
--
-- Vuelta atrás: drop de las 3 funciones nuevas; las otras 3, como estaban en 01a;
-- y `alter function … reset timezone` en las dashboard_*.

-- 1. Partidos comunes aparte de los de torneo.
drop function public.dashboard_activity_timeseries(date, date);
CREATE OR REPLACE FUNCTION public.dashboard_activity_timeseries(p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS TABLE(day date, matches_created bigint, matches_scheduled bigint, matches_finished bigint, tournament_finished bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_from date;
  v_to   date;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid() AND is_admin = true
  ) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED: se requiere is_admin';
  END IF;

  v_to   := COALESCE(p_to, current_date);
  v_from := COALESCE(p_from, v_to - 29);

  IF v_from > v_to THEN
    RAISE EXCEPTION 'INVALID_RANGE: p_from debe ser anterior o igual a p_to';
  END IF;

  IF v_to - v_from > 366 THEN
    v_from := v_to - 366;
  END IF;

  -- Tres columnas y no cuatro: NO hay serie de cancelados a propósito.
  -- `matches` no tiene `cancelled_at`, así que la única fecha disponible
  -- para un CANCELADO sería `updated_at`, que cualquier escritura posterior
  -- mueve. Una serie que se corre sola con el tiempo es peor que no tenerla
  -- — el total por estado sigue estando en dashboard_matches_by_status.
  RETURN QUERY
  WITH date_series AS (
    SELECT generate_series(v_from, v_to, interval '1 day')::date AS day
  )
  SELECT
    ds.day,
    (SELECT COUNT(*) FROM public.matches m
      WHERE m.tournament_id IS NULL
        AND m.created_at >= ds.day::timestamptz
        AND m.created_at <  (ds.day + 1)::timestamptz)::bigint,
    (SELECT COUNT(*) FROM public.matches m
      WHERE m.tournament_id IS NULL
        AND m.scheduled_at >= ds.day::timestamptz
        AND m.scheduled_at <  (ds.day + 1)::timestamptz
        AND m.status <> 'CANCELADO')::bigint,
    (SELECT COUNT(*) FROM public.matches m
      WHERE m.tournament_id IS NULL
        AND m.finished_at >= ds.day::timestamptz
        AND m.finished_at <  (ds.day + 1)::timestamptz)::bigint,
    (SELECT COUNT(*) FROM public.matches m
      WHERE m.tournament_id IS NOT NULL
        AND m.finished_at >= ds.day::timestamptz
        AND m.finished_at <  (ds.day + 1)::timestamptz)::bigint
  FROM date_series ds
  ORDER BY ds.day;
END;
$function$;

CREATE OR REPLACE FUNCTION public.dashboard_checkin_timeseries(p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS TABLE(day date, participants bigint, checkins bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_from date;
  v_to   date;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid() AND is_admin = true
  ) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED: se requiere is_admin';
  END IF;

  v_to   := COALESCE(p_to, current_date);
  v_from := COALESCE(p_from, v_to - 29);

  IF v_from > v_to THEN
    RAISE EXCEPTION 'INVALID_RANGE: p_from debe ser anterior o igual a p_to';
  END IF;

  IF v_to - v_from > 366 THEN
    v_from := v_to - 366;
  END IF;

  -- `match_participants` no tiene created_at propio, así que la fila se
  -- imputa al día del PARTIDO, no al de la convocatoria. Es además lo que
  -- interesa: la tasa de check-in es una propiedad del partido jugado.
  -- COALESCE porque scheduled_at es nullable (un partido PENDIENTE todavía
  -- no tiene fecha) y sin él esas filas desaparecerían del denominador.
  RETURN QUERY
  WITH date_series AS (
    SELECT generate_series(v_from, v_to, interval '1 day')::date AS day
  ),
  participation AS (
    SELECT
      COALESCE(m.started_at, m.scheduled_at, m.created_at)::date AS day,
      COUNT(*)::bigint AS participants,
      COUNT(*) FILTER (WHERE mp.did_checkin)::bigint AS checkins
    FROM public.match_participants mp
    JOIN public.matches m ON m.id = mp.match_id
    WHERE m.status <> 'CANCELADO'
      AND m.tournament_id IS NULL
    GROUP BY 1
  )
  SELECT
    ds.day,
    COALESCE(p.participants, 0)::bigint,
    COALESCE(p.checkins, 0)::bigint
  FROM date_series ds
  LEFT JOIN participation p ON p.day = ds.day
  ORDER BY ds.day;
END;
$function$;

CREATE OR REPLACE FUNCTION public.dashboard_overview_kpis()
 RETURNS TABLE(matches_today bigint, matches_live bigint, matches_upcoming_7d bigint, disputes_pending bigint, wo_claims_pending bigint, reports_pending bigint, errors_24h bigint, errors_prev_24h bigint, signups_7d bigint, signups_prev_7d bigint, matches_created_7d bigint, matches_created_prev_7d bigint, active_teams bigint, total_teams bigint, checkin_rate_30d numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid() AND is_admin = true
  ) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED: se requiere is_admin';
  END IF;

  RETURN QUERY
  SELECT
    -- Partidos agendados para hoy, en cualquier estado salvo cancelado:
    -- lo que el admin necesita saber es cuántos hay en juego, no cuántos
    -- se dieron de baja.
    (SELECT COUNT(*) FROM public.matches
      WHERE scheduled_at::date = current_date
        AND status <> 'CANCELADO')::bigint,

    (SELECT COUNT(*) FROM public.matches WHERE status = 'EN_VIVO')::bigint,

    (SELECT COUNT(*) FROM public.matches
      WHERE scheduled_at >= now()
        AND scheduled_at < now() + interval '7 days'
        AND status IN ('PENDIENTE', 'CONFIRMADO'))::bigint,

    (SELECT COUNT(*) FROM public.matches WHERE status = 'EN_DISPUTA')::bigint,

    (SELECT COUNT(*) FROM public.wo_claims
      WHERE status = 'PENDIENTE_REVISION')::bigint,

    (SELECT COUNT(*) FROM public.content_reports
      WHERE status = 'PENDING')::bigint,

    (SELECT COUNT(*) FROM public.app_logs
      WHERE level = 'error'
        AND created_at >= now() - interval '24 hours')::bigint,

    -- Las 24h anteriores a esas, para la variación. Ventana cerrada por
    -- los dos lados: sin el límite superior contaría también las últimas
    -- 24h y la comparación daría siempre positiva.
    (SELECT COUNT(*) FROM public.app_logs
      WHERE level = 'error'
        AND created_at >= now() - interval '48 hours'
        AND created_at <  now() - interval '24 hours')::bigint,

    (SELECT COUNT(*) FROM public.profiles
      WHERE created_at >= now() - interval '7 days')::bigint,

    (SELECT COUNT(*) FROM public.profiles
      WHERE created_at >= now() - interval '14 days'
        AND created_at <  now() - interval '7 days')::bigint,

    (SELECT COUNT(*) FROM public.matches
      WHERE tournament_id IS NULL
        AND created_at >= now() - interval '7 days')::bigint,

    (SELECT COUNT(*) FROM public.matches
      WHERE tournament_id IS NULL
        AND created_at >= now() - interval '14 days'
        AND created_at <  now() - interval '7 days')::bigint,

    (SELECT COUNT(*) FROM public.teams WHERE is_active)::bigint,
    (SELECT COUNT(*) FROM public.teams)::bigint,

    -- Tasa de check-in: convocados que efectivamente marcaron presencia,
    -- sobre partidos de los últimos 30 días. NULLIF evita la división por
    -- cero cuando no hubo ningún partido en la ventana — devuelve NULL, y
    -- la UI distingue "no hubo partidos" de "0%", que no es lo mismo.
    (SELECT ROUND(
              COUNT(*) FILTER (WHERE mp.did_checkin)::numeric
              / NULLIF(COUNT(*), 0) * 100, 1)
       FROM public.match_participants mp
       JOIN public.matches m ON m.id = mp.match_id
      WHERE m.tournament_id IS NULL
        AND COALESCE(m.started_at, m.scheduled_at, m.created_at)
            >= now() - interval '30 days');
END;
$function$;

-- 2. Cuentas de prueba: el mismo criterio de D-79 en un solo lugar.
create function public.dashboard_test_profiles() returns setof uuid
language sql stable security definer set search_path to 'public'
as $$
  select p.id from public.profiles p join auth.users u on u.id = p.auth_user_id
   where u.email ilike '%@tornear.com' or u.email ~* '(prueba|test)';
$$;
revoke all on function public.dashboard_test_profiles() from public, anon, authenticated;

-- 3. El recorrido. Con zona no se cuentan las cuentas sin perfil: no se sabe de dónde son.
create function public.dashboard_journey(p_from date default null, p_to date default null, p_zone text default null)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare
  v_to date := coalesce(p_to, current_date);
  v_from date := coalesce(p_from, coalesce(p_to, current_date) - 29);
  v_zone text := nullif(trim(p_zone), '');
  v_start timestamptz;
  v_end timestamptz;
  v_days int := coalesce((select value from public.app_settings where key = 'sweep_challenge_expiry_days'), 3)::int;
begin
  if not exists (select 1 from public.profiles where auth_user_id = auth.uid() and is_admin) then
    raise exception 'NOT_AUTHORIZED: se requiere is_admin';
  end if;
  if v_from > v_to then
    raise exception 'INVALID_RANGE: p_from debe ser anterior o igual a p_to';
  end if;
  v_from := greatest(v_from, v_to - 366);
  v_start := v_from::timestamptz;
  v_end := (v_to + 1)::timestamptz;

  return (
    with test as materialized (select t.id from public.dashboard_test_profiles() t(id)),
    test_teams as materialized (
      select t.id from public.teams t
       where t.name ~* '(prueba|test)'
          or exists (select 1 from public.team_members tm join test on test.id = tm.profile_id
                      where tm.team_id = t.id and tm.role = 'CAPITAN')
    ),
    people as (
      select p.id, exists (select 1 from public.team_members tm where tm.profile_id = p.id) in_team
        from public.profiles p join auth.users u on u.id = p.auth_user_id
       where u.created_at >= v_start and u.created_at < v_end
         and p.id not in (select id from test)
         and (v_zone is null or p.zone = v_zone)
    ),
    squads as (
      select t.id, fr.min_players_to_start needed,
             (select count(*) from public.team_members tm where tm.team_id = t.id) members
        from public.teams t join public.format_rules fr on fr.format = t.preferred_format
       where t.created_at >= v_start and t.created_at < v_end
         and t.is_active and not t.tournament_only
         and t.id not in (select id from test_teams)
         and (v_zone is null or t.zone = v_zone)
    ),
    ch as (
      select c.status, c.updated_at - c.created_at >= make_interval(days => v_days) expired
        from public.challenges c
        join public.teams a on a.id = c.from_team_id
        join public.teams b on b.id = c.to_team_id
       where c.created_at >= v_start and c.created_at < v_end
         and a.id not in (select id from test_teams) and b.id not in (select id from test_teams)
         and (v_zone is null or v_zone in (a.zone, b.zone))
    ),
    ma as (
      select m.status,
             exists (select 1 from public.match_proposals p where p.match_id = m.id) proposed,
             exists (select 1 from public.match_proposals p where p.match_id = m.id and p.status = 'ACEPTADA') confirmed
        from public.matches m
        join public.teams a on a.id = m.team_a_id
        join public.teams b on b.id = m.team_b_id
       where m.tournament_id is null
         and m.created_at >= v_start and m.created_at < v_end
         and a.id not in (select id from test_teams) and b.id not in (select id from test_teams)
         and (v_zone is null or v_zone in (a.zone, b.zone))
    ),
    web as (
      select l.details ->> 'event' event, l.user_id
        from public.app_logs l
       where l.message = 'organizador.web' and l.user_id is not null
         and l.created_at >= v_start and l.created_at < v_end
         and not exists (select 1 from public.profiles p join test on test.id = p.id where p.auth_user_id = l.user_id)
    )
    select jsonb_build_object(
      'accounts', case when v_zone is null then (
          select count(*) from auth.users u
           where u.created_at >= v_start and u.created_at < v_end
             and u.email is distinct from null
             and u.email not ilike '%@tornear.com' and u.email !~* '(prueba|test)') end,
      'profiles', (select count(*) from people),
      'in_team', (select count(*) from people where in_team),
      'teams', (select count(*) from squads),
      'teams_2plus', (select count(*) from squads where members >= 2),
      'teams_ready', (select count(*) from squads where members >= needed),
      'challenges', (select jsonb_build_object(
          'sent', count(*),
          'accepted', count(*) filter (where status = 'ACEPTADA'),
          'unanswered', count(*) filter (where status = 'RECHAZADA' and expired),
          'rejected', count(*) filter (where status = 'RECHAZADA' and not expired),
          'cancelled', count(*) filter (where status = 'CANCELADA'),
          'waiting', count(*) filter (where status = 'ENVIADA')) from ch),
      'matches', (select jsonb_build_object(
          'agreed', count(*),
          'proposed', count(*) filter (where proposed),
          'confirmed', count(*) filter (where confirmed),
          'played', count(*) filter (where status in ('FINALIZADO', 'EN_DISPUTA'))) from ma),
      'tournament_played', (
          select count(*) from public.matches m join public.tournaments t on t.id = m.tournament_id
           where m.status = 'FINALIZADO' and m.finished_at >= v_start and m.finished_at < v_end
             and not t.is_demo and (v_zone is null or t.zone = v_zone)),
      'organizer_web', (select jsonb_build_object(
          'people', count(distinct user_id),
          'visits', count(*) filter (where event = 'ingreso'),
          'results', count(*) filter (where event = 'resultado'),
          'sheets', count(*) filter (where event = 'planilla'),
          'cards', count(*) filter (where event = 'placa')) from web)
    )
  );
end;
$$;

-- 4. Partidos comunes acordados que todavía no se confirmaron, con el motivo.
create function public.dashboard_stuck_matches(p_zone text default null)
returns table(match_id uuid, team_a text, team_b text, zone text, match_type public.match_type, reason text, since timestamptz, members_a integer, members_b integer, needed integer)
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not exists (select 1 from public.profiles where auth_user_id = auth.uid() and is_admin) then
    raise exception 'NOT_AUTHORIZED: se requiere is_admin';
  end if;
  return query
  select m.id, a.name, b.name, a.zone, m.match_type,
         case when lp.status is null then 'SIN_PROPUESTA'
              when lp.status = 'PENDIENTE' then 'SIN_RESPUESTA'
              else 'RECHAZADA' end,
         coalesce(lp.created_at, m.created_at),
         (select count(*)::int from public.team_members tm where tm.team_id = a.id),
         (select count(*)::int from public.team_members tm where tm.team_id = b.id),
         fr.min_players_to_start::int
    from public.matches m
    join public.teams a on a.id = m.team_a_id
    join public.teams b on b.id = m.team_b_id
    left join lateral (
      select p.status, p.created_at, p.format from public.match_proposals p
       where p.match_id = m.id order by (p.status = 'PENDIENTE') desc, p.created_at desc limit 1) lp on true
    left join public.format_rules fr on fr.format = coalesce(lp.format, a.preferred_format)
   where m.tournament_id is null and m.status = 'PENDIENTE'
     and (nullif(trim(p_zone), '') is null or p_zone in (a.zone, b.zone))
     and not exists (select 1 from public.team_members tm join public.dashboard_test_profiles() t(id) on t.id = tm.profile_id
                      where tm.team_id in (a.id, b.id) and tm.role = 'CAPITAN')
     and a.name !~* '(prueba|test)' and b.name !~* '(prueba|test)'
   order by coalesce(lp.created_at, m.created_at)
   limit 200;
end;
$$;

revoke all on function public.dashboard_activity_timeseries(date, date) from public, anon;
revoke all on function public.dashboard_journey(date, date, text) from public, anon;
revoke all on function public.dashboard_stuck_matches(text) from public, anon;
grant execute on function public.dashboard_activity_timeseries(date, date) to authenticated, service_role;
grant execute on function public.dashboard_journey(date, date, text) to authenticated, service_role;
grant execute on function public.dashboard_stuck_matches(text) to authenticated, service_role;

create index if not exists app_logs_organizer_web_idx on public.app_logs (created_at) where message = 'organizador.web';

-- 5. Los días del panel cambian a las 0 h de Argentina, no a las 21.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname like 'dashboard\_%' and p.proname <> 'dashboard_test_profiles'
  loop
    execute format('alter function %s set timezone to %L', f, 'America/Argentina/Buenos_Aires');
  end loop;
end $$;
