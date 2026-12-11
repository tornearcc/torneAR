-- ============================================================
-- 742-torneos-llaves-lecturas — leer la llave (pgTAP)
-- ============================================================
-- Llave de 4 (E1..E4) con tercer puesto: semi 1 = E1 vs E4, semi 2 = E2 vs E3.
-- Organizador: free_agent (…10). Sin acceso: capitán …02 (torneo sin publicar).
-- ============================================================

begin;
select plan(9);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Lectura', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ELIMINACION'));
insert into t_ids values ('liga', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Solo liga","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
do $$ begin
  for n in 1..4 loop
    insert into t_ids values ('E' || n, public.create_tournament_team((select id from t_ids where k = 'd'), 'E' || n));
  end loop;
end $$;

select tests.clear_auth();
insert into t_ids select 'llave', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');

select is(public.get_division_bracket((select id from t_ids where k = 'd')), null, 'L-1 sin armar la llave devuelve null');

select public.update_bracket_options((select id from t_ids where k = 'llave'), true, null);
select public.create_bracket((select id from t_ids where k = 'llave'),
  array[(select id from t_ids where k = 'E1'), (select id from t_ids where k = 'E4'),
        (select id from t_ids where k = 'E2'), (select id from t_ids where k = 'E3')]);

select tests.clear_auth();
insert into t_ids select 'sf' || slot, match_id from tournament_bracket_slots
  where stage_id = (select id from t_ids where k = 'llave') and round_number = 1;
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.submit_tournament_result((select id from t_ids where k = 'sf1'), 2, 2, '[]', null, 4, 3);

create temp table t_b on commit drop as select public.get_division_bracket((select id from t_ids where k = 'd')) b;
grant select on t_b to authenticated;

select is((select string_agg(x ->> 'bracket', ',') from t_b, jsonb_array_elements(b -> 'brackets') x),
  'PRINCIPAL', 'L-2 una sola llave principal');
select is((select string_agg(r ->> 'name', ',' order by o) from t_b, jsonb_array_elements(b -> 'brackets' -> 0 -> 'rounds') with ordinality y(r, o)),
  'Semifinal,Final,Tercer puesto', 'L-3 rondas de la llave con el tercer puesto al final');
select is((select (s ->> 'winner') || ' ' || (s ->> 'penalties_a') || '-' || (s ->> 'penalties_b') || ' ' || (s -> 'team_a' ->> 'name')
             from t_b, jsonb_array_elements(b -> 'brackets' -> 0 -> 'rounds' -> 0 -> 'slots') s where (s ->> 'slot')::int = 1),
  'A 4-3 E1', 'L-4 el casillero jugado trae ganador y penales');
select is((select (s -> 'team_a' ->> 'name') || ' / ' || coalesce(s ->> 'team_b', 'vacío')
             from t_b, jsonb_array_elements(b -> 'brackets' -> 0 -> 'rounds' -> 1 -> 'slots') s),
  'E1 / vacío', 'L-5 la final muestra al que ya pasó y el lugar vacío');

select is((select count(*)::int from public.get_division_fixture((select id from t_ids where k = 'd')) where stage_kind = 'LLAVE'),
  2, 'L-6 el fixture marca los partidos de la llave');

select is(public.get_division_bracket((select id from t_ids where k = 'liga')), null, 'L-7 una división sin llave devuelve null');

-- Semi 2 y final → campeón.
select public.submit_tournament_result((select id from t_ids where k = 'sf2'), 0, 1);
select tests.clear_auth();
insert into t_ids select 'final', match_id from tournament_bracket_slots
  where stage_id = (select id from t_ids where k = 'llave') and round_number = 2 and not is_third_place;
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.submit_tournament_result((select id from t_ids where k = 'final'), 0, 2);
select is(public.get_division_bracket((select id from t_ids where k = 'd')) -> 'brackets' -> 0 -> 'champion' ->> 'name',
  'E3', 'L-8 con la final jugada aparece el campeón');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.get_division_bracket(%L)$$, (select id from t_ids where k = 'd')),
  'P0001', 'NOT_ALLOWED', 'L-9 sin acceso al torneo no se ve la llave');

select * from finish();
rollback;
