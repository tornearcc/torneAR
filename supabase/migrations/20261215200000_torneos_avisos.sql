-- ============================================================================
-- Torneos, tanda 4: los avisos que faltaban.
--
-- · Arranca, se cancela o termina el torneo; WO; pase a la llave; sanciones;
--   plantel abierto o cerrado.
-- · Les llegan al plantel del torneo y a los capitanes, no a todo el equipo.
-- · tournament_notices guarda lo ya avisado: rehacer la llave, corregir un
--   resultado o reabrir el torneo no repite el aviso.
-- · Solo agrega: no cambia firmas, así que la app sin actualizar sigue andando.
-- ============================================================================

create table public.tournament_notices (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  kind          text not null,
  ref           text not null default '',
  created_at    timestamptz not null default now(),
  primary key (tournament_id, kind, ref)
);
comment on table public.tournament_notices is 'Avisos de torneo ya mandados, para no repetirlos. Solo la usan las funciones.';
alter table public.tournament_notices enable row level security;
revoke all on public.tournament_notices from anon, authenticated;

-- Las sanciones que ya existen no se avisan si se recalculan.
insert into public.tournament_notices (tournament_id, kind, ref)
select distinct d.tournament_id, 'SANCION', s.player_id || ':' || s.source_match_id || ':' || s.reason
  from public.tournament_sanctions s
  join public.tournament_divisions d on d.id = s.division_id
 where s.source = 'AUTO' and s.player_id is not null and s.source_match_id is not null and s.reason is not null;

-- ── Ayudas ──────────────────────────────────────────────────────────────────
-- true solo la primera vez.
create or replace function public.claim_tournament_notice(p_tournament_id uuid, p_kind text, p_ref text default '')
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.tournament_notices (tournament_id, kind, ref)
  values (p_tournament_id, p_kind, coalesce(p_ref, ''))
  on conflict do nothing;
  return found;
end;
$$;

-- El plantel activo (con cuenta) y los capitanes de los equipos que siguen en
-- el torneo. Sin división: todo el torneo. Con equipo: solo ese.
create or replace function public.tournament_audience(
  p_tournament_id uuid, p_division_id uuid default null, p_team_ids uuid[] default null)
returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  with e as (
    select en.id, en.team_id
      from public.tournament_entries en
      join public.tournament_divisions d on d.id = en.division_id
     where d.tournament_id = p_tournament_id and en.status = 'ACEPTADO'
       and (p_division_id is null or d.id = p_division_id)
       and (p_team_ids is null or en.team_id = any (p_team_ids)))
  select coalesce(array_agg(distinct x.pid), '{}')
    from (select tp.profile_id pid from public.tournament_players tp join e on e.id = tp.entry_id
           where tp.profile_id is not null and tp.left_at is null
          union
          select m.profile_id from public.team_members m join e on e.team_id = m.team_id
           where m.role in ('CAPITAN','SUBCAPITAN')) x;
$$;

-- ── El torneo arranca, se cancela o termina ─────────────────────────────────
create or replace function public.trg_notify_tournament_status()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  d record;
  v_url text := 'tornear://tournament/' || new.id;
  v_champions uuid[];
  v_names text;
  v_silver text;
begin
  if new.status = 'EN_CURSO' and old.status in ('BORRADOR','INSCRIPCION') then
    if public.claim_tournament_notice(new.id, 'ARRANCA') then
      perform public.notify_tournament_profiles(public.tournament_audience(new.id),
        '🏆 Arrancó ' || new.name,
        case when exists (select 1 from public.matches m where m.tournament_id = new.id)
             then 'Ya podés ver el fixture y tus partidos.'
             else 'Pronto vas a poder ver el fixture.' end,
        v_url);
    end if;

  elsif new.status = 'CANCELADO' and old.status <> 'BORRADOR' then
    if public.claim_tournament_notice(new.id, 'CANCELADO') then
      perform public.notify_tournament_profiles(public.tournament_audience(new.id),
        'Se canceló ' || new.name,
        'El organizador canceló el torneo. Los partidos que faltaban no se juegan.',
        v_url);
    end if;

  elsif new.status = 'FINALIZADO' then
    for d in select id, name from public.tournament_divisions where tournament_id = new.id order by position loop
      v_champions := '{}'; v_names := null; v_silver := null;
      begin
        select coalesce(array_agg(h.team_id order by t.name) filter (where h.kind = 'CAMPEON'), '{}'),
               string_agg(t.name, ' y ' order by t.name) filter (where h.kind = 'CAMPEON'),
               string_agg(t.name, ' y ' order by t.name) filter (where h.kind = 'CAMPEON_PLATA')
          into v_champions, v_names, v_silver
          from public.division_honors(d.id) h join public.teams t on t.id = h.team_id;
      exception when others then
        -- Sin campeón calculable, el torneo igual termina y se avisa.
        v_champions := '{}'; v_names := null; v_silver := null;
      end;
      continue when not public.claim_tournament_notice(new.id, 'TERMINA',
        d.id || ':' || coalesce(v_names, '') || ':' || coalesce(v_silver, ''));
      perform public.notify_tournament_profiles(public.tournament_audience(new.id, d.id),
        case when v_names is null then 'Terminó ' || new.name
             when cardinality(v_champions) > 1 then '🏆 ' || v_names || ' salieron campeones'
             else '🏆 ' || v_names || ' salió campeón' end,
        case when v_names is null then 'Entrá a ver cómo quedó.'
             else 'Terminó ' || new.name || '.' || coalesce(' Copa de Plata: ' || v_silver || '.', '') || ' Entrá a ver cómo quedó.' end,
        v_url);
    end loop;
  end if;
  return null;
end;
$$;
create trigger notify_tournament_status
  after update of status on public.tournaments
  for each row when (new.status is distinct from old.status)
  execute function public.trg_notify_tournament_status();

-- ── WO ──────────────────────────────────────────────────────────────────────
-- Los demás resultados ya los avisa notify_match_status_change. Respeta el modo
-- silencioso: ni correcciones, ni bajas, ni fechas viejas.
create or replace function public.trg_notify_tournament_wo()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_a text := (select name from public.teams where id = new.team_a_id);
  v_b text := (select name from public.teams where id = new.team_b_id);
begin
  perform public.notify_tournament_profiles(
    public.tournament_audience(new.tournament_id, new.division_id, array[new.team_a_id, new.team_b_id]),
    'Partido resuelto por WO',
    case when new.status = 'WO_A' then v_a || ' le ganó por WO a ' || v_b
         else v_b || ' le ganó por WO a ' || v_a end || '.',
    'tornear://tournament/match/' || new.id);
  return null;
end;
$$;
create trigger notify_tournament_wo
  after update of status on public.matches
  for each row when (new.tournament_id is not null and new.status in ('WO_A','WO_B') and new.status is distinct from old.status)
  execute function public.trg_notify_tournament_wo();

-- ── Sanciones ───────────────────────────────────────────────────────────────
-- Las automáticas se borran y se vuelven a insertar en cada recálculo: se avisa
-- una vez por jugador, partido y motivo. No usan el modo silencioso, porque un
-- resultado cargado dos días después igual suspende para la fecha que viene;
-- el tope es que el partido sea de los últimos 7 días.
create or replace function public.trg_notify_tournament_sanction()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_t       public.tournaments%rowtype;
  v_entry   uuid;
  v_team    text := (select name from public.teams where id = new.team_id);
  v_profile uuid;
  v_player  text;
  v_dates   text := new.matches || case when new.matches = 1 then ' fecha' else ' fechas' end;
  v_url     text;
  v_prev    text := coalesce(current_setting('tornear.silent_match_notifications', true), 'off');
begin
  select t.* into v_t from public.tournaments t
    join public.tournament_divisions d on d.tournament_id = t.id where d.id = new.division_id;
  if v_t.status in ('BORRADOR','CANCELADO') then return null; end if;
  if new.source = 'AUTO' then
    if not public.claim_tournament_notice(v_t.id, 'SANCION', new.player_id || ':' || new.source_match_id || ':' || new.reason) then
      return null;
    end if;
    if new.starts_at < now() - interval '7 days' then return null; end if;
  end if;

  select e.id into v_entry from public.tournament_entries e
   where e.division_id = new.division_id and e.team_id = new.team_id;
  v_url := 'tornear://tournament/team/' || v_entry;

  perform set_config('tornear.silent_match_notifications', 'off', true);
  if new.kind = 'SUSPENSION' then
    select tp.profile_id, public.short_player_name(tp.display_name) into v_profile, v_player
      from public.tournament_players tp where tp.id = new.player_id;
    perform public.notify_tournament_profiles(array[v_profile],
      '🟥 Te suspendieron ' || v_dates, 'En ' || v_t.name || '. Entrá a ver el detalle.', v_url);
    perform public.notify_tournament_profiles(array_remove(public.team_captain_ids(new.team_id), v_profile),
      '🟥 Suspendieron a ' || v_player, v_dates || ' en ' || v_t.name || '. Tenelo en cuenta para armar el equipo.', v_url);
  elsif new.kind = 'PUNTOS' then
    perform public.notify_tournament_profiles(public.team_captain_ids(new.team_id),
      '⚠️ Le sacaron ' || new.points || case when new.points = 1 then ' punto a ' else ' puntos a ' end || v_team,
      'En ' || v_t.name || '. Entrá a ver el detalle.', v_url);
  elsif new.kind = 'EXPULSION' then
    perform public.notify_tournament_profiles(public.team_captain_ids(new.team_id),
      '⚠️ Expulsaron a ' || v_team || ' del torneo', 'En ' || v_t.name || '. Entrá a ver el detalle.', v_url);
  end if;
  perform set_config('tornear.silent_match_notifications', v_prev, true);
  return null;
end;
$$;
create trigger notify_tournament_sanction
  after insert on public.tournament_sanctions
  for each row execute function public.trg_notify_tournament_sanction();

-- ── Plantel abierto o cerrado ───────────────────────────────────────────────
create or replace function public.trg_notify_roster_open()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  e record;
  v_name text;
begin
  select name into v_name from public.tournaments
   where id = new.tournament_id and status in ('INSCRIPCION','EN_CURSO');
  if v_name is null then return null; end if;
  for e in select en.id, en.team_id, t.name from public.tournament_entries en join public.teams t on t.id = en.team_id
            where en.division_id = new.id and en.status = 'ACEPTADO'
  loop
    perform public.notify_tournament_profiles(public.team_captain_ids(e.team_id),
      case when new.roster_open then '📋 Se abrió el plantel de ' else '🔒 Se cerró el plantel de ' end || e.name,
      case when new.roster_open then 'Ya podés sumar o sacar jugadores en ' || v_name || '.'
           else 'En ' || v_name || ', los cambios ahora los hace el organizador.' end,
      'tornear://tournament/team/' || e.id);
  end loop;
  return null;
end;
$$;
create trigger notify_roster_open
  after update of roster_open on public.tournament_divisions
  for each row when (new.roster_open is distinct from old.roster_open)
  execute function public.trg_notify_roster_open();

-- ── Pase a la llave ─────────────────────────────────────────────────────────
-- Solo si hubo una fase antes: en una eliminación directa entran todos. Quien
-- pasa directo ya figura en la ronda siguiente, y esa es la que se le avisa.
create or replace function public.notify_bracket_teams(p_stage_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_stage public.tournament_stages%rowtype;
  v_t     public.tournaments%rowtype;
  v_both  boolean;
  r       record;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id;
  if not exists (select 1 from public.tournament_stages s
                  where s.division_id = v_stage.division_id and s.position < v_stage.position) then
    return;
  end if;
  select t.* into v_t from public.tournaments t
    join public.tournament_divisions d on d.tournament_id = t.id where d.id = v_stage.division_id;
  v_both := exists (select 1 from public.tournament_bracket_slots
                     where stage_id = p_stage_id and bracket = 'PLATA' and coalesce(team_a_id, team_b_id) is not null);

  for r in
    select x.team_id, t.name, x.bracket,
           (select count(*)::int from public.tournament_bracket_slots s
             where s.stage_id = p_stage_id and s.bracket = x.bracket
               and s.round_number = x.round_number and not s.is_third_place) games
      from (select distinct on (u.team_id) u.team_id, s.bracket, s.round_number
              from public.tournament_bracket_slots s
              cross join lateral (values (s.team_a_id), (s.team_b_id)) u(team_id)
             where s.stage_id = p_stage_id and not s.is_third_place and u.team_id is not null
             order by u.team_id, s.round_number desc) x
      join public.teams t on t.id = x.team_id
  loop
    continue when not public.claim_tournament_notice(v_t.id, 'LLAVE', p_stage_id || ':' || r.team_id);
    perform public.notify_tournament_profiles(
      public.tournament_audience(v_t.id, v_stage.division_id, array[r.team_id]),
      '🔥 ¡' || r.name || ' está en '
        || case r.games when 1 then 'la final' when 2 then 'semifinales' else lower(public.bracket_round_name(r.games)) end
        || case when v_both and r.bracket = 'ORO' then ' de la Copa de Oro'
                when v_both and r.bracket = 'PLATA' then ' de la Copa de Plata' else '' end || '!',
      'Se armó la llave de ' || v_t.name || '. Entrá a ver el cruce.',
      'tornear://tournament/' || v_t.id);
  end loop;
end;
$$;

-- Igual que en 20261212100000, más el aviso del final.
create or replace function public.create_bracket(p_stage_id uuid, p_slots uuid[], p_plata uuid[] default null)
returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  v_stage public.tournament_stages%rowtype;
  v_div public.tournament_divisions%rowtype;
  v_all uuid[];
  v_n int := coalesce(array_length(p_slots, 1), 0);
  v_split boolean;
  v_split_after int;
  v_third boolean;
  v_main text;
  v_created int;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id for update;
  if v_stage.id is null or v_stage.kind <> 'LLAVE' then raise exception 'STAGE_NOT_FOUND'; end if;
  select * into v_div from public.tournament_divisions where id = v_stage.division_id;
  perform public.assert_tournament_staff(v_div.tournament_id, 'ADMINISTRADOR');

  v_split := coalesce(v_stage.config ->> 'split', '') = 'ORO_PLATA';
  v_split_after := coalesce((v_stage.config ->> 'split_after_round')::int, 1);
  v_third := coalesce((v_stage.config ->> 'third_place')::boolean, false);
  v_main := case when v_split then 'ORO' else 'PRINCIPAL' end;

  if v_n < 2 or not public.is_power_of_two(v_n) then raise exception 'INVALID_BRACKET_SIZE'; end if;
  if p_plata is not null and (array_length(p_plata, 1) < 2 or not public.is_power_of_two(array_length(p_plata, 1))) then
    raise exception 'INVALID_BRACKET_SIZE';
  end if;
  if v_split and (array_position(p_slots, null) is not null or array_position(p_plata, null) is not null) then
    raise exception 'SPLIT_NEEDS_FULL_BRACKET';
  end if;
  if v_split and v_split_after >= round(log(2, v_n::numeric)) then raise exception 'INVALID_SPLIT_ROUND'; end if;

  v_all := array(select x from unnest(p_slots || coalesce(p_plata, '{}')) x where x is not null);
  if (select count(distinct x) from unnest(v_all) x) <> array_length(v_all, 1) then
    raise exception 'DUPLICATE_TEAM';
  end if;
  if (select count(*) from public.tournament_entries e
       where e.division_id = v_div.id and e.status = 'ACEPTADO' and e.team_id = any(v_all)) <> array_length(v_all, 1) then
    raise exception 'TEAM_NOT_IN_DIVISION';
  end if;

  if exists (select 1 from public.matches m
               join public.tournament_rounds r on r.id = m.round_id
               join public.tournament_stages s on s.id = r.stage_id
              where s.division_id = v_div.id and s.kind = 'LIGA' and s.position < v_stage.position
                and m.status not in ('FINALIZADO','WO_A','WO_B','CANCELADO')) then
    raise exception 'STAGE_NOT_FINISHED';
  end if;

  -- Borrar la llave anterior, si no tiene resultados.
  if exists (select 1 from public.matches m join public.tournament_rounds r on r.id = m.round_id
              where r.stage_id = p_stage_id and m.status in ('FINALIZADO','WO_A','WO_B','EN_DISPUTA')) then
    raise exception 'BRACKET_HAS_RESULTS';
  end if;
  delete from public.matches m using public.tournament_rounds r
   where r.id = m.round_id and r.stage_id = p_stage_id;
  delete from public.tournament_bracket_slots where stage_id = p_stage_id;
  delete from public.tournament_rounds where stage_id = p_stage_id;

  perform public.bracket_build_skeleton(p_stage_id, v_main, v_n, v_third);
  v_created := public.bracket_seed_first_round(p_stage_id, v_main, p_slots);

  if v_split then
    if v_split_after = 0 then
      if p_plata is null then raise exception 'PLATA_REQUIRED'; end if;
      perform public.bracket_build_skeleton(p_stage_id, 'PLATA', array_length(p_plata, 1), v_third);
      v_created := v_created + public.bracket_seed_first_round(p_stage_id, 'PLATA', p_plata);
    else
      -- La Plata se llena con los que pierden en la ronda split_after_round.
      perform public.bracket_build_skeleton(p_stage_id, 'PLATA', v_n / (2 ^ v_split_after)::int, v_third);
    end if;
  end if;

  perform public.notify_bracket_teams(p_stage_id);
  return v_created;
end;
$$;

revoke all on function
  public.claim_tournament_notice(uuid, text, text),
  public.tournament_audience(uuid, uuid, uuid[]),
  public.notify_bracket_teams(uuid),
  public.trg_notify_tournament_status(),
  public.trg_notify_tournament_wo(),
  public.trg_notify_tournament_sanction(),
  public.trg_notify_roster_open()
from public, anon, authenticated;

-- ── Ver las sanciones de un equipo ──────────────────────────────────────────
-- El aviso lleva a la ficha del equipo: ahí la ven el staff, los integrantes y
-- los jugadores del plantel. Para el resto vuelve vacía. Los nombres siguen la
-- regla del módulo: completos solo para el staff y el capitán.
create or replace function public.get_entry_sanctions(p_entry_id uuid)
returns table (
  id uuid, kind text, player_id uuid, player_name text,
  matches int, served int, remaining int, points int, reason text)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_e public.tournament_entries%rowtype;
  v_t uuid := public.entry_tournament(p_entry_id);
begin
  select * into v_e from public.tournament_entries en where en.id = p_entry_id;
  if v_e.id is null then raise exception 'ENTRY_NOT_FOUND'; end if;
  perform public.assert_view_tournament(v_t);
  if public.tournament_role(v_t) is null
     and not exists (select 1 from public.team_members m
                      where m.team_id = v_e.team_id and m.profile_id = public.current_profile_id())
     and not exists (select 1 from public.tournament_players tp
                      where tp.entry_id = p_entry_id and tp.profile_id = public.current_profile_id()) then
    return;
  end if;
  return query
    select s.id, s.kind, s.player_id,
           case when tp.profile_id is not null or public.can_see_player_names(v_t, v_e.team_id)
                then tp.display_name else public.short_player_name(tp.display_name) end,
           s.matches::int, case when s.kind = 'SUSPENSION' then least(s.matches, public.sanction_served(s)) end,
           case when s.kind = 'SUSPENSION' then greatest(0, s.matches - public.sanction_served(s)) end,
           s.points::int, s.reason
      from public.tournament_sanctions s
      left join public.tournament_players tp on tp.id = s.player_id
     where s.division_id = v_e.division_id and s.team_id = v_e.team_id
     order by s.starts_at desc, s.created_at desc;
end;
$$;
revoke all on function public.get_entry_sanctions(uuid) from public, anon;
grant execute on function public.get_entry_sanctions(uuid) to authenticated;

-- Le devolvía a cualquiera el nombre completo de los jugadores sin cuenta y el
-- motivo. Ahora sigue la regla del resto del módulo (nombre e inicial).
create or replace function public.get_division_sanctions(p_division_id uuid)
returns table (
  id uuid, kind text, source text, team_id uuid, team_name text, player_id uuid, player_name text,
  matches int, served int, remaining int, points int, reason text, source_match_id uuid, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_t uuid := public.division_tournament(p_division_id);
begin
  perform public.assert_view_tournament(v_t);
  return query
    select s.id, s.kind, s.source, s.team_id, t.name, s.player_id,
           case when tp.profile_id is not null or public.can_see_player_names(v_t, s.team_id)
                then tp.display_name else public.short_player_name(tp.display_name) end,
           s.matches::int, case when s.kind = 'SUSPENSION' then least(s.matches, public.sanction_served(s)) end,
           case when s.kind = 'SUSPENSION' then greatest(0, s.matches - public.sanction_served(s)) end,
           s.points::int,
           case when public.can_see_player_names(v_t, s.team_id) then s.reason end,
           s.source_match_id, s.created_at
      from public.tournament_sanctions s
      join public.teams t on t.id = s.team_id
      left join public.tournament_players tp on tp.id = s.player_id
     where s.division_id = p_division_id
     order by s.starts_at desc, s.created_at desc;
end;
$$;
