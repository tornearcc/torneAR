-- Torneos · etapa 4: partido en vivo, insignias de torneo y avisos.
--
-- * En vivo: el staff (ARBITRO+) toca «Empezar», va cambiando el marcador y
--   después carga el resultado como siempre. Mientras tanto el partido está
--   EN_VIVO y la ficha muestra el marcador (get_tournament_live).
-- * Insignias: campeón y subcampeón (de la llave, o de la liga cuando el torneo
--   terminó), campeón de la Copa de Plata y goleador (torneo terminado). Se
--   calculan al leerlas: no hay nada que guardar ni que recalcular.
-- * Avisos: el rival cargó el resultado (al otro capitán), las cargas no
--   coinciden (al staff) y cambió el día o la cancha de tu partido (a los dos
--   equipos).

alter table public.matches
  add column live_goals_a smallint check (live_goals_a between 0 and 99),
  add column live_goals_b smallint check (live_goals_b between 0 and 99);

-- ── En vivo ──────────────────────────────────────────────────────────────────
create or replace function public.start_tournament_match_live(p_match_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_m.tournament_id, 'ARBITRO');
  if v_m.status = 'EN_VIVO' then raise exception 'ALREADY_LIVE'; end if;
  if v_m.status in ('FINALIZADO','WO_A','WO_B','EN_DISPUTA') then raise exception 'ALREADY_FINISHED'; end if;
  if v_m.status = 'CANCELADO' then raise exception 'MATCH_CANCELLED'; end if;
  if v_m.team_a_id is null or v_m.team_b_id is null then raise exception 'TEAMS_MISSING'; end if;
  update public.matches
     set status = 'EN_VIVO', live_goals_a = 0, live_goals_b = 0, started_at = now(),
         scheduled_at = coalesce(scheduled_at, now())
   where id = p_match_id;
end;
$$;

create or replace function public.set_tournament_live_score(p_match_id uuid, p_goals_a int, p_goals_b int)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_m.tournament_id, 'ARBITRO');
  if v_m.status <> 'EN_VIVO' then raise exception 'NOT_LIVE'; end if;
  if p_goals_a is null or p_goals_b is null or p_goals_a not between 0 and 99 or p_goals_b not between 0 and 99 then
    raise exception 'INVALID_SCORE';
  end if;
  update public.matches set live_goals_a = p_goals_a, live_goals_b = p_goals_b where id = p_match_id;
end;
$$;

-- Si se tocó «Empezar» por error: vuelve a programado.
create or replace function public.cancel_tournament_live(p_match_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_m.tournament_id, 'ARBITRO');
  if v_m.status <> 'EN_VIVO' then raise exception 'NOT_LIVE'; end if;
  update public.matches set status = 'CONFIRMADO', live_goals_a = null, live_goals_b = null, started_at = null
   where id = p_match_id;
end;
$$;

-- Partidos en vivo de un torneo (la ficha y el partido los consultan cada 30 s).
create or replace function public.get_tournament_live(p_tournament_id uuid)
returns table (match_id uuid, division_id uuid, team_a_id uuid, team_a_name text, team_a_shield text,
               team_b_id uuid, team_b_name text, team_b_shield text,
               goals_a int, goals_b int, started_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_view_tournament(p_tournament_id);
  return query
  select m.id, m.division_id, ta.id, ta.name, ta.shield_url, tb.id, tb.name, tb.shield_url,
         m.live_goals_a::int, m.live_goals_b::int, m.started_at
    from public.matches m
    join public.teams ta on ta.id = m.team_a_id
    join public.teams tb on tb.id = m.team_b_id
   where m.tournament_id = p_tournament_id and m.status = 'EN_VIVO'
   order by m.started_at, m.id;
end;
$$;

-- ── Insignias ────────────────────────────────────────────────────────────────
-- kind: CAMPEON | SUBCAMPEON | CAMPEON_PLATA | GOLEADOR (player_id solo en GOLEADOR).
create or replace function public.division_honors(p_division_id uuid)
returns table (kind text, team_id uuid, player_id uuid)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_finished boolean;
  v_stage    uuid;
  r          record;
  v_winner   text;
begin
  select t.status = 'FINALIZADO' into v_finished
    from public.tournament_divisions d join public.tournaments t on t.id = d.tournament_id
   where d.id = p_division_id;
  if v_finished is null then return; end if;

  select s.id into v_stage from public.tournament_stages s
   where s.division_id = p_division_id and s.kind = 'LLAVE' order by s.position desc limit 1;

  if v_stage is not null then
    for r in
      select f.bracket, f.match_id, f.team_a_id, f.team_b_id
        from public.tournament_bracket_slots f
       where f.stage_id = v_stage and not f.is_third_place and f.match_id is not null
         -- Con Oro y Plata, la llave principal (antes de partirse) no tiene campeón.
         and not (f.bracket = 'PRINCIPAL' and exists (select 1 from public.tournament_bracket_slots o
                                                       where o.stage_id = v_stage and o.bracket = 'ORO'))
         and f.round_number = (select max(x.round_number) from public.tournament_bracket_slots x
                                where x.stage_id = v_stage and x.bracket = f.bracket and not x.is_third_place)
    loop
      v_winner := public.bracket_match_winner(r.match_id);
      continue when v_winner is null;
      kind := case when r.bracket = 'PLATA' then 'CAMPEON_PLATA' else 'CAMPEON' end;
      team_id := case v_winner when 'A' then r.team_a_id else r.team_b_id end;
      player_id := null;
      return next;
      if r.bracket <> 'PLATA' then
        kind := 'SUBCAMPEON';
        team_id := case v_winner when 'A' then r.team_b_id else r.team_a_id end;
        return next;
      end if;
    end loop;
  elsif v_finished then
    for r in
      select s.team_id, s."position" from public.get_division_standings(p_division_id) s
       where s."position" <= 2 and s.played > 0
    loop
      kind := case r."position" when 1 then 'CAMPEON' else 'SUBCAMPEON' end;
      team_id := r.team_id; player_id := null;
      return next;
    end loop;
  end if;

  if v_finished then
    return query
    with g as (
      select ev.player_id pid, e.team_id tid, sum(ev.quantity) n
        from public.tournament_match_events ev
        join public.matches m on m.id = ev.match_id
        join public.tournament_players tp on tp.id = ev.player_id
        join public.tournament_entries e on e.id = tp.entry_id
       where m.division_id = p_division_id and ev.kind = 'GOL' and m.status in ('FINALIZADO','WO_A','WO_B')
       group by ev.player_id, e.team_id)
    select 'GOLEADOR'::text, g.tid, g.pid from g where g.n = (select max(n) from g) and g.n > 0;
  end if;
end;
$$;

-- Insignias de un equipo en todos sus torneos.
create or replace function public.get_team_tournament_honors(p_team_id uuid)
returns table (tournament_id uuid, tournament_name text, shield_url text, division_name text, kind text)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return query
  select t.id, t.name, t.shield_url, d.name, h.kind
    from public.tournament_entries e
    join public.tournament_divisions d on d.id = e.division_id
    join public.tournaments t on t.id = d.tournament_id
    cross join lateral public.division_honors(d.id) h
   where e.team_id = p_team_id and h.team_id = p_team_id and h.kind <> 'GOLEADOR'
     and public.can_view_tournament(t.id)
   order by t.created_at desc;
end;
$$;

-- Lo que hizo un jugador en los torneos (perfil): equipo, goles, figuras,
-- tarjetas e insignias (las del equipo y la de goleador).
create or replace function public.get_profile_tournaments(p_profile_id uuid)
returns table (tournament_id uuid, tournament_name text, shield_url text, status public.tournament_status,
               division_name text, team_name text, team_shield text, entry_id uuid,
               goals int, mvps int, yellows int, reds int, honors text[])
language plpgsql stable security definer
set search_path = ''
as $$
begin
  return query
  select t.id, t.name, t.shield_url, t.status, d.name, tm.name, tm.shield_url, e.id,
         coalesce((select sum(ev.quantity)::int from public.tournament_match_events ev where ev.player_id = tp.id and ev.kind = 'GOL'), 0),
         coalesce((select sum(ev.quantity)::int from public.tournament_match_events ev where ev.player_id = tp.id and ev.kind = 'MVP'), 0),
         coalesce((select sum(ev.quantity)::int from public.tournament_match_events ev where ev.player_id = tp.id and ev.kind = 'AMARILLA'), 0),
         coalesce((select sum(ev.quantity)::int from public.tournament_match_events ev where ev.player_id = tp.id and ev.kind = 'ROJA'), 0),
         coalesce((select array_agg(distinct h.kind) from public.division_honors(d.id) h
                    where (h.kind <> 'GOLEADOR' and h.team_id = e.team_id) or h.player_id = tp.id), '{}')
    from public.tournament_players tp
    join public.tournament_entries e on e.id = tp.entry_id and e.status in ('ACEPTADO','RETIRADO','REEMPLAZADO')
    join public.tournament_divisions d on d.id = e.division_id
    join public.tournaments t on t.id = d.tournament_id
    join public.teams tm on tm.id = e.team_id
   where tp.profile_id = p_profile_id
     and t.status in ('INSCRIPCION','EN_CURSO','FINALIZADO')
     and public.can_view_tournament(t.id)
   order by t.created_at desc;
end;
$$;

-- ── Avisos ───────────────────────────────────────────────────────────────────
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
  if v_m.scheduled_at > now() and v_m.status <> 'EN_VIVO' then raise exception 'MATCH_NOT_STARTED'; end if;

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
  if v_other.match_id is null then
    perform public.notify_tournament_profiles(
      public.team_captain_ids(case when v_team = v_m.team_a_id then v_m.team_b_id else v_m.team_a_id end),
      '📝 El rival cargó el resultado',
      'Cargá el tuyo: si coinciden, queda oficial.',
      'tornear://tournament/match/' || p_match_id);
    return 'PENDIENTE';
  end if;
  if (v_other.goals_a, v_other.goals_b, v_other.wo) is distinct from (p_goals_a::smallint, p_goals_b::smallint, p_wo)
     or (p_wo is null and p_goals_a = p_goals_b
         and (v_other.penalties_a, v_other.penalties_b) is distinct from (p_penalties_a::smallint, p_penalties_b::smallint)) then
    perform public.notify_tournament_profiles(public.tournament_manager_ids(v_m.tournament_id),
      '⚠️ Las cargas no coinciden',
      'Los capitanes cargaron resultados distintos. Validá cuál va.',
      'tornear://organizer/' || v_m.tournament_id || '/validate/' || p_match_id);
    return 'DIFERENTE';
  end if;

  perform public.load_tournament_result(p_match_id, p_goals_a, p_goals_b, v_events || v_other.events, p_wo,
    p_penalties_a, p_penalties_b, 'VALIDACION',
    jsonb_build_object('proposals', public.proposals_payload(p_match_id), 'auto', true), null);
  return 'OFICIAL';
end;
$$;

-- Cambió el día, la hora o la cancha de un partido de torneo ya programado.
create or replace function public.trg_tournament_match_rescheduled()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_when text;
begin
  if new.tournament_id is null or old.scheduled_at is null or new.scheduled_at is null
     or new.status not in ('PENDIENTE','CONFIRMADO')
     or new.team_a_id is null or new.team_b_id is null
     or (new.scheduled_at is not distinct from old.scheduled_at and new.venue_id is not distinct from old.venue_id) then
    return new;
  end if;
  v_when := to_char(new.scheduled_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM') || ' a las '
         || to_char(new.scheduled_at at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI');
  perform public.notify_tournament_profiles(
    array(select m.profile_id from public.team_members m where m.team_id in (new.team_a_id, new.team_b_id)),
    '📅 Cambió tu partido del torneo',
    'Ahora es el ' || v_when || coalesce(' en ' || (select v.name from public.venues v where v.id = new.venue_id), '') || '.',
    'tornear://tournament/match/' || new.id);
  return new;
end;
$$;
create trigger tournament_match_rescheduled
  after update of scheduled_at, venue_id on public.matches
  for each row when (new.tournament_id is not null)
  execute function public.trg_tournament_match_rescheduled();

do $$
declare f text;
begin
  foreach f in array array[
    'start_tournament_match_live(uuid)', 'set_tournament_live_score(uuid, int, int)', 'cancel_tournament_live(uuid)',
    'get_tournament_live(uuid)', 'get_team_tournament_honors(uuid)', 'get_profile_tournaments(uuid)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.division_honors(uuid) from public, anon, authenticated;
