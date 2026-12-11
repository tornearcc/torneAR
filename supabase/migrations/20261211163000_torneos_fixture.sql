-- ============================================================================
-- Torneos · etapa 1 · tarea 4: partidos del torneo, fechas y fixture automático.
-- Diseño: docs/superpowers/specs/2026-11-24-torneos-design.md (1.4 paso 4, 2.3, 2.4).
--
-- Los partidos de torneo son filas de `matches` con tournament_id. Quedan fuera
-- de los barridos (no se cancelan ni se dan por WO solos: eso lo decide el
-- organizador) y de las reglas antiabuso de los desafíos.
-- ============================================================================

alter table public.matches
  add column tournament_id uuid references public.tournaments(id) on delete cascade,
  add column division_id   uuid references public.tournament_divisions(id) on delete cascade,
  add column round_id      uuid;
create index matches_tournament_idx on public.matches (tournament_id) where tournament_id is not null;
create index matches_round_idx on public.matches (round_id) where round_id is not null;

create table public.tournament_rounds (
  id          uuid primary key default gen_random_uuid(),
  stage_id    uuid not null references public.tournament_stages(id) on delete cascade,
  number      smallint not null,
  name        text not null,
  group_label text,
  created_at  timestamptz not null default now()
);
create unique index tournament_rounds_stage_number_group on public.tournament_rounds (stage_id, number, coalesce(group_label, ''));
alter table public.matches add constraint matches_round_id_fkey
  foreign key (round_id) references public.tournament_rounds(id) on delete set null;
alter table public.tournament_rounds enable row level security;
revoke all on public.tournament_rounds from anon, authenticated;

-- ── Ayudas ───────────────────────────────────────────────────────────────────
create or replace function public.match_has_result(p_match_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.matches m where m.id = p_match_id and m.status in ('EN_VIVO','FINALIZADO','WO_A','WO_B','EN_DISPUTA'))
      or exists (select 1 from public.match_results r where r.match_id = p_match_id);
$$;

create or replace function public.tournament_local_time(p_date date, p_time time)
returns timestamptz
language sql immutable
set search_path = ''
as $$ select (p_date + p_time) at time zone 'America/Argentina/Buenos_Aires'; $$;

-- ── Fixture automático de una fase de liga ───────────────────────────────────
-- p_options: legs (1|2), start_date (date), weekdays (int[], 0 = domingo),
-- start_time ('HH:MM'), match_minutes (int), venue_ids (uuid[]), skip_dates (date[]).
-- Método del círculo por grupo; con cantidad impar hay un libre por fecha.
-- Todas las zonas comparten la fecha. Dentro del día, turnos de match_minutes
-- desde start_time que usan todas las canchas antes de pasar al siguiente.
create or replace function public.generate_league_fixture(p_stage_id uuid, p_options jsonb)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_stage    public.tournament_stages%rowtype;
  v_div      public.tournament_divisions%rowtype;
  v_legs     int;
  v_start    date;
  v_time     time;
  v_minutes  int;
  v_weekdays int[];
  v_skip     date[];
  v_venues   uuid[];
  v_nv       int;
  v_type     public.match_type;
  v_season   uuid;
  v_group    text;
  v_teams    uuid[];
  v_n        int;
  v_max_n    int := 0;
  v_rounds   int;
  v_dates    date[] := '{}';
  v_slots    int[] := '{}';
  v_date     date;
  v_arr      uuid[];
  v_rest     uuid[];
  v_round_no int;
  v_round_id uuid;
  v_a        uuid;
  v_b        uuid;
  v_tmp      uuid;
  v_slot     int;
  v_count    int := 0;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id;
  if v_stage.id is null then raise exception 'STAGE_NOT_FOUND'; end if;
  if v_stage.kind <> 'LIGA' then raise exception 'STAGE_NOT_LEAGUE'; end if;
  select * into v_div from public.tournament_divisions where id = v_stage.division_id;
  perform public.assert_tournament_staff(v_div.tournament_id, 'ADMINISTRADOR');

  if exists (select 1 from public.tournament_rounds r join public.matches m on m.round_id = r.id
              where r.stage_id = p_stage_id and public.match_has_result(m.id)) then
    raise exception 'FIXTURE_HAS_RESULTS';
  end if;

  v_legs     := coalesce((p_options->>'legs')::int, v_stage.legs);
  v_start    := coalesce((p_options->>'start_date')::date, current_date);
  v_time     := coalesce((p_options->>'start_time')::time, '14:00'::time);
  v_minutes  := coalesce((p_options->>'match_minutes')::int, 60);
  v_weekdays := coalesce((select array_agg(x::int) from jsonb_array_elements_text(p_options->'weekdays') x), '{0,1,2,3,4,5,6}');
  v_skip     := coalesce((select array_agg(x::date) from jsonb_array_elements_text(p_options->'skip_dates') x), '{}');
  v_venues   := coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_options->'venue_ids') x), '{}');
  v_nv       := greatest(cardinality(v_venues), 1);
  v_type     := case when v_div.counts_for_ranking then 'RANKING'::public.match_type else 'AMISTOSO'::public.match_type end;

  if v_legs not in (1, 2) then raise exception 'INVALID_LEGS'; end if;
  if cardinality(v_weekdays) = 0 then raise exception 'NO_WEEKDAYS'; end if;
  if v_minutes < 20 or v_minutes > 240 then raise exception 'INVALID_MINUTES'; end if;
  if v_type = 'RANKING' and cardinality(v_venues) = 0 then raise exception 'VENUE_REQUIRED'; end if;

  select id into v_season from public.seasons where is_active limit 1;

  -- Borrar el fixture anterior de la fase (no tiene resultados: se chequeó arriba).
  delete from public.matches m using public.tournament_rounds r where m.round_id = r.id and r.stage_id = p_stage_id;
  delete from public.tournament_rounds where stage_id = p_stage_id;
  update public.tournament_stages set legs = v_legs where id = p_stage_id;

  -- Fechas: tantas como la zona más grande necesite.
  select max(c) into v_max_n from (
    select count(*)::int + (count(*)::int % 2) as c
      from public.tournament_entries e
     where e.division_id = v_div.id and e.status = 'ACEPTADO'
     group by coalesce(e.group_label, '')) z;
  if coalesce(v_max_n, 0) < 2 then raise exception 'NOT_ENOUGH_TEAMS'; end if;
  v_rounds := (v_max_n - 1) * v_legs;

  v_date := v_start;
  for i in 1..v_rounds loop
    while not (extract(dow from v_date)::int = any (v_weekdays)) or v_date = any (v_skip) loop
      v_date := v_date + 1;
    end loop;
    v_dates := v_dates || v_date;
    v_slots := v_slots || 0;
    v_date := v_date + 1;
  end loop;

  for v_group in
    select distinct coalesce(e.group_label, '') from public.tournament_entries e
     where e.division_id = v_div.id and e.status = 'ACEPTADO' order by 1
  loop
    select array_agg(e.team_id order by coalesce(e.seed, 999), e.created_at, e.team_id) into v_teams
      from public.tournament_entries e
     where e.division_id = v_div.id and e.status = 'ACEPTADO' and coalesce(e.group_label, '') = v_group;
    v_n := cardinality(v_teams);
    if v_n < 2 then continue; end if;
    if v_n % 2 = 1 then v_teams := v_teams || null::uuid; v_n := v_n + 1; end if;

    for leg in 1..v_legs loop
      for r in 0..(v_n - 2) loop
        v_round_no := (leg - 1) * (v_n - 1) + r + 1;
        v_rest := '{}';
        for j in 0..(v_n - 2) loop
          v_rest := v_rest || v_teams[2 + ((j + r) % (v_n - 1))];
        end loop;
        v_arr := array[v_teams[1]] || v_rest;

        insert into public.tournament_rounds (stage_id, number, name, group_label)
        values (p_stage_id, v_round_no, 'Fecha ' || v_round_no, nullif(v_group, ''))
        returning id into v_round_id;

        for i in 0..(v_n / 2 - 1) loop
          v_a := v_arr[1 + i];
          v_b := v_arr[v_n - i];
          continue when v_a is null or v_b is null;
          if (i = 0 and r % 2 = 1) or (i > 0 and i % 2 = 1) then
            v_tmp := v_a; v_a := v_b; v_b := v_tmp;
          end if;
          if leg = 2 then v_tmp := v_a; v_a := v_b; v_b := v_tmp; end if;

          v_slot := v_slots[v_round_no];
          v_slots[v_round_no] := v_slot + 1;

          insert into public.matches
            (team_a_id, team_b_id, season_id, status, match_type, format, scheduled_at, duration_minutes,
             venue_id, location, location_lat, location_lng, tournament_id, division_id, round_id)
          select v_a, v_b, v_season, 'CONFIRMADO', v_type, v_div.format,
                 public.tournament_local_time(v_dates[v_round_no], v_time + make_interval(mins => (v_slot / v_nv) * v_minutes)),
                 v_minutes, ven.id, ven.name, ven.lat, ven.lng, v_div.tournament_id, v_div.id, v_round_id
            from (select 1) one
            left join public.venues ven on ven.id = v_venues[1 + (v_slot % v_nv)];
          v_count := v_count + 1;
        end loop;
      end loop;
    end loop;
  end loop;

  return v_count;
end;
$$;

-- ── Partidos a mano ──────────────────────────────────────────────────────────
create or replace function public.create_tournament_match(
  p_round_id uuid, p_team_a uuid, p_team_b uuid,
  p_scheduled_at timestamptz default null, p_venue_id uuid default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_div public.tournament_divisions%rowtype;
  v_type public.match_type;
  v_id uuid;
begin
  select d.* into v_div
    from public.tournament_rounds r
    join public.tournament_stages s on s.id = r.stage_id
    join public.tournament_divisions d on d.id = s.division_id
   where r.id = p_round_id;
  if v_div.id is null then raise exception 'ROUND_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_div.tournament_id, 'ADMINISTRADOR');
  if p_team_a = p_team_b then raise exception 'SAME_TEAM'; end if;
  if (select count(*) from public.tournament_entries e
       where e.division_id = v_div.id and e.status = 'ACEPTADO' and e.team_id in (p_team_a, p_team_b)) <> 2 then
    raise exception 'TEAM_NOT_IN_DIVISION';
  end if;
  v_type := case when v_div.counts_for_ranking then 'RANKING'::public.match_type else 'AMISTOSO'::public.match_type end;
  if v_type = 'RANKING' and p_scheduled_at is not null and p_venue_id is null then
    raise exception 'VENUE_REQUIRED';
  end if;

  insert into public.matches
    (team_a_id, team_b_id, season_id, status, match_type, format, scheduled_at, venue_id,
     location, location_lat, location_lng, tournament_id, division_id, round_id)
  select p_team_a, p_team_b, (select id from public.seasons where is_active limit 1),
         case when p_scheduled_at is null then 'PENDIENTE'::public.match_status else 'CONFIRMADO' end,
         v_type, v_div.format, p_scheduled_at, ven.id, ven.name, ven.lat, ven.lng,
         v_div.tournament_id, v_div.id, p_round_id
    from (select 1) one left join public.venues ven on ven.id = p_venue_id
  returning id into v_id;
  return v_id;
end;
$$;

-- Crea una fecha suelta en una fase (para armar el fixture a mano).
create or replace function public.create_tournament_round(p_stage_id uuid, p_name text default null, p_group_label text default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_tournament uuid;
  v_number smallint;
  v_id uuid;
begin
  select d.tournament_id into v_tournament
    from public.tournament_stages s join public.tournament_divisions d on d.id = s.division_id
   where s.id = p_stage_id;
  if v_tournament is null then raise exception 'STAGE_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_tournament, 'ADMINISTRADOR');
  select coalesce(max(number), 0) + 1 into v_number from public.tournament_rounds
   where stage_id = p_stage_id and coalesce(group_label, '') = coalesce(p_group_label, '');
  insert into public.tournament_rounds (stage_id, number, name, group_label)
  values (p_stage_id, v_number, coalesce(nullif(btrim(p_name), ''), 'Fecha ' || v_number), nullif(btrim(p_group_label), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_tournament_match(
  p_match_id uuid, p_scheduled_at timestamptz, p_venue_id uuid, p_match_type public.match_type)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_m.tournament_id, 'ADMINISTRADOR');
  if public.match_has_result(p_match_id) then raise exception 'MATCH_HAS_RESULT'; end if;
  if p_match_type = 'RANKING' and p_scheduled_at is not null and p_venue_id is null then
    raise exception 'VENUE_REQUIRED';
  end if;

  update public.matches m set
    scheduled_at = p_scheduled_at,
    venue_id     = p_venue_id,
    location     = (select v.name from public.venues v where v.id = p_venue_id),
    location_lat = (select v.lat from public.venues v where v.id = p_venue_id),
    location_lng = (select v.lng from public.venues v where v.id = p_venue_id),
    match_type   = p_match_type,
    status       = case when p_scheduled_at is null then 'PENDIENTE'::public.match_status else 'CONFIRMADO' end,
    reminder_24h_sent_at = case when p_scheduled_at is distinct from v_m.scheduled_at then null else m.reminder_24h_sent_at end
  where m.id = p_match_id;

  if v_m.scheduled_at is not null and p_scheduled_at is distinct from v_m.scheduled_at
     and p_scheduled_at > now() then
    insert into public.notifications (profile_id, type, title, body, data, is_read)
    select tm.profile_id, 'PARTIDO_CONFIRMADO', '📅 Cambió el horario de tu partido',
           'El organizador movió tu partido del torneo. Fijate el día, la hora y la cancha nuevos.',
           jsonb_build_object('match_id', p_match_id, 'tournament_id', v_m.tournament_id), false
      from public.team_members tm
     where tm.team_id in (v_m.team_a_id, v_m.team_b_id);
  end if;
end;
$$;

create or replace function public.delete_tournament_match(p_match_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_tournament uuid;
begin
  select tournament_id into v_tournament from public.matches where id = p_match_id;
  if v_tournament is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_tournament, 'ADMINISTRADOR');
  if public.match_has_result(p_match_id) then raise exception 'MATCH_HAS_RESULT'; end if;
  delete from public.matches where id = p_match_id;
end;
$$;

revoke all on function
  public.match_has_result(uuid),
  public.tournament_local_time(date, time),
  public.generate_league_fixture(uuid, jsonb),
  public.create_tournament_match(uuid, uuid, uuid, timestamptz, uuid),
  public.create_tournament_round(uuid, text, text),
  public.update_tournament_match(uuid, timestamptz, uuid, public.match_type),
  public.delete_tournament_match(uuid)
from public, anon;
grant execute on function
  public.generate_league_fixture(uuid, jsonb),
  public.create_tournament_match(uuid, uuid, uuid, timestamptz, uuid),
  public.create_tournament_round(uuid, text, text),
  public.update_tournament_match(uuid, timestamptz, uuid, public.match_type),
  public.delete_tournament_match(uuid)
to authenticated;

-- ============================================================================
-- Funciones existentes: los partidos de torneo quedan fuera de los barridos y
-- del antiabuso. Cuerpo actual + el filtro `tournament_id is null`.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sweep_stale_matches()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pending_days    numeric := coalesce((select value from app_settings where key = 'sweep_pending_no_date_days'), 14);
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
begin
  -- ═══════════════════════════════════════════════════════════
  -- 1. PENDIENTE que nunca se coordinó → CANCELADO
  -- ═══════════════════════════════════════════════════════════
  -- `coalesce(scheduled_at, created_at)` cubre las dos formas del zombi: el
  -- partido creado por accept_challenge que nunca recibió propuesta (fecha
  -- NULL) y el que tuvo una propuesta cuya fecha ya pasó sin confirmarse.
  for r in
    select m.id, m.team_a_id, m.team_b_id
    from matches m
    where m.status = 'PENDIENTE' and m.tournament_id is null
      and coalesce(m.scheduled_at, m.created_at) < now() - (v_pending_days || ' days')::interval
  loop
    update matches set status = 'CANCELADO' where id = r.id;

    -- CANCELADO no dispara notify_match_status_change (ese trigger sólo cubre
    -- CONFIRMADO/FINALIZADO/EN_DISPUTA), así que el aviso se inserta acá.
    insert into notifications (profile_id, type, title, body, data, is_read)
    select tm.profile_id,
           'PARTIDO_CANCELADO',
           'Partido cancelado automáticamente',
           'Un partido quedó sin coordinar durante ' || v_pending_days::int
             || ' días y se canceló solo. Podés volver a desafiar cuando quieras.',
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
    select m.id, m.team_a_id, m.team_b_id, m.checkin_team_a_at, m.checkin_team_b_at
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
                     || ' días, así que el desafío se cerró solo. Ya podés desafiar a otro equipo.'
                else public.lista_nombres(g.nombres) || ' no respondieron en ' || v_challenge_days::int
                     || ' días, así que los desafíos se cerraron solos. Probá con otros equipos de tu zona.'
           end,
           jsonb_build_object('challenge_id', g.ids[1], 'challenge_ids', to_jsonb(g.ids),
                              'reason', 'SIN_RESPUESTA'),
           false
      from (
        select tm.profile_id,
               count(*)::int                                                  as n,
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
$function$

;

CREATE OR REPLACE FUNCTION public.sweep_disputed_matches()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_timeout_hours numeric := coalesce(
    (select value from app_settings where key = 'sweep_dispute_timeout_hours'), 24);

  v_resolved_votes int := 0;
  v_resolved_fps   int := 0;
  v_deadlocked     int := 0;
  v_incomplete     int := 0;

  r              record;
  v_match        matches%rowtype;
  v_votes_a      integer;
  v_votes_b      integer;
  v_fps_a        numeric;
  v_fps_b        numeric;
  v_winner_id    uuid;
  v_loser_id     uuid;
  v_method       text;
  v_win_for      integer;
  v_win_against  integer;
  v_loser_exists boolean;
  v_winner_name  text;
begin
  for r in
    select m.id
    from matches m
    where m.status = 'EN_DISPUTA' and m.tournament_id is null
      and m.disputed_at is not null
      and m.disputed_at < now() - (v_timeout_hours || ' hours')::interval
    order by m.disputed_at asc
  loop
    -- Lock por fila y RE-LECTURA del estado: entre el SELECT de arriba y este
    -- punto, un admin pudo haber resuelto la disputa con admin_resolve_dispute
    -- (que también toma FOR UPDATE). Sin esta guarda, el barrido pisaría su
    -- resolución.
    select * into v_match from matches where id = r.id for update;
    if v_match.status <> 'EN_DISPUTA' then
      continue;
    end if;

    -- ── Escrutinio ────────────────────────────────────────────────────────────
    select count(*) into v_votes_a
      from match_dispute_votes
     where match_id = v_match.id and voted_team_id = v_match.team_a_id;

    select count(*) into v_votes_b
      from match_dispute_votes
     where match_id = v_match.id and voted_team_id = v_match.team_b_id;

    if v_votes_a > v_votes_b then
      v_winner_id := v_match.team_a_id; v_loser_id := v_match.team_b_id;
      v_method := 'votes';
    elsif v_votes_b > v_votes_a then
      v_winner_id := v_match.team_b_id; v_loser_id := v_match.team_a_id;
      v_method := 'votes';
    else
      -- Empate de votos → Fair Play. Incluye el 0-0 (nadie votó), que ahora es
      -- inofensivo: pasadas las 24 h ya no hay nadie corriendo a apretar nada.
      select fair_play_score into v_fps_a from teams where id = v_match.team_a_id;
      select fair_play_score into v_fps_b from teams where id = v_match.team_b_id;

      if v_fps_a > v_fps_b then
        v_winner_id := v_match.team_a_id; v_loser_id := v_match.team_b_id;
        v_method := 'fair_play_score';
      elsif v_fps_b > v_fps_a then
        v_winner_id := v_match.team_b_id; v_loser_id := v_match.team_a_id;
        v_method := 'fair_play_score';
      else
        -- Caso (a) del encabezado: sin criterio, no se inventa uno.
        v_deadlocked := v_deadlocked + 1;
        continue;
      end if;
    end if;

    -- ── Marcador ──────────────────────────────────────────────────────────────
    select goals_scored, goals_against
      into v_win_for, v_win_against
      from match_results
     where match_id = v_match.id and team_id = v_winner_id
     limit 1;

    select exists (
      select 1 from match_results
       where match_id = v_match.id and team_id = v_loser_id
    ) into v_loser_exists;

    -- Caso (b): sin las DOS filas, apply_match_outcome no aplicaría nada y el
    -- partido quedaría FINALIZADO sin computar. Se deja para el admin.
    if v_win_for is null or not v_loser_exists then
      v_incomplete := v_incomplete + 1;
      continue;
    end if;

    -- El perdedor adopta el espejo del marcador del ganador: misma
    -- transformación que aplicaba resolve_match_dispute.
    update match_results
       set goals_scored  = v_win_against,
           goals_against = v_win_for
     where match_id = v_match.id and team_id = v_loser_id;

    -- Dispara resolve_match_elo → apply_match_outcome (ELO + stats por formato)
    -- y el recálculo de Fair Play, igual que cualquier partido resuelto.
    -- `finished_at` importa: el cooldown de 30 días entre rivales (E9) lo lee.
    update matches
       set status = 'FINALIZADO',
           finished_at = coalesce(finished_at, now())
     where id = v_match.id;

    select name into v_winner_name from teams where id = v_winner_id;

    insert into notifications (profile_id, type, title, body, data, is_read)
    select tm.profile_id,
           'DISPUTA_RESUELTA',
           '⚖️ Disputa resuelta',
           'Cerró la votación del partido. Quedó ' || v_win_for || '-' || v_win_against
             || ' a favor de ' || coalesce(v_winner_name, 'uno de los equipos')
             || case when v_method = 'votes'
                     then ' por votación (' || v_votes_a || ' a ' || v_votes_b || ').'
                     else ' por Fair Play: la votación terminó empatada.'
                end,
           jsonb_build_object(
             'match_id', v_match.id,
             'resolution', 'AUTO',
             'method', v_method,
             'winner_team_id', v_winner_id
           ),
           false
    from team_members tm
    where tm.team_id in (v_match.team_a_id, v_match.team_b_id);

    if v_method = 'votes' then
      v_resolved_votes := v_resolved_votes + 1;
    else
      v_resolved_fps := v_resolved_fps + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'resolvedByVotes',    v_resolved_votes,
    'resolvedByFairPlay', v_resolved_fps,
    'leftForAdminTie',    v_deadlocked,
    'leftForAdminNoScore', v_incomplete,
    'ranAt',              now()
  );
end;
$function$

;

CREATE OR REPLACE FUNCTION public.is_ranking_match_allowed(p_team_a_id uuid, p_team_b_id uuid, p_season_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_match_count    integer;
  v_last_match_at  timestamptz;
  v_shared_players integer;
begin
  select count(*) into v_match_count
    from matches
    where season_id = p_season_id and tournament_id is null
      and match_type = 'RANKING'
      and status in ('CONFIRMADO', 'EN_VIVO', 'FINALIZADO', 'WO_A', 'WO_B')
      and (
        (team_a_id = p_team_a_id and team_b_id = p_team_b_id)
        or (team_a_id = p_team_b_id and team_b_id = p_team_a_id)
      );

  if v_match_count >= 3 then return false; end if;

  select max(scheduled_at) into v_last_match_at
    from matches
    where match_type = 'RANKING' and tournament_id is null
      and status in ('FINALIZADO', 'WO_A', 'WO_B')
      and (
        (team_a_id = p_team_a_id and team_b_id = p_team_b_id)
        or (team_a_id = p_team_b_id and team_b_id = p_team_a_id)
      );

  if v_last_match_at is not null
     and v_last_match_at > now() - interval '30 days' then
    return false;
  end if;

  select count(*) into v_shared_players
    from team_members tm1
    join team_members tm2 on tm1.profile_id = tm2.profile_id
    where tm1.team_id = p_team_a_id and tm2.team_id = p_team_b_id;

  if v_shared_players >= 2 then return false; end if;

  return true;
end;
$function$

;

CREATE OR REPLACE FUNCTION public.send_challenge(p_from_team_id uuid, p_to_team_id uuid, p_match_type text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id    uuid;
  v_season_id     uuid;
  v_challenge_id  uuid;
  v_from_elo      integer;
  v_to_elo        integer;
  v_elo_diff_warn boolean := false;
  v_shared_count  integer;
  v_recent_count  integer;
  v_season_count  integer;
  v_active_count  integer;
  v_from_active   boolean;
  v_to_active     boolean;
BEGIN
  -- ── 1. Resolver perfil del usuario ────────────────────────
  SELECT id INTO v_profile_id FROM profiles WHERE auth_user_id = auth.uid();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Perfil no encontrado para el usuario actual';
  END IF;

  -- ── 2. Autorización: solo CAPITAN/SUBCAPITAN del equipo atacante ──
  -- ⚠️ El literal 'No autorizado' lo verifica supabase/tests/100-rls-security.spec.sql
  -- (P1-1): no cambiar ese texto.
  IF NOT EXISTS (
    SELECT 1 FROM team_members
    WHERE team_id   = p_from_team_id
      AND profile_id = v_profile_id
      AND role IN ('CAPITAN', 'SUBCAPITAN')
  ) THEN
    RAISE EXCEPTION 'No autorizado: solo el capitán o subcapitán puede enviar un desafío';
  END IF;

  -- ── 2b. Equipos dados de baja (E3) ─────────────────────────
  -- Ocultarlos del ranking no alcanza: el desafío también se puede disparar
  -- desde la ficha del equipo (team-stats) o desde una pantalla ya cargada.
  SELECT is_active INTO v_from_active FROM teams WHERE id = p_from_team_id;
  SELECT is_active INTO v_to_active   FROM teams WHERE id = p_to_team_id;

  IF v_from_active IS NULL OR v_to_active IS NULL THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND: alguno de los equipos no existe';
  END IF;
  IF EXISTS (SELECT 1 FROM teams WHERE id IN (p_from_team_id, p_to_team_id) AND tournament_only) THEN
    RAISE EXCEPTION 'TOURNAMENT_ONLY_TEAM: ese equipo juega un torneo y todavía no tiene capitán en la app, así que no se lo puede desafiar.';
  END IF;
  IF NOT v_from_active THEN
    RAISE EXCEPTION 'TEAM_INACTIVE: tu equipo está dado de baja. Reactivalo desde la gestión del equipo para volver a competir.';
  END IF;
  IF NOT v_to_active THEN
    RAISE EXCEPTION 'TEAM_INACTIVE: ese equipo está dado de baja y no puede recibir desafíos.';
  END IF;

  -- ── 2d. F3: composición de los equipos MIXTO ──────────────
  -- No hace nada con `mixed_composition_enforced` en 0 ni con equipos que no
  -- son MIXTO. El formato se acuerda después, en la propuesta: acá se exige el
  -- mínimo más bajo del catálogo.
  PERFORM public.assert_mixed_roster(p_from_team_id, NULL, true);
  PERFORM public.assert_mixed_roster(p_to_team_id,   NULL, false);

  -- ── 2c. Advisory lock transaccional sobre el par de equipos ───────────────
  -- Serializa llamadas concurrentes con el mismo par: los chequeos de los
  -- bloques 3 y 4d son de NO-existencia, así que dos transacciones simultáneas
  -- podían pasarlos las dos. El lock se libera solo al terminar la transacción.
  -- Segunda capa para el bloque 3: el índice único parcial
  -- `uq_challenges_active_pair`.
  PERFORM pg_advisory_xact_lock(
    42,
    hashtext(
      LEAST(p_from_team_id::text, p_to_team_id::text) ||
      '|' ||
      GREATEST(p_from_team_id::text, p_to_team_id::text)
    )
  );

  -- ── 3. No enviar si ya hay un desafío activo entre estos equipos ──
  -- E8: un ENVIADA sin responder ya no bloquea para siempre — el barrido
  -- horario lo pasa a RECHAZADA a los `sweep_challenge_expiry_days` días.
  IF EXISTS (
    SELECT 1 FROM challenges
    WHERE status = 'ENVIADA'
      AND (
        (from_team_id = p_from_team_id AND to_team_id = p_to_team_id)
        OR
        (from_team_id = p_to_team_id   AND to_team_id = p_from_team_id)
      )
  ) THEN
    RAISE EXCEPTION 'Ya hay un desafío activo con este equipo. Esperá que sea respondido o cancelado primero.';
  END IF;

  -- ── 4. Validaciones específicas de RANKING ─────────────────
  IF p_match_type = 'RANKING' THEN

    -- 4-0. F3: misma categoría (`ranking_same_category_enforced`).
    PERFORM public.assert_ranking_same_category(p_from_team_id, p_to_team_id);

    -- 4a. Anti-farming: ≥2 jugadores en común
    SELECT COUNT(*) INTO v_shared_count
    FROM team_members tm1
    JOIN team_members tm2 ON tm2.profile_id = tm1.profile_id
    WHERE tm1.team_id = p_from_team_id
      AND tm2.team_id = p_to_team_id;

    IF v_shared_count >= 2 THEN
      RAISE EXCEPTION 'Los equipos comparten % jugadores. No se permiten partidos de ranking entre ellos.', v_shared_count;
    END IF;

    -- 4b. Cooldown: partido de ranking JUGADO en los últimos 30 días (E9).
    -- La fecha relevante para el anti-farming es cuándo se jugó, no cuándo se
    -- creó la fila: ver el encabezado de 20260729122000.
    SELECT COUNT(*) INTO v_recent_count
    FROM matches
    WHERE match_type = 'RANKING' AND tournament_id IS NULL
      AND status IN ('FINALIZADO', 'WO_A', 'WO_B')
      AND coalesce(finished_at, scheduled_at, created_at) >= now() - INTERVAL '30 days'
      AND (
        (team_a_id = p_from_team_id AND team_b_id = p_to_team_id)
        OR
        (team_a_id = p_to_team_id   AND team_b_id = p_from_team_id)
      );

    IF v_recent_count > 0 THEN
      RAISE EXCEPTION 'Deben pasar 30 días desde el último partido de ranking entre estos equipos.';
    END IF;

    -- 4c. Límite de temporada: máximo 3 partidos de ranking por temporada
    SELECT id INTO v_season_id FROM seasons WHERE is_active = true LIMIT 1;

    IF v_season_id IS NOT NULL THEN
      SELECT COUNT(*) INTO v_season_count
      FROM matches
      WHERE match_type = 'RANKING' AND tournament_id IS NULL
        AND season_id   = v_season_id
        AND status IN ('PENDIENTE', 'CONFIRMADO', 'EN_VIVO', 'FINALIZADO', 'EN_DISPUTA', 'WO_A', 'WO_B')
        AND (
          (team_a_id = p_from_team_id AND team_b_id = p_to_team_id)
          OR
          (team_a_id = p_to_team_id   AND team_b_id = p_from_team_id)
        );

      IF v_season_count >= 3 THEN
        RAISE EXCEPTION 'Máximo 3 partidos de ranking por temporada entre los mismos equipos.';
      END IF;
    END IF;

    -- 4d. Un solo partido de ranking activo por par de equipos (NUEVO).
    -- Sin `season_id` en el filtro a propósito: un partido sin resolver de la
    -- temporada anterior sigue siendo un partido sin resolver.
    SELECT COUNT(*) INTO v_active_count
    FROM matches
    WHERE match_type = 'RANKING' AND tournament_id IS NULL
      AND status IN ('PENDIENTE', 'CONFIRMADO', 'EN_VIVO', 'EN_DISPUTA')
      AND (
        (team_a_id = p_from_team_id AND team_b_id = p_to_team_id)
        OR
        (team_a_id = p_to_team_id   AND team_b_id = p_from_team_id)
      );

    IF v_active_count > 0 THEN
      RAISE EXCEPTION 'RANKING_MATCH_ACTIVE: ya hay un partido de ranking sin resolver contra este equipo.';
    END IF;

    -- 4e. ELO diff (informativo, no bloqueante)
    SELECT elo_rating INTO v_from_elo FROM teams WHERE id = p_from_team_id;
    SELECT elo_rating INTO v_to_elo   FROM teams WHERE id = p_to_team_id;
    v_elo_diff_warn := abs(coalesce(v_from_elo, 1000) - coalesce(v_to_elo, 1000)) > 400;

  END IF;

  -- ── 5. INSERT del desafío ──────────────────────────────────
  INSERT INTO challenges (from_team_id, to_team_id, created_by, match_type, status)
  VALUES (
    p_from_team_id,
    p_to_team_id,
    v_profile_id,
    p_match_type::match_type,
    'ENVIADA'
  )
  RETURNING id INTO v_challenge_id;

  RETURN json_build_object(
    'challengeId',    v_challenge_id,
    'eloDiffWarning', v_elo_diff_warn
  );
END;
$function$

;
