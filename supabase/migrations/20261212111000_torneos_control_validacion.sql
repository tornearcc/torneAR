-- ============================================================================
-- Torneos · etapa 3 · tarea 2: los capitanes cargan y el staff valida.
-- Plan: docs/superpowers/plans/2026-12-11-torneos-etapa-3.md
--
-- En una división en modo CAPITANES cada capitán carga el marcador y los
-- eventos de SU equipo. Las cargas viven en tournament_result_proposals y no
-- mueven nada. Si las dos coinciden (marcador, WO y penales) el resultado queda
-- oficial solo; si no, el staff acepta una o las rechaza. Al oficializarse pasa
-- por el mismo camino que la carga del staff (load_tournament_result).
-- ============================================================================

alter table public.tournament_result_log drop constraint tournament_result_log_action_check;
alter table public.tournament_result_log add constraint tournament_result_log_action_check
  check (action in ('CARGA','CORRECCION','ANULACION','VALIDACION'));

create table public.tournament_result_proposals (
  match_id     uuid not null references public.matches(id) on delete cascade,
  team_id      uuid not null references public.teams(id) on delete cascade,
  submitted_by uuid references public.profiles(id) on delete set null,
  goals_a      smallint not null check (goals_a >= 0),
  goals_b      smallint not null check (goals_b >= 0),
  wo           text check (wo in ('A','B')),
  penalties_a  smallint,
  penalties_b  smallint,
  events       jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  primary key (match_id, team_id)
);
comment on table public.tournament_result_proposals is
  'Resultado que cargó el capitán de cada equipo (modo CAPITANES). No cuenta hasta que se valida.';
alter table public.tournament_result_proposals enable row level security;
revoke all on public.tournament_result_proposals from anon, authenticated;

-- ── Carga oficial (interna, sin permisos) ────────────────────────────────────
create or replace function public.load_tournament_result(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb, p_wo text,
  p_penalties_a int, p_penalties_b int, p_action text, p_payload jsonb, p_actor uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
  v_silent boolean;
  v_bracket boolean;
  -- Quien llama puede tener los avisos ya silenciados (una baja con varios WO):
  -- al terminar se deja como estaba.
  v_prev text := coalesce(current_setting('tornear.silent_match_notifications', true), 'off');
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.status in ('FINALIZADO','WO_A','WO_B','EN_DISPUTA') then raise exception 'ALREADY_FINISHED'; end if;
  if v_m.status = 'CANCELADO' then raise exception 'MATCH_CANCELLED'; end if;
  v_bracket := public.check_bracket_penalties(p_match_id, p_goals_a, p_goals_b, p_wo, p_penalties_a, p_penalties_b);

  v_silent := coalesce(v_m.scheduled_at, now()) < now() - interval '24 hours';
  if v_silent then perform set_config('tornear.silent_match_notifications', 'on', true); end if;

  perform public.apply_tournament_result(p_match_id, p_goals_a, p_goals_b, p_events, p_wo);
  if v_bracket then
    perform public.close_bracket_match(p_match_id, p_goals_a, p_goals_b, p_wo, p_penalties_a, p_penalties_b);
  end if;
  delete from public.tournament_result_proposals where match_id = p_match_id;

  insert into public.tournament_result_log (match_id, action, payload, actor)
  values (p_match_id, p_action,
          coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('goals_a', p_goals_a, 'goals_b', p_goals_b, 'wo', p_wo,
            'events', p_events, 'penalties_a', p_penalties_a, 'penalties_b', p_penalties_b),
          p_actor);
  perform set_config('tornear.silent_match_notifications', case when v_prev = 'on' then 'on' else 'off' end, true);
end;
$$;

create or replace function public.submit_tournament_result(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb default '[]'::jsonb, p_wo text default null,
  p_penalties_a int default null, p_penalties_b int default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id;
  perform public.assert_can_load_result(v_m);
  perform public.load_tournament_result(p_match_id, p_goals_a, p_goals_b, p_events, p_wo,
    p_penalties_a, p_penalties_b, 'CARGA', '{}'::jsonb, public.current_profile_id());
end;
$$;

-- Payload de las cargas para el registro (quién cargó qué).
create or replace function public.proposals_payload(p_match_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'team_id', p.team_id, 'submitted_by', p.submitted_by, 'goals_a', p.goals_a, 'goals_b', p.goals_b,
           'wo', p.wo, 'penalties_a', p.penalties_a, 'penalties_b', p.penalties_b, 'events', p.events,
           'created_at', p.created_at) order by p.created_at), '[]'::jsonb)
    from public.tournament_result_proposals p where p.match_id = p_match_id;
$$;

-- ── El capitán carga ─────────────────────────────────────────────────────────
create or replace function public.propose_tournament_result(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb default '[]'::jsonb, p_wo text default null,
  p_penalties_a int default null, p_penalties_b int default null)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m      public.matches%rowtype;
  v_mode   text;
  v_cap_a  boolean;
  v_cap_b  boolean;
  v_team   uuid;
  v_mine   int;
  v_given  int;
  v_goals  int;
  v_other  public.tournament_result_proposals%rowtype;
  v_events jsonb := coalesce(p_events, '[]'::jsonb);
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  select result_mode into v_mode from public.tournament_divisions where id = v_m.division_id;
  if v_mode is distinct from 'CAPITANES' then raise exception 'CAPTAINS_DISABLED'; end if;
  if v_m.status in ('FINALIZADO','WO_A','WO_B','EN_DISPUTA') then raise exception 'ALREADY_FINISHED'; end if;
  if v_m.status = 'CANCELADO' then raise exception 'MATCH_CANCELLED'; end if;
  if v_m.scheduled_at > now() then raise exception 'MATCH_NOT_STARTED'; end if;

  v_cap_a := public.is_team_captain(v_m.team_a_id);
  v_cap_b := public.is_team_captain(v_m.team_b_id);
  if v_cap_a and v_cap_b then raise exception 'BOTH_TEAMS'; end if;
  if not (v_cap_a or v_cap_b) then raise exception 'NOT_CAPTAIN'; end if;
  v_team := case when v_cap_a then v_m.team_a_id else v_m.team_b_id end;

  if p_goals_a is null or p_goals_b is null or p_goals_a < 0 or p_goals_b < 0 then raise exception 'INVALID_SCORE'; end if;
  if p_wo is not null and p_wo not in ('A','B') then raise exception 'INVALID_WO'; end if;
  perform public.check_bracket_penalties(p_match_id, p_goals_a, p_goals_b, p_wo, p_penalties_a, p_penalties_b);

  -- Sólo jugadores del plantel de mi equipo en esta división.
  select count(*) into v_given from jsonb_array_elements(v_events) x where coalesce((x->>'quantity')::int, 1) > 0;
  select count(*), coalesce(sum(case when x->>'kind' = 'GOL' then coalesce((x->>'quantity')::int, 1) else 0 end), 0)
    into v_mine, v_goals
    from jsonb_array_elements(v_events) x
    join public.tournament_players tp on tp.id = (x->>'player_id')::uuid
    join public.tournament_entries e on e.id = tp.entry_id
   where e.division_id = v_m.division_id and e.team_id = v_team
     and coalesce((x->>'quantity')::int, 1) > 0;
  if v_mine <> v_given then raise exception 'PLAYER_NOT_IN_TEAM'; end if;
  if p_wo is null and v_goals > (case when v_team = v_m.team_a_id then p_goals_a else p_goals_b end) then
    raise exception 'GOALS_MISMATCH';
  end if;

  insert into public.tournament_result_proposals
    (match_id, team_id, submitted_by, goals_a, goals_b, wo, penalties_a, penalties_b, events)
  values (p_match_id, v_team, public.current_profile_id(), p_goals_a, p_goals_b, p_wo,
          case when p_goals_a = p_goals_b and p_wo is null then p_penalties_a end,
          case when p_goals_a = p_goals_b and p_wo is null then p_penalties_b end, v_events)
  on conflict (match_id, team_id) do update set
    submitted_by = excluded.submitted_by, goals_a = excluded.goals_a, goals_b = excluded.goals_b, wo = excluded.wo,
    penalties_a = excluded.penalties_a, penalties_b = excluded.penalties_b, events = excluded.events, created_at = now();

  select * into v_other from public.tournament_result_proposals where match_id = p_match_id and team_id <> v_team;
  if v_other.match_id is null then return 'PENDIENTE'; end if;
  if (v_other.goals_a, v_other.goals_b, v_other.wo) is distinct from (p_goals_a::smallint, p_goals_b::smallint, p_wo)
     or (p_wo is null and p_goals_a = p_goals_b
         and (v_other.penalties_a, v_other.penalties_b) is distinct from (p_penalties_a::smallint, p_penalties_b::smallint)) then
    return 'DIFERENTE';
  end if;

  perform public.load_tournament_result(p_match_id, p_goals_a, p_goals_b, v_events || v_other.events, p_wo,
    p_penalties_a, p_penalties_b, 'VALIDACION',
    jsonb_build_object('proposals', public.proposals_payload(p_match_id), 'auto', true), null);
  return 'OFICIAL';
end;
$$;

-- ── El staff valida ──────────────────────────────────────────────────────────
create or replace function public.accept_tournament_proposal(p_match_id uuid, p_team_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m      public.matches%rowtype;
  v_p      public.tournament_result_proposals%rowtype;
  v_o      public.tournament_result_proposals%rowtype;
  v_events jsonb;
  v_other_goals int;
begin
  select * into v_m from public.matches where id = p_match_id;
  perform public.assert_can_load_result(v_m);
  select * into v_p from public.tournament_result_proposals where match_id = p_match_id and team_id = p_team_id;
  if v_p.match_id is null then raise exception 'PROPOSAL_NOT_FOUND'; end if;
  select * into v_o from public.tournament_result_proposals where match_id = p_match_id and team_id <> p_team_id;

  -- Cada equipo aporta sus propios eventos. Si los goles del otro no entran en
  -- el marcador aceptado, de él se toman todos menos los goles.
  v_events := v_p.events;
  if v_o.match_id is not null then
    select coalesce(sum(coalesce((x->>'quantity')::int, 1)), 0) into v_other_goals
      from jsonb_array_elements(v_o.events) x where x->>'kind' = 'GOL';
    v_events := v_events || case
      when v_p.wo is not null or v_other_goals <= case when v_o.team_id = v_m.team_a_id then v_p.goals_a else v_p.goals_b end
        then v_o.events
      else coalesce((select jsonb_agg(x) from jsonb_array_elements(v_o.events) x where x->>'kind' <> 'GOL'), '[]'::jsonb) end;
  end if;

  perform public.load_tournament_result(p_match_id, v_p.goals_a, v_p.goals_b, v_events, v_p.wo,
    v_p.penalties_a, v_p.penalties_b, 'VALIDACION',
    jsonb_build_object('proposals', public.proposals_payload(p_match_id), 'accepted_team', p_team_id),
    public.current_profile_id());
end;
$$;

create or replace function public.reject_tournament_proposals(p_match_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id;
  perform public.assert_can_load_result(v_m);
  delete from public.tournament_result_proposals where match_id = p_match_id;
end;
$$;

-- ── Lecturas ─────────────────────────────────────────────────────────────────
create or replace function public.get_match_proposals(p_match_id uuid)
returns table (
  team_id uuid, team_name text, submitted_by_name text, goals_a int, goals_b int, wo text,
  penalties_a int, penalties_b int, events jsonb, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  if public.tournament_role(v_m.tournament_id) is null
     and not public.is_team_captain(v_m.team_a_id) and not public.is_team_captain(v_m.team_b_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  return query
    select p.team_id, t.name, coalesce(nullif(btrim(pr.full_name), ''), pr.username),
           p.goals_a::int, p.goals_b::int, p.wo, p.penalties_a::int, p.penalties_b::int,
           coalesce((select jsonb_agg(jsonb_build_object(
                       'player_id', tp.id, 'player_name', tp.display_name, 'kind', x->>'kind',
                       'quantity', coalesce((x->>'quantity')::int, 1)))
                       from jsonb_array_elements(p.events) x
                       join public.tournament_players tp on tp.id = (x->>'player_id')::uuid), '[]'::jsonb),
           p.created_at
      from public.tournament_result_proposals p
      join public.teams t on t.id = p.team_id
      left join public.profiles pr on pr.id = p.submitted_by
     where p.match_id = p_match_id
     order by p.created_at;
end;
$$;

create or replace function public.get_division_pending_validations(p_division_id uuid)
returns table (match_id uuid, proposals int, differs boolean, last_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_tournament_staff(public.division_tournament(p_division_id), 'ARBITRO');
  return query
    select p.match_id, count(*)::int,
           count(distinct (p.goals_a, p.goals_b, p.wo, p.penalties_a, p.penalties_b)) > 1,
           max(p.created_at)
      from public.tournament_result_proposals p
      join public.matches m on m.id = p.match_id
     where m.division_id = p_division_id
     group by p.match_id
     order by max(p.created_at);
end;
$$;

revoke all on function
  public.load_tournament_result(uuid, int, int, jsonb, text, int, int, text, jsonb, uuid),
  public.proposals_payload(uuid)
from public, anon, authenticated;
revoke all on function
  public.propose_tournament_result(uuid, int, int, jsonb, text, int, int),
  public.accept_tournament_proposal(uuid, uuid),
  public.reject_tournament_proposals(uuid),
  public.get_match_proposals(uuid),
  public.get_division_pending_validations(uuid)
from public, anon;
grant execute on function
  public.propose_tournament_result(uuid, int, int, jsonb, text, int, int),
  public.accept_tournament_proposal(uuid, uuid),
  public.reject_tournament_proposals(uuid),
  public.get_match_proposals(uuid),
  public.get_division_pending_validations(uuid)
to authenticated;
