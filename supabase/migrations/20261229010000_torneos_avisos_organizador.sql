-- Avisos al organizador antes de decisiones importantes (P3-68).
-- 1. Equipos iguales en todos los criterios: la tabla lo marca y el organizador elige el orden.
-- 2. La llave recuerda la tabla con la que se armó: si cambia, se avisa.
-- 3. Qué falta antes de terminar un torneo.

create table public.tournament_tiebreaks (
  id uuid primary key default gen_random_uuid(),
  division_id uuid not null references public.tournament_divisions(id) on delete cascade,
  -- En el orden elegido. Vale solo mientras sean exactamente estos los empatados.
  team_ids uuid[] not null check (cardinality(team_ids) > 1),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index tournament_tiebreaks_division_idx on public.tournament_tiebreaks (division_id);
create index tournament_tiebreaks_created_by_idx on public.tournament_tiebreaks (created_by);
alter table public.tournament_tiebreaks enable row level security;
revoke all on public.tournament_tiebreaks from anon, authenticated;
comment on table public.tournament_tiebreaks is 'Orden elegido por el organizador entre equipos iguales en todos los criterios. Solo por set_division_tiebreak.';

alter table public.tournament_stages add column seeded_from jsonb;
comment on column public.tournament_stages.seeded_from is 'LLAVE: puestos de la tabla con los que se armó.';

-- Cambia lo que devuelve: hay que recrearla. Los clientes viejos ignoran las columnas nuevas.
drop function public.get_division_standings(uuid);
create function public.get_division_standings(p_division_id uuid)
 RETURNS TABLE(group_label text, "position" integer, team_id uuid, team_name text, shield_url text, played integer, won integer, drawn integer, lost integer, goals_for integer, goals_against integer, goal_diff integer, points integer, fair_play integer, tie_from integer, tie_resolved boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_div public.tournament_divisions%rowtype;
  v_order text := '';
  v_key text;
  -- El empate sin definir recién importa cuando no queda nada por jugar en la tabla.
  v_done boolean;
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
  v_done := not exists (
    select 1 from public.matches m
      join public.tournament_rounds r on r.id = m.round_id
      join public.tournament_stages s on s.id = r.stage_id and s.kind = 'LIGA'
     where m.division_id = p_division_id and m.status not in ('FINALIZADO','WO_A','WO_B','CANCELADO'));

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
       where r.points = p.points and r.grp = p.grp
       group by p.team_id),
    fp as (
      select ev.team_id, sum(case ev.kind when 'AMARILLA' then ev.quantity when 'ROJA' then 3 * ev.quantity else 0 end)::int fair_play
        from public.tournament_match_events ev
        join public.matches m on m.id = ev.match_id
       where m.division_id = %1$L
       group by ev.team_id),
    b as (
      select p.*, coalesce(h.h2h, 0) h2h, coalesce(f.fair_play, 0) fair_play
        from pts p left join h2h h on h.team_id = p.team_id left join fp f on f.team_id = p.team_id),
    ranked as (
      select b.*, (rank() over (partition by b.grp order by b.points desc %5$s))::int rk from b),
    ties as (
      -- Iguales en todos los criterios, con lo que haya elegido el organizador.
      select k.grp, k.rk, k.n, d.team_ids
        from (select x.grp, x.rk, count(*) n, array_agg(x.team_id) ids, bool_and(x.played > 0) played
                from ranked x group by x.grp, x.rk) k
        left join lateral (
          select tb.team_ids from public.tournament_tiebreaks tb
           where tb.division_id = %1$L and tb.team_ids @> k.ids and tb.team_ids <@ k.ids
           limit 1) d on k.n > 1
       where k.n > 1 and k.played and %6$L::boolean)
    select nullif(z.grp, ''),
           -- Sin elección, por nombre: el orden no cambia solo.
           (row_number() over (partition by z.grp order by z.rk, array_position(t.team_ids, z.team_id), z.name, z.team_id))::int,
           z.team_id, z.name, z.shield_url, z.played, z.won, z.drawn, z.lost, z.gf, z.gc,
           z.goal_diff::int, z.points::int, z.fair_play,
           t.rk, t.rk is not null and t.team_ids is not null
      from ranked z
      left join ties t on t.grp = z.grp and t.rk = z.rk
     order by z.grp, 2
  $q$, p_division_id, v_div.points_win, v_div.points_draw, v_div.points_loss, v_order, v_done);
end;
$function$;
revoke all on function public.get_division_standings(uuid) from public, anon;
grant execute on function public.get_division_standings(uuid) to authenticated, service_role;

create function public.bracket_seed_snapshot(p_stage_id uuid, p_limit integer)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $function$
declare
  v_stage public.tournament_stages%rowtype;
  v_prev public.tournament_stages%rowtype;
  v_limit int;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id;
  select * into v_prev from public.tournament_stages
   where division_id = v_stage.division_id and kind = 'LIGA' and position < v_stage.position
   order by position desc limit 1;
  if v_prev.id is null then return null; end if;
  v_limit := coalesce(p_limit, v_prev.qualify_per_group + case
    when v_stage.config ->> 'split' = 'ORO_PLATA' and coalesce((v_stage.config ->> 'split_after_round')::int, 1) = 0
    then coalesce((v_stage.config ->> 'plata_per_group')::int, 0) else 0 end);
  if v_limit is null then return null; end if;
  return jsonb_build_object('limit', v_limit, 'seeds', (
    select coalesce(jsonb_object_agg(coalesce(s.group_label, '') || s."position", s.team_id), '{}'::jsonb)
      from public.get_division_standings(v_stage.division_id) s
     where s."position" <= v_limit));
end;
$function$;
revoke all on function public.bracket_seed_snapshot(uuid, integer) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_bracket(p_stage_id uuid, p_slots uuid[], p_plata uuid[] DEFAULT NULL::uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  update public.tournament_stages set seeded_from = public.bracket_seed_snapshot(p_stage_id, null) where id = p_stage_id;
  perform public.notify_bracket_teams(p_stage_id);
  return v_created;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_division_bracket(p_division_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    'table_changed', v_stage.seeded_from is not null
      and v_stage.seeded_from is distinct from public.bracket_seed_snapshot(v_stage.id, (v_stage.seeded_from ->> 'limit')::int),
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
$function$;

create function public.set_division_tiebreak(p_division_id uuid, p_team_ids uuid[])
returns void
language plpgsql security definer set search_path to ''
as $function$
begin
  perform public.assert_tournament_staff(public.division_tournament(p_division_id), 'ADMINISTRADOR');
  -- Dos a la vez: que no queden dos órdenes para el mismo empate.
  perform 1 from public.tournament_divisions where id = p_division_id for update;
  if p_team_ids is null or not exists (
    select 1 from public.get_division_standings(p_division_id) s
     where s.tie_from is not null
     group by s.group_label, s.tie_from
    having count(*) = cardinality(p_team_ids)
       and array_agg(s.team_id) @> p_team_ids and array_agg(s.team_id) <@ p_team_ids) then
    raise exception 'TIE_CHANGED';
  end if;
  delete from public.tournament_tiebreaks
   where division_id = p_division_id and team_ids @> p_team_ids and team_ids <@ p_team_ids;
  insert into public.tournament_tiebreaks (division_id, team_ids, created_by)
  values (p_division_id, p_team_ids, public.current_profile_id());
end;
$function$;
revoke all on function public.set_division_tiebreak(uuid, uuid[]) from public, anon;
grant execute on function public.set_division_tiebreak(uuid, uuid[]) to authenticated, service_role;

create function public.get_tournament_close_check(p_tournament_id uuid)
returns jsonb
language plpgsql stable security definer set search_path to ''
as $function$
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');
  return jsonb_build_object(
    -- Los que están en el fixture sin resultado y los cruces de la llave que todavía no tienen rival.
    'pending_matches',
      (select count(*) from public.matches m
        where m.tournament_id = p_tournament_id and m.status not in ('FINALIZADO','WO_A','WO_B','CANCELADO'))
      + (select count(*) from public.tournament_bracket_slots b
           join public.tournament_stages s on s.id = b.stage_id
           join public.tournament_divisions d on d.id = s.division_id
          where d.tournament_id = p_tournament_id and b.match_id is null
            and (b.round_number > 1 or b.is_third_place)),
    'brackets_missing',
      (select count(*) from public.tournament_stages s
         join public.tournament_divisions d on d.id = s.division_id
        where d.tournament_id = p_tournament_id and s.kind = 'LLAVE'
          and not exists (select 1 from public.tournament_bracket_slots b where b.stage_id = s.id)
          and (select count(*) from public.tournament_entries e where e.division_id = d.id and e.status = 'ACEPTADO') > 1),
    -- Sin llave, el campeón y el segundo salen de la tabla.
    'undefined_ties',
      (select count(*) from (
         select distinct d.id, g.group_label, g.tie_from
           from public.tournament_divisions d
           cross join lateral public.get_division_standings(d.id) g
          where d.tournament_id = p_tournament_id and g.tie_from <= 2 and not g.tie_resolved
            and not exists (select 1 from public.tournament_stages s where s.division_id = d.id and s.kind = 'LLAVE')) x));
end;
$function$;
revoke all on function public.get_tournament_close_check(uuid) from public, anon;
grant execute on function public.get_tournament_close_check(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
