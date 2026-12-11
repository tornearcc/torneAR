-- ============================================================================
-- Torneos · etapa 1 · tarea 6: lecturas (perfil, fixture, tabla, goleadores,
-- listados). Diseño: docs/superpowers/specs/2026-11-24-torneos-design.md (1.3,
-- 1.5, 1.6, 3.5). Todas pasan por can_view_tournament().
-- ============================================================================

-- Staff siempre; el resto, si ve torneos, el torneo no es borrador y (si es de
-- prueba) tiene la función habilitada.
create or replace function public.can_view_tournament(p_tournament_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.tournament_role(p_tournament_id) is not null
      or exists (
        select 1 from public.tournaments t
         where t.id = p_tournament_id
           and public.can_see_tournaments()
           and t.status <> 'BORRADOR'
           and (not t.is_demo or public.has_feature('torneos')));
$$;

create or replace function public.assert_view_tournament(p_tournament_id uuid)
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if p_tournament_id is null or not public.can_view_tournament(p_tournament_id) then
    raise exception 'NOT_ALLOWED';
  end if;
end;
$$;

-- ── Perfil ───────────────────────────────────────────────────────────────────
create or replace function public.get_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_me uuid := public.current_profile_id();
begin
  perform public.assert_view_tournament(p_tournament_id);
  return (
    select jsonb_build_object(
      'tournament', jsonb_build_object(
        'id', t.id, 'name', t.name, 'shield_url', t.shield_url, 'description', t.description,
        'rules_text', t.rules_text, 'zone', t.zone, 'contact', t.contact, 'instagram', t.instagram,
        'prizes', t.prizes, 'sponsors', t.sponsors, 'status', t.status, 'is_demo', t.is_demo,
        'join_code', case when public.tournament_role(t.id) is not null then t.join_code end,
        'owner_name', (select coalesce(nullif(btrim(p.full_name), ''), p.username) from public.profiles p where p.id = t.owner_id),
        'venues', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'address', v.address))
                              from public.venues v where v.id = any (t.venue_ids)), '[]'::jsonb)),
      'divisions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', d.id, 'name', d.name, 'category', d.category, 'format', d.format,
          'points_win', d.points_win, 'points_draw', d.points_draw, 'points_loss', d.points_loss,
          'tiebreakers', to_jsonb(d.tiebreakers), 'counts_for_ranking', d.counts_for_ranking,
          'min_roster', d.min_roster,
          'team_count', (select count(*) from public.tournament_entries e where e.division_id = d.id and e.status = 'ACEPTADO'),
          'stages', coalesce((select jsonb_agg(jsonb_build_object(
                       'id', s.id, 'position', s.position, 'kind', s.kind, 'name', s.name, 'legs', s.legs,
                       'group_count', s.group_count, 'qualify_per_group', s.qualify_per_group) order by s.position)
                     from public.tournament_stages s where s.division_id = d.id), '[]'::jsonb))
          order by d.position)
        from public.tournament_divisions d where d.tournament_id = t.id), '[]'::jsonb),
      'my_role', public.tournament_role(t.id),
      'my_team_ids', coalesce((
        select jsonb_agg(distinct e.team_id)
          from public.tournament_entries e
          join public.tournament_divisions d on d.id = e.division_id
          join public.team_members m on m.team_id = e.team_id
         where d.tournament_id = t.id and m.profile_id = v_me and e.status = 'ACEPTADO'), '[]'::jsonb))
    from public.tournaments t where t.id = p_tournament_id);
end;
$$;

-- ── Fixture ──────────────────────────────────────────────────────────────────
create or replace function public.get_division_fixture(p_division_id uuid)
returns table (
  round_id uuid, round_number smallint, round_name text, group_label text, stage_name text,
  match_id uuid, scheduled_at timestamptz, venue_name text, status public.match_status,
  team_a_id uuid, team_a_name text, team_a_shield text,
  team_b_id uuid, team_b_name text, team_b_shield text,
  goals_a int, goals_b int, match_type public.match_type)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_view_tournament(public.division_tournament(p_division_id));
  return query
  select r.id, r.number, r.name, r.group_label, s.name,
         m.id, m.scheduled_at, m.location, m.status,
         ta.id, ta.name, ta.shield_url, tb.id, tb.name, tb.shield_url,
         ra.goals_scored, rb.goals_scored, m.match_type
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

-- ── Tabla de posiciones (fases de liga) ──────────────────────────────────────
create or replace function public.get_division_standings(p_division_id uuid)
returns table (
  group_label text, "position" int, team_id uuid, team_name text, shield_url text,
  played int, won int, drawn int, lost int, goals_for int, goals_against int,
  goal_diff int, points int, fair_play int)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_div public.tournament_divisions%rowtype;
  v_order text := '';
  v_key text;
begin
  select * into v_div from public.tournament_divisions where id = p_division_id;
  perform public.assert_view_tournament(v_div.tournament_id);

  foreach v_key in array v_div.tiebreakers loop
    v_order := v_order || case v_key
      when 'DG' then ', b.goal_diff desc'
      when 'GF' then ', b.gf desc'
      when 'ENTRE_ELLOS' then ', b.h2h desc'
      when 'FAIR_PLAY' then ', b.fair_play asc'
      when 'SORTEO' then ', md5(b.team_id::text || ' || quote_literal(p_division_id::text) || ')'
      else '' end;
  end loop;

  return query execute format($q$
    with games as (
      select m.id, m.team_a_id, m.team_b_id, ra.goals_scored ga, rb.goals_scored gb,
             coalesce(e.group_label, '') grp
        from public.matches m
        join public.tournament_rounds r on r.id = m.round_id
        join public.tournament_stages s on s.id = r.stage_id and s.kind = 'LIGA'
        join public.match_results ra on ra.match_id = m.id and ra.team_id = m.team_a_id
        join public.match_results rb on rb.match_id = m.id and rb.team_id = m.team_b_id
        left join public.tournament_entries e on e.division_id = m.division_id and e.team_id = m.team_a_id
       where m.division_id = %1$L and m.status in ('FINALIZADO','WO_A','WO_B')),
    per_team as (
      select g.id, g.team_a_id tid, g.team_b_id rival, g.ga gf, g.gb gc from games g
      union all
      select g.id, g.team_b_id, g.team_a_id, g.gb, g.ga from games g),
    base as (
      select e.team_id, coalesce(e.group_label, '') grp, t.name, t.shield_url,
             count(pt.id)::int played,
             count(*) filter (where pt.gf > pt.gc)::int won,
             count(*) filter (where pt.gf = pt.gc)::int drawn,
             count(*) filter (where pt.gf < pt.gc)::int lost,
             coalesce(sum(pt.gf), 0)::int gf, coalesce(sum(pt.gc), 0)::int gc
        from public.tournament_entries e
        join public.teams t on t.id = e.team_id
        left join per_team pt on pt.tid = e.team_id
       where e.division_id = %1$L and e.status = 'ACEPTADO'
       group by e.team_id, e.group_label, t.name, t.shield_url),
    pts as (
      select b.*, b.won * %2$s + b.drawn * %3$s + b.lost * %4$s as points, b.gf - b.gc as goal_diff
        from base b),
    h2h as (
      select p.team_id, coalesce(sum(case when pt.gf > pt.gc then %2$s when pt.gf = pt.gc then %3$s else %4$s end), 0)::int h2h
        from pts p
        left join per_team pt on pt.tid = p.team_id
        left join pts r on r.team_id = pt.rival
       where r.team_id is null or (r.points = p.points and r.grp = p.grp)
       group by p.team_id),
    fp as (
      select ev.team_id, sum(case ev.kind when 'AMARILLA' then ev.quantity when 'ROJA' then 3 * ev.quantity else 0 end)::int fair_play
        from public.tournament_match_events ev
        join public.matches m on m.id = ev.match_id
       where m.division_id = %1$L
       group by ev.team_id),
    b as (
      select p.*, coalesce(h.h2h, 0) h2h, coalesce(f.fair_play, 0) fair_play
        from pts p left join h2h h on h.team_id = p.team_id left join fp f on f.team_id = p.team_id)
    select nullif(b.grp, ''),
           (row_number() over (partition by b.grp order by b.points desc %5$s))::int,
           b.team_id, b.name, b.shield_url, b.played, b.won, b.drawn, b.lost, b.gf, b.gc,
           b.goal_diff::int, b.points::int, b.fair_play
      from b
     order by b.grp, 2
  $q$, p_division_id, v_div.points_win, v_div.points_draw, v_div.points_loss, v_order);
end;
$$;

-- ── Goleadores ───────────────────────────────────────────────────────────────
create or replace function public.get_division_scorers(p_division_id uuid, p_limit int default 20)
returns table ("position" int, player_id uuid, display_name text, team_id uuid, team_name text, goals int, profile_id uuid)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_view_tournament(public.division_tournament(p_division_id));
  return query
  select (rank() over (order by sum(ev.quantity) desc))::int, tp.id, tp.display_name, ev.team_id, t.name,
         sum(ev.quantity)::int, tp.profile_id
    from public.tournament_match_events ev
    join public.matches m on m.id = ev.match_id
    join public.tournament_players tp on tp.id = ev.player_id
    join public.teams t on t.id = ev.team_id
   where m.division_id = p_division_id and ev.kind = 'GOL'
   group by tp.id, tp.display_name, ev.team_id, t.name, tp.profile_id
   order by 6 desc, 3
   limit greatest(p_limit, 1);
end;
$$;

-- ── Equipos de una división ──────────────────────────────────────────────────
create or replace function public.get_division_entries(p_division_id uuid)
returns table (entry_id uuid, team_id uuid, team_name text, shield_url text,
               status public.tournament_entry_status, group_label text,
               player_count int, players_with_account int, tournament_only boolean)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_tournament uuid := public.division_tournament(p_division_id);
  v_staff boolean;
begin
  perform public.assert_view_tournament(v_tournament);
  v_staff := public.tournament_role(v_tournament) is not null;
  return query
  select e.id, t.id, t.name, t.shield_url, e.status, e.group_label,
         (select count(*)::int from public.tournament_players p where p.entry_id = e.id),
         (select count(*)::int from public.tournament_players p where p.entry_id = e.id and p.profile_id is not null),
         t.tournament_only
    from public.tournament_entries e join public.teams t on t.id = e.team_id
   where e.division_id = p_division_id
     and (v_staff or e.status = 'ACEPTADO')
   order by e.status, e.group_label nulls first, t.name;
end;
$$;

create or replace function public.get_entry_players(p_entry_id uuid)
returns table (player_id uuid, display_name text, shirt_number smallint, profile_id uuid, goals int)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_view_tournament(public.entry_tournament(p_entry_id));
  return query
  select p.id, p.display_name, p.shirt_number, p.profile_id,
         coalesce((select sum(ev.quantity)::int from public.tournament_match_events ev
                    where ev.player_id = p.id and ev.kind = 'GOL'), 0)
    from public.tournament_players p
   where p.entry_id = p_entry_id
   order by p.shirt_number nulls last, p.display_name;
end;
$$;

-- ── Un partido con sus planteles (para cargar el resultado) ──────────────────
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
      'goals_b', (select goals_scored from public.match_results where match_id = v_m.id and team_id = v_m.team_b_id)),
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

-- ── Listados ─────────────────────────────────────────────────────────────────
create or replace function public.list_tournaments(p_zone text default null)
returns table (id uuid, name text, shield_url text, zone text, status public.tournament_status,
               team_count int, division_names text[])
language sql stable security definer
set search_path = ''
as $$
  select t.id, t.name, t.shield_url, t.zone, t.status,
         (select count(*)::int from public.tournament_entries e join public.tournament_divisions d on d.id = e.division_id
           where d.tournament_id = t.id and e.status = 'ACEPTADO'),
         coalesce((select array_agg(d.name order by d.position) from public.tournament_divisions d where d.tournament_id = t.id), '{}')
    from public.tournaments t
   where public.can_see_tournaments()
     and t.status in ('INSCRIPCION','EN_CURSO','FINALIZADO')
     and (not t.is_demo or public.has_feature('torneos'))
   order by (t.zone = coalesce(p_zone, (select p.zone from public.profiles p where p.id = public.current_profile_id()))) desc nulls last,
            (t.status = 'FINALIZADO'), t.created_at desc;
$$;

create or replace function public.get_my_tournaments()
returns table (id uuid, name text, shield_url text, status public.tournament_status, my_role public.tournament_staff_role)
language sql stable security definer
set search_path = ''
as $$
  select t.id, t.name, t.shield_url, t.status, s.role
    from public.tournament_staff s join public.tournaments t on t.id = s.tournament_id
   where s.profile_id = public.current_profile_id()
   order by (t.status in ('FINALIZADO','CANCELADO')), t.created_at desc;
$$;

create or replace function public.get_team_tournaments(p_team_id uuid)
returns table (tournament_id uuid, tournament_name text, shield_url text, division_id uuid, division_name text,
               "position" int, next_match_at timestamptz, next_rival_name text)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select t.id tid, t.name tname, t.shield_url tshield, d.id did, d.name dname
      from public.tournament_entries e
      join public.tournament_divisions d on d.id = e.division_id
      join public.tournaments t on t.id = d.tournament_id
     where e.team_id = p_team_id and e.status = 'ACEPTADO'
       and t.status in ('INSCRIPCION','EN_CURSO','FINALIZADO')
       and public.can_view_tournament(t.id)
     order by t.created_at desc
  loop
    tournament_id := r.tid; tournament_name := r.tname; shield_url := r.tshield;
    division_id := r.did; division_name := r.dname;
    select s."position" into "position" from public.get_division_standings(r.did) s where s.team_id = p_team_id;
    select m.scheduled_at, case when m.team_a_id = p_team_id then tb.name else ta.name end
      into next_match_at, next_rival_name
      from public.matches m
      join public.teams ta on ta.id = m.team_a_id
      join public.teams tb on tb.id = m.team_b_id
     where m.division_id = r.did and p_team_id in (m.team_a_id, m.team_b_id)
       and m.status in ('PENDIENTE','CONFIRMADO') and coalesce(m.scheduled_at, now()) >= now() - interval '3 hours'
     order by m.scheduled_at nulls last limit 1;
    return next;
  end loop;
end;
$$;

revoke all on function
  public.can_view_tournament(uuid), public.assert_view_tournament(uuid),
  public.get_tournament(uuid), public.get_division_fixture(uuid), public.get_division_standings(uuid),
  public.get_division_scorers(uuid, int), public.get_division_entries(uuid), public.get_entry_players(uuid),
  public.get_tournament_match(uuid), public.list_tournaments(text), public.get_my_tournaments(),
  public.get_team_tournaments(uuid)
from public, anon;
grant execute on function
  public.get_tournament(uuid), public.get_division_fixture(uuid), public.get_division_standings(uuid),
  public.get_division_scorers(uuid, int), public.get_division_entries(uuid), public.get_entry_players(uuid),
  public.get_tournament_match(uuid), public.list_tournaments(text), public.get_my_tournaments(),
  public.get_team_tournaments(uuid)
to authenticated;
