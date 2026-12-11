-- ============================================================
-- Torneos, etapa 2 — resultados en la llave: penales y avance
-- ============================================================
-- En un partido de una fase LLAVE, el empate (sin WO) se define por penales:
-- hacen falta los dos números y distintos (PENALTIES_REQUIRED). En una fase de
-- liga los penales se ignoran.
--
-- Al cerrar un partido de la llave:
--   · el ganador pasa al casillero ceil(slot/2) de la ronda siguiente
--     (lado A si el casillero es impar);
--   · si es la ronda split_after_round de la Copa de Oro, el perdedor pasa a
--     la ronda 1 de la Copa de Plata con la misma regla;
--   · si es la semifinal y hay tercer puesto, el perdedor va a ese casillero.
-- Cuando un casillero tiene los dos equipos se crea su partido.
-- Corregir vuelve a ubicar a los equipos: si el que pasa es el mismo no se toca
-- nada; si cambia, se cambia en el partido siguiente (conserva horario y cancha)
-- o, si ese partido ya se jugó → BRACKET_LOCKED. Anular saca a los equipos que
-- había hecho avanzar (y borra el partido siguiente si no se jugó).
-- ============================================================

-- ── Dónde va cada uno ──────────────────────────────────────────────────────

-- Los casilleros a los que un partido manda equipos: (slot_id, lado A?, 'W' ganador | 'L' perdedor).
create or replace function public.bracket_targets(p_match_id uuid)
returns table (slot_id uuid, side_a boolean, who text)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_slot public.tournament_bracket_slots%rowtype;
  v_last int;
  v_split_after int;
  v_split boolean;
begin
  select * into v_slot from public.tournament_bracket_slots where match_id = p_match_id;
  if v_slot.id is null or v_slot.is_third_place then return; end if;

  select max(round_number) into v_last from public.tournament_bracket_slots
   where stage_id = v_slot.stage_id and bracket = v_slot.bracket and not is_third_place;
  select coalesce(config ->> 'split', '') = 'ORO_PLATA', coalesce((config ->> 'split_after_round')::int, 1)
    into v_split, v_split_after
    from public.tournament_stages where id = v_slot.stage_id;

  if v_slot.round_number < v_last then
    return query select s.id, v_slot.slot % 2 = 1, 'W'::text from public.tournament_bracket_slots s
      where s.stage_id = v_slot.stage_id and s.bracket = v_slot.bracket
        and s.round_number = v_slot.round_number + 1 and s.slot = (v_slot.slot + 1) / 2 and not s.is_third_place;
  end if;

  if v_split and v_split_after >= 1 and v_slot.bracket = 'ORO' and v_slot.round_number = v_split_after then
    return query select s.id, v_slot.slot % 2 = 1, 'L'::text from public.tournament_bracket_slots s
      where s.stage_id = v_slot.stage_id and s.bracket = 'PLATA'
        and s.round_number = 1 and s.slot = (v_slot.slot + 1) / 2 and not s.is_third_place;
  end if;

  if v_slot.round_number = v_last - 1 then
    return query select s.id, v_slot.slot % 2 = 1, 'L'::text from public.tournament_bracket_slots s
      where s.stage_id = v_slot.stage_id and s.bracket = v_slot.bracket and s.is_third_place;
  end if;
end;
$$;

-- Ubica al ganador (y al perdedor, si va a Plata o al tercer puesto). Si el
-- partido siguiente ya existe y no se jugó, le cambia el equipo ahí mismo (así
-- conserva horario y cancha); si ya se jugó y el equipo cambia → BRACKET_LOCKED.
create or replace function public.advance_bracket(p_match_id uuid, p_winner uuid, p_loser uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  t record;
  v_slot public.tournament_bracket_slots%rowtype;
  v_team uuid;
begin
  for t in select * from public.bracket_targets(p_match_id) loop
    v_team := case t.who when 'W' then p_winner else p_loser end;
    select * into v_slot from public.tournament_bracket_slots where id = t.slot_id for update;
    if (case when t.side_a then v_slot.team_a_id else v_slot.team_b_id end) is not distinct from v_team then
      continue;
    end if;
    if v_slot.match_id is not null then
      if public.match_has_result(v_slot.match_id) then raise exception 'BRACKET_LOCKED'; end if;
      if t.side_a then
        update public.matches set team_a_id = v_team where id = v_slot.match_id;
      else
        update public.matches set team_b_id = v_team where id = v_slot.match_id;
      end if;
    end if;
    if t.side_a then
      update public.tournament_bracket_slots set team_a_id = v_team where id = t.slot_id;
    else
      update public.tournament_bracket_slots set team_b_id = v_team where id = t.slot_id;
    end if;
    perform public.bracket_make_match(t.slot_id);
  end loop;
end;
$$;

create or replace function public.revert_bracket_advance(p_match_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  t record;
  v_next uuid;
begin
  for t in select * from public.bracket_targets(p_match_id) loop
    select match_id into v_next from public.tournament_bracket_slots where id = t.slot_id for update;
    if v_next is not null then
      if exists (select 1 from public.matches m where m.id = v_next
                   and m.status in ('FINALIZADO','WO_A','WO_B','EN_DISPUTA')) then
        raise exception 'BRACKET_LOCKED';
      end if;
      update public.tournament_bracket_slots set match_id = null where id = t.slot_id;
      delete from public.matches where id = v_next;
    end if;
    if t.side_a then
      update public.tournament_bracket_slots set team_a_id = null where id = t.slot_id;
    else
      update public.tournament_bracket_slots set team_b_id = null where id = t.slot_id;
    end if;
  end loop;
end;
$$;

-- Valida los penales y devuelve si el partido es de una fase LLAVE.
create or replace function public.check_bracket_penalties(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_wo text, p_pen_a int, p_pen_b int)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_is_bracket boolean;
begin
  select coalesce(bool_or(s.kind = 'LLAVE'), false) into v_is_bracket
    from public.matches m
    join public.tournament_rounds r on r.id = m.round_id
    join public.tournament_stages s on s.id = r.stage_id
   where m.id = p_match_id;
  if v_is_bracket and p_wo is null and p_goals_a = p_goals_b
     and (p_pen_a is null or p_pen_b is null or p_pen_a = p_pen_b or p_pen_a < 0 or p_pen_b < 0) then
    raise exception 'PENALTIES_REQUIRED';
  end if;
  return v_is_bracket;
end;
$$;

-- Guarda los penales (solo si hacen falta) y hace avanzar la llave.
create or replace function public.close_bracket_match(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_wo text, p_pen_a int, p_pen_b int)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
  v_tie boolean := p_wo is null and p_goals_a = p_goals_b;
  v_a_wins boolean;
begin
  update public.matches
     set penalties_a = case when v_tie then p_pen_a end,
         penalties_b = case when v_tie then p_pen_b end
   where id = p_match_id
  returning * into v_m;
  v_a_wins := case
    when p_wo = 'A' then true
    when p_wo = 'B' then false
    when p_goals_a <> p_goals_b then p_goals_a > p_goals_b
    else p_pen_a > p_pen_b end;
  perform public.advance_bracket(p_match_id,
    case when v_a_wins then v_m.team_a_id else v_m.team_b_id end,
    case when v_a_wins then v_m.team_b_id else v_m.team_a_id end);
end;
$$;

-- ── Cargar, corregir y anular (reemplazan las de 5 parámetros) ────────────

drop function public.submit_tournament_result(uuid, int, int, jsonb, text);
drop function public.correct_tournament_result(uuid, int, int, jsonb, text);

create or replace function public.submit_tournament_result(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb default '[]'::jsonb, p_wo text default null,
  p_penalties_a int default null, p_penalties_b int default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
  v_silent boolean;
  v_bracket boolean;
begin
  select * into v_m from public.matches where id = p_match_id;
  perform public.assert_can_load_result(v_m);
  if v_m.status in ('FINALIZADO','WO_A','WO_B','EN_DISPUTA') then raise exception 'ALREADY_FINISHED'; end if;
  if v_m.status = 'CANCELADO' then raise exception 'MATCH_CANCELLED'; end if;
  v_bracket := public.check_bracket_penalties(p_match_id, p_goals_a, p_goals_b, p_wo, p_penalties_a, p_penalties_b);

  v_silent := coalesce(v_m.scheduled_at, now()) < now() - interval '24 hours';
  if v_silent then perform set_config('tornear.silent_match_notifications', 'on', true); end if;

  perform public.apply_tournament_result(p_match_id, p_goals_a, p_goals_b, p_events, p_wo);
  if v_bracket then
    perform public.close_bracket_match(p_match_id, p_goals_a, p_goals_b, p_wo, p_penalties_a, p_penalties_b);
  end if;

  insert into public.tournament_result_log (match_id, action, payload, actor)
  values (p_match_id, 'CARGA', jsonb_build_object('goals_a', p_goals_a, 'goals_b', p_goals_b, 'wo', p_wo, 'events', p_events,
            'penalties_a', p_penalties_a, 'penalties_b', p_penalties_b),
          public.current_profile_id());
  perform set_config('tornear.silent_match_notifications', 'off', true);
end;
$$;

create or replace function public.correct_tournament_result(
  p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb default '[]'::jsonb, p_wo text default null,
  p_penalties_a int default null, p_penalties_b int default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
  v_bracket boolean;
begin
  select * into v_m from public.matches where id = p_match_id;
  perform public.assert_can_load_result(v_m);
  if v_m.status not in ('FINALIZADO','WO_A','WO_B') then raise exception 'NOT_FINISHED'; end if;
  v_bracket := public.check_bracket_penalties(p_match_id, p_goals_a, p_goals_b, p_wo, p_penalties_a, p_penalties_b);

  perform set_config('tornear.silent_match_notifications', 'on', true);
  -- La llave no se deshace: close_bracket_match vuelve a ubicar a los equipos y
  -- solo cambia lo que cambió (BRACKET_LOCKED si la ronda siguiente ya se jugó).
  perform public.revert_tournament_match(p_match_id);
  perform public.apply_tournament_result(p_match_id, p_goals_a, p_goals_b, p_events, p_wo);
  if v_bracket then
    perform public.close_bracket_match(p_match_id, p_goals_a, p_goals_b, p_wo, p_penalties_a, p_penalties_b);
  end if;
  perform set_config('tornear.silent_match_notifications', 'off', true);

  insert into public.tournament_result_log (match_id, action, payload, actor)
  values (p_match_id, 'CORRECCION', jsonb_build_object('goals_a', p_goals_a, 'goals_b', p_goals_b, 'wo', p_wo, 'events', p_events,
            'penalties_a', p_penalties_a, 'penalties_b', p_penalties_b),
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
  if v_m.status in ('FINALIZADO','WO_A','WO_B') then perform public.revert_bracket_advance(p_match_id); end if;
  perform public.revert_tournament_match(p_match_id);
  update public.matches set status = 'CANCELADO', penalties_a = null, penalties_b = null where id = p_match_id;
  perform set_config('tornear.silent_match_notifications', 'off', true);

  insert into public.tournament_result_log (match_id, action, payload, actor)
  values (p_match_id, 'ANULACION', jsonb_build_object('reason', p_reason), public.current_profile_id());
end;
$$;

revoke all on function
  public.bracket_targets(uuid),
  public.advance_bracket(uuid, uuid, uuid),
  public.revert_bracket_advance(uuid),
  public.check_bracket_penalties(uuid, int, int, text, int, int),
  public.close_bracket_match(uuid, int, int, text, int, int)
from public, anon, authenticated;
revoke all on function
  public.submit_tournament_result(uuid, int, int, jsonb, text, int, int),
  public.correct_tournament_result(uuid, int, int, jsonb, text, int, int)
from public, anon;
grant execute on function
  public.submit_tournament_result(uuid, int, int, jsonb, text, int, int),
  public.correct_tournament_result(uuid, int, int, jsonb, text, int, int)
to authenticated;
