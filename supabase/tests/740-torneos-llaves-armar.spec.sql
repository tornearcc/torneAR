-- ============================================================
-- 740-torneos-llaves-armar — proponer y armar la llave (pgTAP)
-- ============================================================
-- Zonas con llave: 2 zonas de 4 (A1..A4, B1..B4), clasifican 2 por zona.
-- En cada partido de zona gana el de número más bajo 1–0, así la tabla queda
-- A1 > A2 > A3 > A4 y B1 > B2 > B3 > B4.
-- Eliminación directa: 6 equipos sin fase anterior → cuadro de 8 con 2 byes.
-- Organizador: free_agent (…10). Capitán de Alfa: …02.
-- ============================================================

begin;
select plan(17);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

-- ── Ayudas puras ────────────────────────────────────────────────────────────
select is(public.bracket_round_name(1), 'Final', 'N-1 una sola llave = Final');
select is(public.bracket_round_name(2), 'Semifinal', 'N-2 dos partidos = Semifinal');
select is(public.bracket_round_name(4), 'Cuartos', 'N-3 cuatro = Cuartos');
select is(public.bracket_round_name(8), 'Octavos', 'N-4 ocho = Octavos');
select is(public.bracket_seed_positions(8), '{1,8,4,5,2,7,3,6}'::int[], 'N-5 orden de cabezas de serie para 8');

-- ── Zonas con llave ─────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Llave', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ZONAS_LLAVE'));

select tests.clear_auth();
insert into t_ids select 'liga', id from tournament_stages where division_id = (select id from t_ids where k = 'd') and kind = 'LIGA';
insert into t_ids select 'llave', id from tournament_stages where division_id = (select id from t_ids where k = 'd') and kind = 'LLAVE';

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament_stage((select id from t_ids where k = 'liga'), 1::smallint, 2::smallint, 2::smallint);

do $$
begin
  for g in 1..2 loop
    for n in 1..4 loop
      perform public.create_tournament_team((select id from t_ids where k = 'd'), (case g when 1 then 'A' else 'B' end) || n);
    end loop;
  end loop;
end $$;
select tests.clear_auth();
update tournament_entries e set group_label = left(t.name, 1)
  from teams t where t.id = e.team_id and e.division_id = (select id from t_ids where k = 'd');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.generate_league_fixture((select id from t_ids where k = 'liga'),
  jsonb_build_object('legs', 1, 'start_date', current_date - 30, 'weekdays', jsonb_build_array(6), 'start_time', '14:00', 'match_minutes', 60));

-- Propuesta provisoria antes de terminar las zonas: anda igual.
select is((public.propose_bracket((select id from t_ids where k = 'llave')) ->> 'size')::int, 4,
  'P-1 la propuesta sale aunque las zonas no terminaron');

select throws_ok(
  format($$select public.create_bracket(%L, (select array_agg((s->>'team_id')::uuid) from jsonb_array_elements(public.propose_bracket(%L) -> 'slots') s))$$,
         (select id from t_ids where k = 'llave'), (select id from t_ids where k = 'llave')),
  'P0001', 'STAGE_NOT_FINISHED', 'P-2 con zonas sin terminar no se arma');

do $$
declare m record;
begin
  for m in
    select mt.id, ta.name na, tb.name nb from matches mt join teams ta on ta.id = mt.team_a_id join teams tb on tb.id = mt.team_b_id
     where mt.division_id = (select id from t_ids where k = 'd')
  loop
    if right(m.na, 1)::int < right(m.nb, 1)::int then
      perform public.submit_tournament_result(m.id, 1, 0, '[]'::jsonb);
    else
      perform public.submit_tournament_result(m.id, 0, 1, '[]'::jsonb);
    end if;
  end loop;
end $$;

create temp table t_prop on commit drop as
select public.propose_bracket((select id from t_ids where k = 'llave')) p;
grant select on t_prop to authenticated;

select is(
  (select string_agg(coalesce(s->>'team_name', '-') || ' (' || coalesce(s->>'label', '') || ')', ', ' order by o)
     from t_prop, jsonb_array_elements(p -> 'slots') with ordinality x(s, o)),
  'A1 (1.º A), B2 (2.º B), B1 (1.º B), A2 (2.º A)',
  'P-3 cruces: 1.º A vs 2.º B y 1.º B vs 2.º A');

select is(
  public.create_bracket((select id from t_ids where k = 'llave'),
    (select array_agg((s->>'team_id')::uuid order by o) from t_prop, jsonb_array_elements(p -> 'slots') with ordinality x(s, o))),
  2, 'C-1 se crean los 2 partidos de semifinal');

select tests.clear_auth();
select is(
  (select string_agg(r.name, ',' order by r.number) from tournament_rounds r where r.stage_id = (select id from t_ids where k = 'llave')),
  'Semifinal,Final', 'C-2 rondas Semifinal y Final');
select is(
  (select count(*)::int from tournament_bracket_slots where stage_id = (select id from t_ids where k = 'llave') and round_number = 2
      and team_a_id is null and team_b_id is null and not is_third_place),
  1, 'C-3 la final queda vacía');

-- ── Tercer puesto: al volver a armar con la opción prendida ───────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_bracket_options((select id from t_ids where k = 'llave'), true, null);
select public.create_bracket((select id from t_ids where k = 'llave'),
  (select array_agg((s->>'team_id')::uuid order by o) from t_prop, jsonb_array_elements(p -> 'slots') with ordinality x(s, o)));
select tests.clear_auth();
select is(
  (select count(*)::int from tournament_bracket_slots where stage_id = (select id from t_ids where k = 'llave') and is_third_place),
  1, 'C-4 con tercer puesto se crea su casillero');

-- ── Errores ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_ok(
  format($$select public.create_bracket(%L, array[%L, %L, %L, %L]::uuid[])$$, (select id from t_ids where k = 'llave'),
    (select id from teams where name = 'A1'), (select id from teams where name = 'A1'),
    (select id from teams where name = 'B1'), (select id from teams where name = 'A2')),
  'P0001', 'DUPLICATE_TEAM', 'E-1 un equipo repetido no se acepta');
select throws_ok(
  format($$select public.create_bracket(%L, array[%L, %L, %L]::uuid[])$$, (select id from t_ids where k = 'llave'),
    (select id from teams where name = 'A1'), (select id from teams where name = 'B1'), (select id from teams where name = 'A2')),
  'P0001', 'INVALID_BRACKET_SIZE', 'E-2 el cuadro tiene que ser potencia de 2');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(
  format($$select public.propose_bracket(%L)$$, (select id from t_ids where k = 'llave')),
  'P0001', 'NOT_STAFF', 'E-3 un capitán no arma la llave');

-- ── Eliminación directa con 6 equipos: byes para los sembrados 1 y 2 ──────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('d2', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Relámpago","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ELIMINACION'));
do $$ begin
  for n in 1..6 loop perform public.create_tournament_team((select id from t_ids where k = 'd2'), 'E' || n); end loop;
end $$;
select tests.clear_auth();
insert into t_ids select 'llave2', id from tournament_stages where division_id = (select id from t_ids where k = 'd2');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');

select is(
  public.create_bracket((select id from t_ids where k = 'llave2'),
    (select array_agg(nullif(s->>'team_id', '')::uuid order by o)
       from jsonb_array_elements(public.propose_bracket((select id from t_ids where k = 'llave2')) -> 'slots') with ordinality x(s, o))),
  2, 'B-1 con 6 equipos en un cuadro de 8 se juegan 2 partidos de cuartos');

select tests.clear_auth();
select is(
  (select count(*)::int from tournament_bracket_slots
    where stage_id = (select id from t_ids where k = 'llave2') and round_number = 2 and team_a_id is not null),
  2, 'B-2 los dos sembrados que pasan directo ya están en semifinales');

select * from finish();
rollback;
