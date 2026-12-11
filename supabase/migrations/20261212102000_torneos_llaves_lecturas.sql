-- ============================================================
-- Torneos, etapa 2 — lecturas de la llave
-- ============================================================
-- get_division_bracket: la llave armada de una división, lista para dibujar.
-- get_division_fixture y get_tournament_match suman penales y el tipo de fase.
-- ============================================================

drop function public.get_division_fixture(uuid);

create or replace function public.get_division_fixture(p_division_id uuid)
returns table (
  round_id uuid, round_number smallint, round_name text, group_label text, stage_name text,
  match_id uuid, scheduled_at timestamptz, venue_name text, status public.match_status,
  team_a_id uuid, team_a_name text, team_a_shield text,
  team_b_id uuid, team_b_name text, team_b_shield text,
  goals_a int, goals_b int, match_type public.match_type,
  penalties_a int, penalties_b int, stage_kind text)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_view_tournament(public.division_tournament(p_division_id));
  return query
  select r.id, r.number, r.name, r.group_label, s.name,
         m.id, m.scheduled_at, m.location, m.status,
         ta.id, ta.name, ta.shield_url, tb.id, tb.name, tb.shield_url,
         ra.goals_scored, rb.goals_scored, m.match_type,
         m.penalties_a::int, m.penalties_b::int, s.kind::text
    from public.matches m
    join public.tournament_rounds r on r.id = m.round_id
    join public.tournament_stages s on s.id = r.stage_id
    join public.teams ta on ta.id = m.team_a_id
    join public.teams tb on tb.id = m.team_b_id
    left join public.match_results ra on ra.match_id = m.id and ra.team_id = m.team_a_id
    left join public.match_results rb on rb.match_id = m.id and rb.team_id = m.team_b_id
   where m.division_id = p_division_id and m.status <> 'CANCELADO'
   order by s.position, r.number, m.scheduled_at nulls last, r.group_label nulls first, m.id;
end;
$$;

create or replace function public.get_tournament_match(p_match_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_view_tournament(v_m.tournament_id);
  return jsonb_build_object(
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

-- Quién ganó un partido de la llave: 'A', 'B' o null si no terminó.
create or replace function public.bracket_match_winner(p_match_id uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select case
    when m.status = 'WO_A' then 'A'
    when m.status = 'WO_B' then 'B'
    when m.status <> 'FINALIZADO' then null
    when ra.goals_scored > rb.goals_scored then 'A'
    when ra.goals_scored < rb.goals_scored then 'B'
    when m.penalties_a > m.penalties_b then 'A'
    when m.penalties_a < m.penalties_b then 'B'
  end
    from public.matches m
    left join public.match_results ra on ra.match_id = m.id and ra.team_id = m.team_a_id
    left join public.match_results rb on rb.match_id = m.id and rb.team_id = m.team_b_id
   where m.id = p_match_id;
$$;

-- La llave de una división, o null si no tiene fase LLAVE armada.
create or replace function public.get_division_bracket(p_division_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_stage public.tournament_stages%rowtype;
begin
  perform public.assert_view_tournament(public.division_tournament(p_division_id));
  select * into v_stage from public.tournament_stages
   where division_id = p_division_id and kind = 'LLAVE' order by position limit 1;
  if v_stage.id is null
     or not exists (select 1 from public.tournament_bracket_slots where stage_id = v_stage.id) then
    return null;
  end if;

  return jsonb_build_object(
    'stage_id', v_stage.id,
    'third_place', coalesce((v_stage.config ->> 'third_place')::boolean, false),
    'split_after_round', case when v_stage.config ->> 'split' = 'ORO_PLATA'
                              then coalesce((v_stage.config ->> 'split_after_round')::int, 1) end,
    'brackets', (
      select jsonb_agg(jsonb_build_object(
               'bracket', b.bracket,
               'champion', (
                 select jsonb_build_object('team_id', t.id, 'name', t.name, 'shield_url', t.shield_url)
                   from public.tournament_bracket_slots f
                   join public.teams t on t.id = case public.bracket_match_winner(f.match_id)
                                                   when 'A' then f.team_a_id when 'B' then f.team_b_id end
                  where f.stage_id = v_stage.id and f.bracket = b.bracket and not f.is_third_place
                    and f.round_number = b.last_round),
               'rounds', (
                 select jsonb_agg(jsonb_build_object(
                          'number', rr.number, 'name', rr.name, 'is_third_place', rr.third,
                          'slots', (
                            select jsonb_agg(jsonb_build_object(
                                     'slot', s.slot, 'match_id', s.match_id, 'status', m.status,
                                     'scheduled_at', m.scheduled_at,
                                     'team_a', case when ta.id is not null then jsonb_build_object(
                                                 'id', ta.id, 'name', ta.name, 'shield_url', ta.shield_url, 'label', s.label_a) end,
                                     'team_b', case when tb.id is not null then jsonb_build_object(
                                                 'id', tb.id, 'name', tb.name, 'shield_url', tb.shield_url, 'label', s.label_b) end,
                                     'goals_a', ra.goals_scored, 'goals_b', rb.goals_scored,
                                     'penalties_a', m.penalties_a, 'penalties_b', m.penalties_b,
                                     'winner', public.bracket_match_winner(s.match_id))
                                     order by s.slot)
                              from public.tournament_bracket_slots s
                              left join public.matches m on m.id = s.match_id
                              left join public.teams ta on ta.id = s.team_a_id
                              left join public.teams tb on tb.id = s.team_b_id
                              left join public.match_results ra on ra.match_id = m.id and ra.team_id = m.team_a_id
                              left join public.match_results rb on rb.match_id = m.id and rb.team_id = m.team_b_id
                             where s.stage_id = v_stage.id and s.bracket = b.bracket
                               and s.is_third_place = rr.third
                               and s.round_number = case when rr.third then b.last_round else rr.number end))
                          order by rr.number)
                   from (select r.number::int as number, r.name,
                                r.name = 'Tercer puesto' as third
                           from public.tournament_rounds r
                          where r.stage_id = v_stage.id
                            and coalesce(r.group_label, 'PRINCIPAL') = b.bracket) rr))
             order by case b.bracket when 'ORO' then 1 when 'PRINCIPAL' then 1 else 2 end)
        from (select s.bracket, max(s.round_number) filter (where not s.is_third_place) as last_round
                from public.tournament_bracket_slots s where s.stage_id = v_stage.id
               group by s.bracket) b));
end;
$$;

revoke all on function public.bracket_match_winner(uuid) from public, anon, authenticated;

revoke all on function public.get_division_fixture(uuid), public.get_division_bracket(uuid) from public, anon;
grant execute on function public.get_division_fixture(uuid), public.get_division_bracket(uuid) to authenticated;
