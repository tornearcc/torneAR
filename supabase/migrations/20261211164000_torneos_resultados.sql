-- ============================================================================
-- Torneos · etapa 1 · tarea 5: resultados, puntaje y corrección.
-- Diseño: docs/superpowers/specs/2026-11-24-torneos-design.md (2.3, 3.3).
--
-- El staff carga el resultado oficial (carga central). Se escriben los dos
-- match_results espejados, así resolve_match lo pasa a FINALIZADO y el motor de
-- siempre (apply_match_outcome) aplica partidos, goles y puntaje. Lo que el
-- partido le movió a cada equipo queda en tournament_match_ledger: corregir o
-- anular resta exactamente eso y vuelve a aplicar. Las fechas viejas (más de
-- 24 h) se cargan sin avisos.
-- ============================================================================

create type public.tournament_event_kind as enum ('JUGO','GOL','AMARILLA','ROJA','MVP');

create table public.tournament_match_events (
  id         uuid primary key default gen_random_uuid(),
  match_id   uuid not null references public.matches(id) on delete cascade,
  player_id  uuid not null references public.tournament_players(id) on delete restrict,
  team_id    uuid not null references public.teams(id) on delete cascade,
  kind       public.tournament_event_kind not null,
  quantity   smallint not null default 1 check (quantity between 1 and 50),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index tournament_match_events_match_idx on public.tournament_match_events (match_id);
create index tournament_match_events_player_idx on public.tournament_match_events (player_id);

create table public.tournament_match_ledger (
  match_id      uuid not null references public.matches(id) on delete cascade,
  team_id       uuid not null references public.teams(id) on delete cascade,
  format        public.team_format not null,
  global_delta  int not null default 0,
  format_delta  int not null default 0,
  played        int not null default 0,
  wins          int not null default 0,
  draws         int not null default 0,
  losses        int not null default 0,
  goals_for     int not null default 0,
  goals_against int not null default 0,
  primary key (match_id, team_id)
);
comment on table public.tournament_match_ledger is
  'Lo que un partido de torneo le movió a cada equipo (puntaje global y del formato, partidos, resultados, goles). Corregir o anular resta esto.';

create table public.tournament_result_log (
  id         uuid primary key default gen_random_uuid(),
  match_id   uuid not null references public.matches(id) on delete cascade,
  action     text not null check (action in ('CARGA','CORRECCION','ANULACION')),
  payload    jsonb not null default '{}'::jsonb,
  actor      uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.tournament_match_events enable row level security;
alter table public.tournament_match_ledger enable row level security;
alter table public.tournament_result_log enable row level security;
revoke all on public.tournament_match_events, public.tournament_match_ledger, public.tournament_result_log
  from anon, authenticated;

-- ── Avisos de cambio de estado: se pueden silenciar (fechas viejas, correcciones) ─
CREATE OR REPLACE FUNCTION public.notify_match_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_type  notification_type;
  v_title text;
  v_body  text;
begin
  if coalesce(current_setting('tornear.silent_match_notifications', true), '') = 'on' then
    return new;
  end if;
  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'CONFIRMADO' then
    v_type := 'PARTIDO_CONFIRMADO';
    v_title := 'Partido confirmado';
    v_body := 'Tu próximo partido quedó confirmado. ¡A prepararse!';
  elsif new.status = 'FINALIZADO' then
    v_type := 'PARTIDO_FINALIZADO';
    v_title := 'Partido finalizado';
    v_body := 'Se cargó el resultado. Mirá las estadísticas del partido.';
  elsif new.status = 'EN_DISPUTA' then
    v_type := 'RESULTADO_EN_DISPUTA';
    v_title := 'Resultado en disputa';
    v_body := 'Los resultados cargados no coinciden. Revisá el partido.';
  else
    return new;  -- otros estados (EN_VIVO, WO_*, CANCELADO) no notifican acá
  end if;

  insert into notifications (profile_id, type, title, body, data, is_read)
  select tm.profile_id, v_type, v_title, v_body,
         jsonb_build_object('match_id', new.id), false
  from team_members tm
  where tm.team_id in (new.team_a_id, new.team_b_id);

  return new;
end;
$function$

;

-- ── Fotografía de los contadores de un equipo ────────────────────────────────
create or replace function public.tournament_team_counters(p_team_id uuid, p_format public.team_format)
returns int[]
language sql stable security definer
set search_path = ''
as $$
  select array[
    t.elo_rating, coalesce(tr.elo_score, 1000), t.matches_played,
    t.season_wins, t.season_draws, t.season_losses, t.season_goals_for, t.season_goals_against]
  from public.teams t
  left join public.team_rankings tr on tr.team_id = t.id and tr.format = p_format
  where t.id = p_team_id;
$$;

-- ── Deshacer lo que movió un partido (interna) ───────────────────────────────
create or replace function public.revert_tournament_match(p_match_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  l record;
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id for update;

  for l in select * from public.tournament_match_ledger where match_id = p_match_id loop
    update public.teams set
      elo_rating           = elo_rating - l.global_delta,
      matches_played       = matches_played - l.played,
      season_wins          = season_wins - l.wins,
      season_draws         = season_draws - l.draws,
      season_losses        = season_losses - l.losses,
      season_goals_for     = season_goals_for - l.goals_for,
      season_goals_against = season_goals_against - l.goals_against
    where id = l.team_id;
    update public.team_rankings set
      elo_score      = elo_score - l.format_delta,
      matches_played = matches_played - l.played,
      wins           = wins - l.wins,
      draws          = draws - l.draws,
      losses         = losses - l.losses,
      updated_at     = now()
    where team_id = l.team_id and format = l.format;
  end loop;

  delete from public.tournament_match_ledger where match_id = p_match_id;
  delete from public.elo_history where match_id = p_match_id;
  delete from public.match_results where match_id = p_match_id;
  delete from public.match_participants where match_id = p_match_id;
  delete from public.tournament_match_events where match_id = p_match_id;

  update public.matches
     set status = 'CONFIRMADO', finished_at = null, scheduled_at = coalesce(scheduled_at, now())
   where id = p_match_id;

  perform public.recalculate_team_fps(v_m.team_a_id);
  perform public.recalculate_team_fps(v_m.team_b_id);
end;
$$;

-- ── Aplicar un resultado (interna, sin chequeos de permiso) ──────────────────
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
    update public.matches set status = 'CONFIRMADO', scheduled_at = coalesce(scheduled_at, now()) where id = p_match_id;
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

create or replace function public.assert_can_load_result(p_match public.matches)
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if p_match.id is null or p_match.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(p_match.tournament_id, 'ARBITRO');
  if exists (select 1 from public.team_members m
              where m.team_id in (p_match.team_a_id, p_match.team_b_id)
                and m.profile_id = public.current_profile_id()) then
    raise exception 'OWN_TEAM_MATCH';
  end if;
end;
$$;

-- ── RPCs ─────────────────────────────────────────────────────────────────────
create or replace function public.submit_tournament_result(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb default '[]'::jsonb, p_wo text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
  v_silent boolean;
begin
  select * into v_m from public.matches where id = p_match_id;
  perform public.assert_can_load_result(v_m);
  if v_m.status in ('FINALIZADO','WO_A','WO_B','EN_DISPUTA') then raise exception 'ALREADY_FINISHED'; end if;
  if v_m.status = 'CANCELADO' then raise exception 'MATCH_CANCELLED'; end if;

  v_silent := coalesce(v_m.scheduled_at, now()) < now() - interval '24 hours';
  if v_silent then perform set_config('tornear.silent_match_notifications', 'on', true); end if;

  perform public.apply_tournament_result(p_match_id, p_goals_a, p_goals_b, p_events, p_wo);

  insert into public.tournament_result_log (match_id, action, payload, actor)
  values (p_match_id, 'CARGA', jsonb_build_object('goals_a', p_goals_a, 'goals_b', p_goals_b, 'wo', p_wo, 'events', p_events),
          public.current_profile_id());
  perform set_config('tornear.silent_match_notifications', 'off', true);
end;
$$;

create or replace function public.correct_tournament_result(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb default '[]'::jsonb, p_wo text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id;
  perform public.assert_can_load_result(v_m);
  if v_m.status not in ('FINALIZADO','WO_A','WO_B') then raise exception 'NOT_FINISHED'; end if;

  perform set_config('tornear.silent_match_notifications', 'on', true);
  perform public.revert_tournament_match(p_match_id);
  perform public.apply_tournament_result(p_match_id, p_goals_a, p_goals_b, p_events, p_wo);
  perform set_config('tornear.silent_match_notifications', 'off', true);

  insert into public.tournament_result_log (match_id, action, payload, actor)
  values (p_match_id, 'CORRECCION', jsonb_build_object('goals_a', p_goals_a, 'goals_b', p_goals_b, 'wo', p_wo, 'events', p_events),
          public.current_profile_id());
end;
$$;

create or replace function public.annul_tournament_match(p_match_id uuid, p_reason text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_m.tournament_id, 'ADMINISTRADOR');

  perform set_config('tornear.silent_match_notifications', 'on', true);
  perform public.revert_tournament_match(p_match_id);
  update public.matches set status = 'CANCELADO' where id = p_match_id;
  perform set_config('tornear.silent_match_notifications', 'off', true);

  insert into public.tournament_result_log (match_id, action, payload, actor)
  values (p_match_id, 'ANULACION', jsonb_build_object('reason', p_reason), public.current_profile_id());
end;
$$;

-- Un jugador con goles o tarjetas no se borra (se perderían sus estadísticas).
create or replace function public.remove_tournament_player(p_player_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_entry uuid;
begin
  select entry_id into v_entry from public.tournament_players where id = p_player_id;
  if v_entry is null then raise exception 'PLAYER_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(public.entry_tournament(v_entry), 'ADMINISTRADOR');
  if exists (select 1 from public.tournament_match_events e where e.player_id = p_player_id) then
    raise exception 'PLAYER_HAS_EVENTS';
  end if;
  delete from public.tournament_players where id = p_player_id;
end;
$$;

revoke all on function
  public.tournament_team_counters(uuid, public.team_format),
  public.revert_tournament_match(uuid),
  public.apply_tournament_result(uuid, int, int, jsonb, text),
  public.assert_can_load_result(public.matches),
  public.submit_tournament_result(uuid, int, int, jsonb, text),
  public.correct_tournament_result(uuid, int, int, jsonb, text),
  public.annul_tournament_match(uuid, text)
from public, anon;
revoke all on function
  public.tournament_team_counters(uuid, public.team_format),
  public.revert_tournament_match(uuid),
  public.apply_tournament_result(uuid, int, int, jsonb, text),
  public.assert_can_load_result(public.matches)
from authenticated;
grant execute on function
  public.submit_tournament_result(uuid, int, int, jsonb, text),
  public.correct_tournament_result(uuid, int, int, jsonb, text),
  public.annul_tournament_match(uuid, text)
to authenticated;
