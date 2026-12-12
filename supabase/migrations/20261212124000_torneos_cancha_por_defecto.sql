-- Cargar un resultado de un partido sin cancha (los cruces de la llave nacen sin
-- cancha) en un torneo que suma al ranking frenaba con VENUE_REQUIRED. Ahora toma
-- la primera cancha del torneo. Lo encontró la simulación de La Mano de D10S.

create or replace function public.apply_tournament_result(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb, p_wo text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m       public.matches%rowtype;
  v_me      uuid := public.current_profile_id();
  v_format  public.team_format;
  v_before_a int[];
  v_before_b int[];
  v_after   int[];
  v_team    uuid;
  v_before  int[];
  ev        record;
  v_scorers_a jsonb;
  v_scorers_b jsonb;
  v_mvp_a   uuid;
  v_mvp_b   uuid;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if p_goals_a < 0 or p_goals_b < 0 then raise exception 'INVALID_SCORE'; end if;
  if p_wo is not null and p_wo not in ('A','B') then raise exception 'INVALID_WO'; end if;

  -- Eventos: cada jugador tiene que estar en el plantel de uno de los dos equipos.
  create temp table if not exists pg_temp.t_events (
    player_id uuid, team_id uuid, profile_id uuid, kind public.tournament_event_kind, quantity int) on commit drop;
  truncate pg_temp.t_events;
  insert into pg_temp.t_events
  select tp.id, e.team_id, tp.profile_id, (x->>'kind')::public.tournament_event_kind, coalesce((x->>'quantity')::int, 1)
    from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) x
    join public.tournament_players tp on tp.id = (x->>'player_id')::uuid
    join public.tournament_entries e on e.id = tp.entry_id
   where e.division_id = v_m.division_id and e.team_id in (v_m.team_a_id, v_m.team_b_id)
     and coalesce((x->>'quantity')::int, 1) > 0;
  if (select count(*) from pg_temp.t_events) <> (select count(*) from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) x
                                                   where coalesce((x->>'quantity')::int, 1) > 0) then
    raise exception 'PLAYER_NOT_IN_MATCH';
  end if;
  if p_wo is null and (
       coalesce((select sum(quantity) from pg_temp.t_events where kind = 'GOL' and team_id = v_m.team_a_id), 0) > p_goals_a
    or coalesce((select sum(quantity) from pg_temp.t_events where kind = 'GOL' and team_id = v_m.team_b_id), 0) > p_goals_b) then
    raise exception 'GOALS_MISMATCH';
  end if;
  if (select count(*) from pg_temp.t_events where kind = 'MVP') > 1 then raise exception 'ONE_MVP'; end if;

  if v_m.status = 'PENDIENTE' then
    -- Sin cancha (p. ej. un cruce de la llave): toma la primera cancha del torneo, así un
    -- partido de ranking se puede cargar sin pasar antes por «Horarios y canchas».
    update public.matches m
       set status = 'CONFIRMADO', scheduled_at = coalesce(m.scheduled_at, now()),
           venue_id = coalesce(m.venue_id, ven.id),
           location = coalesce(m.location, ven.name),
           location_lat = coalesce(m.location_lat, ven.lat),
           location_lng = coalesce(m.location_lng, ven.lng)
      from public.tournaments t
      left join public.venues ven on ven.id = t.venue_ids[1]
     where m.id = p_match_id and t.id = m.tournament_id;
  end if;

  select coalesce(v_m.format, t.preferred_format) into v_format from public.teams t where t.id = v_m.team_a_id;
  perform public.ensure_team_ranking_row(v_m.team_a_id, v_format);
  perform public.ensure_team_ranking_row(v_m.team_b_id, v_format);
  v_before_a := public.tournament_team_counters(v_m.team_a_id, v_format);
  v_before_b := public.tournament_team_counters(v_m.team_b_id, v_format);

  insert into public.tournament_match_events (match_id, player_id, team_id, kind, quantity, created_by)
  select p_match_id, player_id, team_id, kind, quantity, v_me from pg_temp.t_events;

  if p_wo is not null then
    update public.matches
       set status = (case when p_wo = 'A' then 'WO_A' else 'WO_B' end)::public.match_status, finished_at = now()
     where id = p_match_id;
    insert into public.match_results (match_id, team_id, submitted_by, goals_scored, goals_against)
    values (p_match_id, v_m.team_a_id, v_me, case when p_wo = 'A' then 3 else 0 end, case when p_wo = 'A' then 0 else 3 end),
           (p_match_id, v_m.team_b_id, v_me, case when p_wo = 'B' then 3 else 0 end, case when p_wo = 'B' then 0 else 3 end);
  else
    select coalesce(jsonb_agg(jsonb_build_object('profile_id', profile_id, 'goals', g)), '[]'::jsonb) into v_scorers_a
      from (select profile_id, sum(quantity)::int g from pg_temp.t_events
             where kind = 'GOL' and team_id = v_m.team_a_id and profile_id is not null group by profile_id) s;
    select coalesce(jsonb_agg(jsonb_build_object('profile_id', profile_id, 'goals', g)), '[]'::jsonb) into v_scorers_b
      from (select profile_id, sum(quantity)::int g from pg_temp.t_events
             where kind = 'GOL' and team_id = v_m.team_b_id and profile_id is not null group by profile_id) s;
    select profile_id into v_mvp_a from pg_temp.t_events where kind = 'MVP' and team_id = v_m.team_a_id;
    select profile_id into v_mvp_b from pg_temp.t_events where kind = 'MVP' and team_id = v_m.team_b_id;

    insert into public.match_participants (match_id, profile_id, team_id)
    select distinct on (profile_id) p_match_id, profile_id, team_id from pg_temp.t_events where profile_id is not null
    on conflict (match_id, profile_id) do nothing;

    -- El segundo insert dispara resolve_match → FINALIZADO → apply_match_outcome.
    insert into public.match_results (match_id, team_id, submitted_by, goals_scored, goals_against, scorers, mvp_id)
    values (p_match_id, v_m.team_a_id, v_me, p_goals_a, p_goals_b, v_scorers_a, coalesce(v_mvp_a, v_mvp_b));
    insert into public.match_results (match_id, team_id, submitted_by, goals_scored, goals_against, scorers, mvp_id)
    values (p_match_id, v_m.team_b_id, v_me, p_goals_b, p_goals_a, v_scorers_b, coalesce(v_mvp_a, v_mvp_b));
  end if;

  foreach v_team in array array[v_m.team_a_id, v_m.team_b_id] loop
    v_before := case when v_team = v_m.team_a_id then v_before_a else v_before_b end;
    v_after := public.tournament_team_counters(v_team, v_format);
    insert into public.tournament_match_ledger
      (match_id, team_id, format, global_delta, format_delta, played, wins, draws, losses, goals_for, goals_against)
    values (p_match_id, v_team, v_format,
            v_after[1] - v_before[1], v_after[2] - v_before[2], v_after[3] - v_before[3],
            v_after[4] - v_before[4], v_after[5] - v_before[5], v_after[6] - v_before[6],
            v_after[7] - v_before[7], v_after[8] - v_before[8]);
  end loop;
end;
$$;
