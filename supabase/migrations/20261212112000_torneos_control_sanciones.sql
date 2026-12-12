-- ============================================================================
-- Torneos · etapa 3 · tarea 3: sanciones automáticas y manuales.
-- Plan: docs/superpowers/plans/2026-12-11-torneos-etapa-3.md
--
-- Automáticas: cada `yellow_limit` amarillas acumuladas en la división = 1 fecha;
-- cada roja = `red_suspension` fechas. Se recalculan por jugador cada vez que
-- cambian sus eventos (cargar, corregir, anular), así nunca se duplican.
-- Una suspensión se cumple con los partidos con resultado de su equipo en la
-- división posteriores a la sanción. Manuales: fechas, quita de puntos y
-- expulsión (la expulsión la registra el retiro del equipo, tarea 5).
-- ============================================================================

create table public.tournament_sanctions (
  id              uuid primary key default gen_random_uuid(),
  division_id     uuid not null references public.tournament_divisions(id) on delete cascade,
  kind            text not null check (kind in ('SUSPENSION','PUNTOS','EXPULSION')),
  source          text not null default 'MANUAL' check (source in ('AUTO','MANUAL')),
  team_id         uuid not null references public.teams(id) on delete cascade,
  player_id       uuid references public.tournament_players(id) on delete cascade,
  matches         smallint check (matches between 1 and 50),
  points          smallint check (points between 1 and 99),
  reason          text,
  source_match_id uuid references public.matches(id) on delete cascade,
  starts_at       timestamptz not null default now(),
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  check (kind <> 'SUSPENSION' or (player_id is not null and matches is not null)),
  check (kind <> 'PUNTOS' or points is not null)
);
create index tournament_sanctions_division_idx on public.tournament_sanctions (division_id);
create index tournament_sanctions_player_idx on public.tournament_sanctions (player_id);
alter table public.tournament_sanctions enable row level security;
revoke all on public.tournament_sanctions from anon, authenticated;

-- Momento de un partido para ordenar y contar fechas cumplidas.
create or replace function public.tournament_match_moment(p_m public.matches)
returns timestamptz
language sql immutable
set search_path = ''
as $$ select coalesce(p_m.scheduled_at, p_m.finished_at, p_m.created_at); $$;

-- ── Automáticas ──────────────────────────────────────────────────────────────
create or replace function public.sync_player_auto_sanctions(p_division_id uuid, p_player_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_div   public.tournament_divisions%rowtype;
  v_team  uuid;
  r       record;
  v_acc   int := 0;
  v_new   int;
begin
  delete from public.tournament_sanctions
   where division_id = p_division_id and player_id = p_player_id and source = 'AUTO';
  select * into v_div from public.tournament_divisions where id = p_division_id;
  select e.team_id into v_team from public.tournament_players tp join public.tournament_entries e on e.id = tp.entry_id
   where tp.id = p_player_id;
  if v_div.id is null or v_team is null then return; end if;

  for r in
    select m.id, public.tournament_match_moment(m) at_,
           coalesce(sum(ev.quantity) filter (where ev.kind = 'AMARILLA'), 0)::int yellows,
           coalesce(sum(ev.quantity) filter (where ev.kind = 'ROJA'), 0)::int reds
      from public.tournament_match_events ev
      join public.matches m on m.id = ev.match_id
     where ev.player_id = p_player_id and m.division_id = p_division_id
       and m.status in ('FINALIZADO','WO_A','WO_B')
     group by m.id
     order by 2, m.id
  loop
    if v_div.yellow_limit is not null and r.yellows > 0 then
      v_new := (v_acc + r.yellows) / v_div.yellow_limit - v_acc / v_div.yellow_limit;
      v_acc := v_acc + r.yellows;
      if v_new > 0 then
        insert into public.tournament_sanctions
          (division_id, kind, source, team_id, player_id, matches, reason, source_match_id, starts_at)
        values (p_division_id, 'SUSPENSION', 'AUTO', v_team, p_player_id, v_new,
                'Amarillas acumuladas', r.id, r.at_);
      end if;
    end if;
    if r.reds > 0 and v_div.red_suspension > 0 then
      insert into public.tournament_sanctions
        (division_id, kind, source, team_id, player_id, matches, reason, source_match_id, starts_at)
      values (p_division_id, 'SUSPENSION', 'AUTO', v_team, p_player_id, least(50, r.reds * v_div.red_suspension),
              'Roja', r.id, r.at_);
    end if;
  end loop;
end;
$$;

create or replace function public.trg_tournament_events_sanctions()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select distinct m.division_id, x.player_id
      from changed_rows x join public.matches m on m.id = x.match_id
     where m.division_id is not null
  loop
    perform public.sync_player_auto_sanctions(r.division_id, r.player_id);
  end loop;
  return null;
end;
$$;

create trigger tournament_events_sanctions_ins
  after insert on public.tournament_match_events
  referencing new table as changed_rows
  for each statement execute function public.trg_tournament_events_sanctions();
create trigger tournament_events_sanctions_del
  after delete on public.tournament_match_events
  referencing old table as changed_rows
  for each statement execute function public.trg_tournament_events_sanctions();

-- El partido pasa a tener resultado después de insertar los eventos (resolve_match):
-- al cambiar de estado se recalculan los jugadores con eventos en él.
create or replace function public.trg_tournament_match_status_sanctions()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  r record;
begin
  if new.division_id is null or new.status is not distinct from old.status then return null; end if;
  for r in select distinct player_id from public.tournament_match_events where match_id = new.id loop
    perform public.sync_player_auto_sanctions(new.division_id, r.player_id);
  end loop;
  return null;
end;
$$;

create trigger tournament_match_status_sanctions
  after update of status on public.matches
  for each row when (new.division_id is not null)
  execute function public.trg_tournament_match_status_sanctions();

-- ── Cumplimiento ─────────────────────────────────────────────────────────────
-- Partidos con resultado del equipo en la división entre la sanción y `p_before`.
create or replace function public.sanction_served(p_s public.tournament_sanctions, p_before timestamptz default 'infinity')
returns int
language sql stable security definer
set search_path = ''
as $$
  select count(*)::int
    from public.matches m
   where m.division_id = p_s.division_id
     and p_s.team_id in (m.team_a_id, m.team_b_id)
     and m.status in ('FINALIZADO','WO_A','WO_B')
     and (p_s.source_match_id is null or m.id <> p_s.source_match_id)
     and public.tournament_match_moment(m) > p_s.starts_at
     and public.tournament_match_moment(m) < p_before;
$$;

create or replace function public.get_division_sanctions(p_division_id uuid)
returns table (
  id uuid, kind text, source text, team_id uuid, team_name text, player_id uuid, player_name text,
  matches int, served int, remaining int, points int, reason text, source_match_id uuid, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_view_tournament(public.division_tournament(p_division_id));
  return query
    select s.id, s.kind, s.source, s.team_id, t.name, s.player_id, tp.display_name,
           s.matches::int, case when s.kind = 'SUSPENSION' then least(s.matches, public.sanction_served(s)) end,
           case when s.kind = 'SUSPENSION' then greatest(0, s.matches - public.sanction_served(s)) end,
           s.points::int, s.reason, s.source_match_id, s.created_at
      from public.tournament_sanctions s
      join public.teams t on t.id = s.team_id
      left join public.tournament_players tp on tp.id = s.player_id
     where s.division_id = p_division_id
     order by s.starts_at desc, s.created_at desc;
end;
$$;

create or replace function public.get_match_suspended_players(p_match_id uuid)
returns table (player_id uuid, team_id uuid, remaining int)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
  v_at timestamptz;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_view_tournament(v_m.tournament_id);
  v_at := public.tournament_match_moment(v_m);
  return query
    select s.player_id, s.team_id, sum(s.matches - public.sanction_served(s, v_at))::int
      from public.tournament_sanctions s
     where s.division_id = v_m.division_id and s.kind = 'SUSPENSION'
       and s.team_id in (v_m.team_a_id, v_m.team_b_id)
       and s.starts_at < v_at
       and (s.source_match_id is null or s.source_match_id <> p_match_id)
       and public.sanction_served(s, v_at) < s.matches
     group by s.player_id, s.team_id;
end;
$$;

-- ── Manuales ─────────────────────────────────────────────────────────────────
create or replace function public.add_tournament_sanction(
  p_division_id uuid, p_kind text, p_team_id uuid default null, p_player_id uuid default null,
  p_matches int default null, p_points int default null, p_reason text default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_team uuid := p_team_id;
  v_id   uuid;
begin
  perform public.assert_tournament_staff(public.division_tournament(p_division_id), 'ADMINISTRADOR');
  if p_kind = 'SUSPENSION' then
    select e.team_id into v_team from public.tournament_players tp join public.tournament_entries e on e.id = tp.entry_id
     where tp.id = p_player_id and e.division_id = p_division_id;
    if v_team is null then raise exception 'PLAYER_NOT_FOUND'; end if;
    if p_matches is null or p_matches < 1 or p_matches > 50 then raise exception 'INVALID_MATCHES'; end if;
  elsif p_kind = 'PUNTOS' then
    if not exists (select 1 from public.tournament_entries where division_id = p_division_id and team_id = p_team_id) then
      raise exception 'TEAM_NOT_IN_DIVISION';
    end if;
    if p_points is null or p_points < 1 or p_points > 99 then raise exception 'INVALID_POINTS'; end if;
  else
    raise exception 'INVALID_KIND';
  end if;

  insert into public.tournament_sanctions (division_id, kind, source, team_id, player_id, matches, points, reason, created_by)
  values (p_division_id, p_kind, 'MANUAL', v_team,
          case when p_kind = 'SUSPENSION' then p_player_id end,
          case when p_kind = 'SUSPENSION' then p_matches end,
          case when p_kind = 'PUNTOS' then p_points end,
          nullif(btrim(coalesce(p_reason, '')), ''), public.current_profile_id())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.delete_tournament_sanction(p_sanction_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_s public.tournament_sanctions%rowtype;
begin
  select * into v_s from public.tournament_sanctions where id = p_sanction_id;
  if v_s.id is null then raise exception 'SANCTION_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(public.division_tournament(v_s.division_id), 'ADMINISTRADOR');
  if v_s.source = 'AUTO' then raise exception 'AUTO_SANCTION'; end if;
  delete from public.tournament_sanctions where id = p_sanction_id;
end;
$$;

-- ── La tabla descuenta la quita de puntos ────────────────────────────────────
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
      select b.*, b.won * %2$s + b.drawn * %3$s + b.lost * %4$s
             - coalesce((select sum(q.points) from public.tournament_sanctions q
                          where q.division_id = %1$L and q.team_id = b.team_id and q.kind = 'PUNTOS'), 0) as points,
             b.gf - b.gc as goal_diff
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

revoke all on function
  public.tournament_match_moment(public.matches),
  public.sync_player_auto_sanctions(uuid, uuid),
  public.trg_tournament_events_sanctions(),
  public.trg_tournament_match_status_sanctions(),
  public.sanction_served(public.tournament_sanctions, timestamptz)
from public, anon, authenticated;
revoke all on function
  public.get_division_sanctions(uuid),
  public.get_match_suspended_players(uuid),
  public.add_tournament_sanction(uuid, text, uuid, uuid, int, int, text),
  public.delete_tournament_sanction(uuid)
from public, anon;
grant execute on function
  public.get_division_sanctions(uuid),
  public.get_match_suspended_players(uuid),
  public.add_tournament_sanction(uuid, text, uuid, uuid, int, int, text),
  public.delete_tournament_sanction(uuid)
to authenticated;
