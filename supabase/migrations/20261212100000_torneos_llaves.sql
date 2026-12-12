-- ============================================================
-- Torneos, etapa 2 — armar la llave
-- ============================================================
-- La llave se guarda como casilleros (tournament_bracket_slots): uno por
-- partido de cada ronda, con los dos equipos cuando ya se conocen. El partido
-- (matches) se crea recién cuando el casillero tiene sus dos equipos, porque
-- matches.team_a_id / team_b_id son obligatorios.
--
-- Llaves: PRINCIPAL (sin división), u ORO y PLATA cuando la fase se parte.
-- Las rondas de la llave usan group_label = null (PRINCIPAL) u 'ORO'/'PLATA'.
-- El tercer puesto es un casillero aparte (is_third_place) en la ronda de la
-- final; su partido va en una ronda propia «Tercer puesto» (número final + 1).
--
-- Opciones en tournament_stages.config:
--   third_place boolean (default false)
--   split 'ORO_PLATA' (o ausente)
--   split_after_round smallint (default 1 si hay split): los que pierden en esa
--     ronda pasan a la Copa de Plata; 0 = Oro y Plata salen directo de las zonas
--   plata_per_group smallint (solo con split_after_round = 0)
-- ============================================================

alter table public.matches
  add column penalties_a smallint check (penalties_a is null or penalties_a >= 0),
  add column penalties_b smallint check (penalties_b is null or penalties_b >= 0);

create table public.tournament_bracket_slots (
  id             uuid primary key default gen_random_uuid(),
  stage_id       uuid not null references public.tournament_stages(id) on delete cascade,
  bracket        text not null default 'PRINCIPAL' check (bracket in ('PRINCIPAL','ORO','PLATA')),
  round_number   smallint not null check (round_number >= 1),
  slot           smallint not null check (slot >= 1),
  is_third_place boolean not null default false,
  team_a_id      uuid references public.teams(id) on delete set null,
  team_b_id      uuid references public.teams(id) on delete set null,
  label_a        text,
  label_b        text,
  match_id       uuid references public.matches(id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (stage_id, bracket, round_number, slot, is_third_place)
);
create index tournament_bracket_slots_match_idx on public.tournament_bracket_slots (match_id);
alter table public.tournament_bracket_slots enable row level security;
-- Sin políticas: se lee y se escribe solo por funciones.

-- ── Ayudas puras ────────────────────────────────────────────────────────────

create or replace function public.bracket_round_name(p_matches int)
returns text
language sql immutable
set search_path = ''
as $$
  select case p_matches
    when 1 then 'Final'
    when 2 then 'Semifinal'
    when 4 then 'Cuartos'
    when 8 then 'Octavos'
    else (p_matches * 2)::text || 'avos'
  end;
$$;

-- Orden estándar de cabezas de serie: el 1 y el 2 solo se cruzan en la final.
create or replace function public.bracket_seed_positions(p_size int)
returns int[]
language plpgsql immutable
set search_path = ''
as $$
declare
  v_cur int[] := array[1];
  v_next int[];
  x int;
begin
  while coalesce(array_length(v_cur, 1), 0) < p_size loop
    v_next := '{}';
    foreach x in array v_cur loop
      v_next := v_next || x || (2 * array_length(v_cur, 1) + 1 - x);
    end loop;
    v_cur := v_next;
  end loop;
  return v_cur;
end;
$$;

create or replace function public.is_power_of_two(p_n int)
returns boolean
language sql immutable
set search_path = ''
as $$ select p_n >= 1 and (p_n & (p_n - 1)) = 0 $$;

-- ── Proponer ────────────────────────────────────────────────────────────────

-- Devuelve la llave sugerida en orden de cuadro:
--   {"size": n, "slots": [{team_id, team_name, label} | null, ...], "plata": [...]?,
--    "third_place": bool, "split": bool, "split_after_round": n}
-- Funciona aunque la fase anterior no haya terminado (propuesta provisoria).
create or replace function public.propose_bracket(p_stage_id uuid)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_stage public.tournament_stages%rowtype;
  v_div public.tournament_divisions%rowtype;
  v_prev public.tournament_stages%rowtype;
  v_seeds jsonb := '[]'::jsonb;
  v_plata_seeds jsonb := '[]'::jsonb;
  v_split boolean;
  v_split_after int;
  v_plata_per int;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id;
  if v_stage.id is null or v_stage.kind <> 'LLAVE' then raise exception 'STAGE_NOT_FOUND'; end if;
  select * into v_div from public.tournament_divisions where id = v_stage.division_id;
  perform public.assert_tournament_staff(v_div.tournament_id, 'ADMINISTRADOR');

  v_split := coalesce(v_stage.config ->> 'split', '') = 'ORO_PLATA';
  v_split_after := coalesce((v_stage.config ->> 'split_after_round')::int, 1);
  v_plata_per := coalesce((v_stage.config ->> 'plata_per_group')::int, 0);

  select * into v_prev from public.tournament_stages
   where division_id = v_stage.division_id and kind = 'LIGA' and position < v_stage.position
   order by position desc limit 1;

  if v_prev.id is not null then
    if v_prev.qualify_per_group is null then raise exception 'QUALIFY_NOT_SET'; end if;
    select coalesce(jsonb_agg(jsonb_build_object(
             'team_id', s.team_id, 'team_name', s.team_name,
             'label', s.position || '.º' || coalesce(' ' || s.group_label, ''))
             order by s.position, s.group_label nulls first), '[]'::jsonb)
      into v_seeds
      from public.get_division_standings(v_stage.division_id) s
     where s.position <= v_prev.qualify_per_group;
    if v_split and v_split_after = 0 and v_plata_per > 0 then
      select coalesce(jsonb_agg(jsonb_build_object(
               'team_id', s.team_id, 'team_name', s.team_name,
               'label', s.position || '.º' || coalesce(' ' || s.group_label, ''))
               order by s.position, s.group_label nulls first), '[]'::jsonb)
        into v_plata_seeds
        from public.get_division_standings(v_stage.division_id) s
       where s.position > v_prev.qualify_per_group
         and s.position <= v_prev.qualify_per_group + v_plata_per;
    end if;
  else
    select coalesce(jsonb_agg(jsonb_build_object(
             'team_id', x.team_id, 'team_name', x.name, 'label', 'Cabeza de serie ' || x.rn)
             order by x.rn), '[]'::jsonb)
      into v_seeds
      from (select e.team_id, t.name,
                   row_number() over (order by e.seed nulls last,
                     coalesce(tr.elo_score, t.elo_rating) desc, t.name) rn
              from public.tournament_entries e
              join public.teams t on t.id = e.team_id
              left join public.team_rankings tr on tr.team_id = t.id and tr.format = v_div.format
             where e.division_id = v_div.id and e.status = 'ACEPTADO') x;
  end if;

  if jsonb_array_length(v_seeds) < 2 then raise exception 'NOT_ENOUGH_TEAMS'; end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'third_place', coalesce((v_stage.config ->> 'third_place')::boolean, false),
    'split', v_split,
    'split_after_round', v_split_after,
    'size', public.bracket_layout_size(jsonb_array_length(v_seeds)),
    'slots', public.bracket_layout(v_seeds),
    'plata', case when jsonb_array_length(v_plata_seeds) >= 2 then public.bracket_layout(v_plata_seeds) end));
end;
$$;

create or replace function public.bracket_layout_size(p_n int)
returns int
language sql immutable
set search_path = ''
as $$ select (2 ^ ceil(log(2, greatest(p_n, 2)::numeric)))::int $$;

-- Ubica los sembrados (en orden) en el cuadro; los huecos quedan null (pasa directo).
create or replace function public.bracket_layout(p_seeds jsonb)
returns jsonb
language sql immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(p_seeds -> (pos - 1) order by o), '[]'::jsonb)
    from unnest(public.bracket_seed_positions(
           public.bracket_layout_size(jsonb_array_length(p_seeds)))) with ordinality u(pos, o);
$$;

-- ── Armar ───────────────────────────────────────────────────────────────────

-- Crea el partido de un casillero si ya tiene los dos equipos y no lo tiene.
create or replace function public.bracket_make_match(p_slot_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_slot public.tournament_bracket_slots%rowtype;
  v_div public.tournament_divisions%rowtype;
  v_round_id uuid;
  v_last int;
  v_id uuid;
begin
  select * into v_slot from public.tournament_bracket_slots where id = p_slot_id for update;
  if v_slot.match_id is not null or v_slot.team_a_id is null or v_slot.team_b_id is null then
    return v_slot.match_id;
  end if;
  select d.* into v_div from public.tournament_stages s
    join public.tournament_divisions d on d.id = s.division_id where s.id = v_slot.stage_id;

  if v_slot.is_third_place then
    select max(number) into v_last from public.tournament_rounds r
     where r.stage_id = v_slot.stage_id
       and coalesce(r.group_label, 'PRINCIPAL') = v_slot.bracket;
  else
    v_last := v_slot.round_number;
  end if;
  select id into v_round_id from public.tournament_rounds r
   where r.stage_id = v_slot.stage_id and r.number = v_last
     and coalesce(r.group_label, 'PRINCIPAL') = v_slot.bracket;

  insert into public.matches
    (team_a_id, team_b_id, season_id, status, match_type, format,
     tournament_id, division_id, round_id)
  values (v_slot.team_a_id, v_slot.team_b_id, (select id from public.seasons where is_active limit 1),
          'PENDIENTE',
          case when v_div.counts_for_ranking then 'RANKING'::public.match_type else 'AMISTOSO'::public.match_type end,
          v_div.format, v_div.tournament_id, v_div.id, v_round_id)
  returning id into v_id;
  update public.tournament_bracket_slots set match_id = v_id where id = p_slot_id;
  return v_id;
end;
$$;

-- Crea los casilleros y las rondas de una llave de p_size equipos.
create or replace function public.bracket_build_skeleton(p_stage_id uuid, p_bracket text, p_size int, p_third boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rounds int := round(log(2, p_size::numeric))::int;
  v_label text := nullif(p_bracket, 'PRINCIPAL');
begin
  for r in 1..v_rounds loop
    insert into public.tournament_rounds (stage_id, number, name, group_label)
    values (p_stage_id, r, public.bracket_round_name(p_size / (2 ^ r)::int), v_label);
    insert into public.tournament_bracket_slots (stage_id, bracket, round_number, slot)
    select p_stage_id, p_bracket, r, g from generate_series(1, p_size / (2 ^ r)::int) g;
  end loop;
  if p_third and v_rounds >= 2 then
    insert into public.tournament_rounds (stage_id, number, name, group_label)
    values (p_stage_id, v_rounds + 1, 'Tercer puesto', v_label);
    insert into public.tournament_bracket_slots (stage_id, bracket, round_number, slot, is_third_place)
    values (p_stage_id, p_bracket, v_rounds, 1, true);
  end if;
end;
$$;

-- Ubica los equipos de la primera ronda, crea sus partidos y hace pasar a los
-- que no tienen rival. Devuelve la cantidad de partidos creados.
create or replace function public.bracket_seed_first_round(p_stage_id uuid, p_bracket text, p_teams uuid[])
returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  v_n int := array_length(p_teams, 1);
  v_created int := 0;
  v_a uuid; v_b uuid; v_slot uuid;
begin
  for k in 1..(v_n / 2) loop
    v_a := p_teams[2 * k - 1];
    v_b := p_teams[2 * k];
    if v_a is null and v_b is null then raise exception 'INVALID_BRACKET_SIZE'; end if;
    update public.tournament_bracket_slots set team_a_id = v_a, team_b_id = v_b
     where stage_id = p_stage_id and bracket = p_bracket and round_number = 1 and slot = k
       and not is_third_place
    returning id into v_slot;
    if v_a is not null and v_b is not null then
      perform public.bracket_make_match(v_slot);
      v_created := v_created + 1;
    elsif v_n > 2 then
      -- Pasa directo: queda ubicado en la ronda 2.
      if k % 2 = 1 then
        update public.tournament_bracket_slots set team_a_id = coalesce(v_a, v_b)
         where stage_id = p_stage_id and bracket = p_bracket and round_number = 2
           and slot = (k + 1) / 2 and not is_third_place;
      else
        update public.tournament_bracket_slots set team_b_id = coalesce(v_a, v_b)
         where stage_id = p_stage_id and bracket = p_bracket and round_number = 2
           and slot = (k + 1) / 2 and not is_third_place;
      end if;
    end if;
  end loop;
  -- Si dos que pasan directo quedaron cruzados en la ronda 2, ese partido ya existe.
  perform public.bracket_make_match(s.id) from public.tournament_bracket_slots s
   where s.stage_id = p_stage_id and s.bracket = p_bracket and s.round_number = 2 and s.match_id is null
     and s.team_a_id is not null and s.team_b_id is not null;
  return v_created;
end;
$$;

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

  return v_created;
end;
$$;

create or replace function public.update_bracket_options(p_stage_id uuid, p_third_place boolean, p_split_after_round smallint default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_stage public.tournament_stages%rowtype;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id;
  if v_stage.id is null or v_stage.kind <> 'LLAVE' then raise exception 'STAGE_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(
    (select tournament_id from public.tournament_divisions where id = v_stage.division_id), 'ADMINISTRADOR');
  if p_split_after_round is not null and p_split_after_round < 0 then raise exception 'INVALID_SPLIT_ROUND'; end if;
  update public.tournament_stages
     set config = coalesce(config, '{}'::jsonb)
                  || jsonb_build_object('third_place', coalesce(p_third_place, false))
                  || case when p_split_after_round is not null and config ->> 'split' = 'ORO_PLATA'
                          then jsonb_build_object('split_after_round', p_split_after_round) else '{}'::jsonb end
   where id = p_stage_id;
end;
$$;

-- Permisos: solo las funciones públicas de la app.
revoke all on function public.bracket_make_match(uuid) from public, anon, authenticated;
revoke all on function public.bracket_build_skeleton(uuid, text, int, boolean) from public, anon, authenticated;
revoke all on function public.bracket_seed_first_round(uuid, text, uuid[]) from public, anon, authenticated;
revoke all on function public.propose_bracket(uuid) from public, anon;
revoke all on function public.create_bracket(uuid, uuid[], uuid[]) from public, anon;
revoke all on function public.update_bracket_options(uuid, boolean, smallint) from public, anon;
grant execute on function public.propose_bracket(uuid) to authenticated;
grant execute on function public.create_bracket(uuid, uuid[], uuid[]) to authenticated;
grant execute on function public.update_bracket_options(uuid, boolean, smallint) to authenticated;
