-- ============================================================================
-- Torneos · etapa 3 · tarea 7: la ficha del partido sabe lo que puede hacer
-- cada uno (carga del capitán, check-in) y si hay cargas para validar.
-- Plan: docs/superpowers/plans/2026-12-11-torneos-etapa-3.md
-- ============================================================================

create or replace function public.get_tournament_match(p_match_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
  v_div public.tournament_divisions%rowtype;
  v_cap_a boolean;
  v_cap_b boolean;
  v_adm_a boolean;
  v_adm_b boolean;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_view_tournament(v_m.tournament_id);
  select * into v_div from public.tournament_divisions where id = v_m.division_id;
  v_cap_a := public.is_team_captain(v_m.team_a_id);
  v_cap_b := public.is_team_captain(v_m.team_b_id);
  v_adm_a := exists (select 1 from public.team_members where team_id = v_m.team_a_id and profile_id = public.current_profile_id()
                       and role in ('CAPITAN','SUBCAPITAN','DIRECTOR_TECNICO'));
  v_adm_b := exists (select 1 from public.team_members where team_id = v_m.team_b_id and profile_id = public.current_profile_id()
                       and role in ('CAPITAN','SUBCAPITAN','DIRECTOR_TECNICO'));
  return jsonb_build_object(
    'control', jsonb_build_object(
      'result_mode', v_div.result_mode,
      'checkin_required', v_div.checkin_required,
      -- Lado que carga este usuario como capitán (null si no es capitán o lo es de los dos).
      'my_captain_side', case when v_cap_a and not v_cap_b then 'A' when v_cap_b and not v_cap_a then 'B' end,
      'my_checkin_side', case when v_adm_a and not v_adm_b then 'A' when v_adm_b and not v_adm_a then 'B' end,
      'proposal_count', (select count(*) from public.tournament_result_proposals p where p.match_id = v_m.id),
      'my_proposal', exists (select 1 from public.tournament_result_proposals p
                              where p.match_id = v_m.id
                                and p.team_id = case when v_cap_a then v_m.team_a_id when v_cap_b then v_m.team_b_id end),
      'checkins', coalesce((select jsonb_agg(case when c.team_id = v_m.team_a_id then 'A' else 'B' end)
                              from public.tournament_checkins c where c.match_id = v_m.id), '[]'::jsonb)),
    'match', jsonb_build_object(
      'id', v_m.id, 'status', v_m.status, 'scheduled_at', v_m.scheduled_at, 'venue_id', v_m.venue_id,
      'venue_name', v_m.location, 'match_type', v_m.match_type, 'tournament_id', v_m.tournament_id,
      'division_id', v_m.division_id,
      'goals_a', (select goals_scored from public.match_results where match_id = v_m.id and team_id = v_m.team_a_id),
      'goals_b', (select goals_scored from public.match_results where match_id = v_m.id and team_id = v_m.team_b_id),
      'penalties_a', v_m.penalties_a, 'penalties_b', v_m.penalties_b,
      'stage_kind', (select s.kind from public.tournament_rounds r join public.tournament_stages s on s.id = r.stage_id where r.id = v_m.round_id),
      'round_name', (select r.name from public.tournament_rounds r where r.id = v_m.round_id),
      'tournament_name', (select t.name from public.tournaments t where t.id = v_m.tournament_id),
      'tournament_shield', (select t.shield_url from public.tournaments t where t.id = v_m.tournament_id),
      'division_name', (select d.name from public.tournament_divisions d where d.id = v_m.division_id)),
    'teams', (select jsonb_agg(jsonb_build_object(
                'side', x.side, 'team_id', t.id, 'name', t.name, 'shield_url', t.shield_url,
                'players', coalesce((select jsonb_agg(jsonb_build_object(
                              'player_id', p.id, 'display_name', p.display_name,
                              'shirt_number', p.shirt_number, 'profile_id', p.profile_id)
                              order by p.shirt_number nulls last, p.display_name)
                            from public.tournament_entries e join public.tournament_players p on p.entry_id = e.id
                           where e.division_id = v_m.division_id and e.team_id = t.id), '[]'::jsonb)) order by x.side)
              from (values ('A', v_m.team_a_id), ('B', v_m.team_b_id)) x(side, tid)
              join public.teams t on t.id = x.tid),
    'events', coalesce((select jsonb_agg(jsonb_build_object('player_id', ev.player_id, 'team_id', ev.team_id,
                                                            'kind', ev.kind, 'quantity', ev.quantity))
                          from public.tournament_match_events ev where ev.match_id = v_m.id), '[]'::jsonb),
    'can_load', public.tournament_role(v_m.tournament_id) is not null
                and not exists (select 1 from public.team_members m
                                 where m.team_id in (v_m.team_a_id, v_m.team_b_id)
                                   and m.profile_id = public.current_profile_id()));
end;
$$;
