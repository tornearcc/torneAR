-- ============================================================
-- 781-torneos-avisos-organizador — empates sin definir, tabla cambiada y cierre (pgTAP)
-- ============================================================
-- Una tabla de 4 (Andes, Barrio, Cometas, Dinamo) con llave de 4. Todos los
-- partidos salen 1–1: los cuatro quedan iguales en todos los criterios.
begin;
select plan(24);

update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create function pg_temp.i(p text) returns uuid language sql as $$ select id from t_ids where k = p $$;
create function pg_temp.orden() returns text language sql as
  $$ select string_agg(left(team_name, 1), '' order by "position") from public.get_division_standings(pg_temp.i('d')) $$;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Avisos', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false,"tiebreakers":["DG","ENTRE_ELLOS"]}'::jsonb, 'ZONAS_LLAVE'));
select tests.clear_auth();
insert into t_ids select lower(kind::text), id from tournament_stages where division_id = pg_temp.i('d');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament_stage(pg_temp.i('liga'), 1::smallint, 1::smallint, 4::smallint);
insert into t_ids select left(n, 1), public.create_tournament_team(pg_temp.i('d'), n) from unnest(array['Andes','Barrio','Cometas','Dinamo']) n;
select public.generate_league_fixture(pg_temp.i('liga'),
  jsonb_build_object('legs', 1, 'start_date', current_date - 60, 'weekdays', jsonb_build_array(6), 'start_time', '14:00', 'match_minutes', 60));
select public.set_tournament_status(pg_temp.i('t'), 'EN_CURSO');

select is((select count(*)::int from public.get_division_standings(pg_temp.i('d')) where tie_from is not null), 0, 'V-1 sin jugar nada no hay empate que definir');
select is(public.get_tournament_close_check(pg_temp.i('t')), '{"pending_matches":6,"brackets_missing":1,"undefined_ties":0}'::jsonb, 'V-2 antes de terminar: 6 partidos y la llave sin armar');

-- Todos menos uno.
do $$ declare m uuid; begin
  for m in select id from (select match_id id, row_number() over (order by match_id) rn from public.get_division_fixture(pg_temp.i('d'))) x where rn < 6 loop
    perform public.submit_tournament_result(m, 1, 1, '[]'::jsonb);
  end loop; end $$;
select is((select count(*)::int from public.get_division_standings(pg_temp.i('d')) where tie_from is not null), 0, 'V-3 con un partido pendiente todavía no se marca');
do $$ declare m uuid; begin
  select match_id into m from public.get_division_fixture(pg_temp.i('d')) where status not in ('FINALIZADO') limit 1;
  perform public.submit_tournament_result(m, 1, 1, '[]'::jsonb); end $$;
select is((select count(*)::int from public.get_division_standings(pg_temp.i('d')) where tie_from = 1 and not tie_resolved), 4, 'V-4 terminada la tabla, los cuatro quedan sin definir');
select is(pg_temp.orden(), 'ABCD', 'V-5 mientras tanto, por nombre');

-- Elegir el orden
select throws_ok(format('select public.set_division_tiebreak(%L, %L)', pg_temp.i('d'), array[pg_temp.i('A'), pg_temp.i('B')]), 'P0001', 'TIE_CHANGED', 'V-6 no se puede ordenar una parte del empate');
select throws_ok(format('select public.set_division_tiebreak(%L, %L)', pg_temp.i('d'), array[pg_temp.i('A'), pg_temp.i('A'), pg_temp.i('B'), pg_temp.i('C')]), 'P0001', 'TIE_CHANGED', 'V-7 ni repetir un equipo');
select throws_ok(format('select public.set_division_tiebreak(%L, null)', pg_temp.i('d')), 'P0001', 'TIE_CHANGED', 'V-8 ni mandar vacío');
select lives_ok(format('select public.set_division_tiebreak(%L, %L)', pg_temp.i('d'), array[pg_temp.i('D'), pg_temp.i('B'), pg_temp.i('A'), pg_temp.i('C')]), 'V-9 el organizador elige el orden');
select is(pg_temp.orden(), 'DBAC', 'V-10 y la tabla lo respeta');
select ok((select bool_and(tie_resolved) from public.get_division_standings(pg_temp.i('d'))), 'V-11 queda como definido');
select public.set_division_tiebreak(pg_temp.i('d'), array[pg_temp.i('C'), pg_temp.i('B'), pg_temp.i('A'), pg_temp.i('D')]);
select is(pg_temp.orden(), 'CBAD', 'V-12 se puede cambiar');
select is((select string_agg(left(s ->> 'team_name', 1), '') from jsonb_array_elements(public.propose_bracket(pg_temp.i('llave')) -> 'slots') s), 'CDBA', 'V-13 la llave sale con ese orden');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select throws_ok(format('select public.set_division_tiebreak(%L, %L)', pg_temp.i('d'), array[pg_temp.i('A'), pg_temp.i('B'), pg_temp.i('C'), pg_temp.i('D')]), 'P0001', 'NOT_STAFF', 'V-14 solo quien administra');
select throws_ok('select * from public.tournament_tiebreaks', '42501', null, 'V-15 la tabla no se lee directo');
select throws_ok(format('select public.get_tournament_close_check(%L)', pg_temp.i('t')), 'P0001', 'NOT_STAFF', 'V-16 tampoco el control de cierre');

-- La llave y la tabla
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.create_bracket(pg_temp.i('llave'), array[pg_temp.i('C'), pg_temp.i('D'), pg_temp.i('B'), pg_temp.i('A')]);
select is(public.get_division_bracket(pg_temp.i('d')) ->> 'table_changed', 'false', 'V-17 recién armada, coincide con la tabla');
select is((public.get_tournament_close_check(pg_temp.i('t')) ->> 'pending_matches')::int, 3, 'V-18 faltan las 2 semis y la final, que aún no tiene rivales');
do $$ declare m record; begin
  select f.match_id into m from public.get_division_fixture(pg_temp.i('d')) f
   where f.stage_kind = 'LIGA' and pg_temp.i('D') in (f.team_a_id, f.team_b_id) limit 1;
  insert into t_ids values ('m', m.match_id);
  perform public.correct_tournament_result(m.match_id, 3, 0, '[]'::jsonb); end $$;
select is(public.get_division_bracket(pg_temp.i('d')) ->> 'table_changed', 'true', 'V-19 una corrección que mueve los puestos se avisa');
select ok(not (select bool_or(tie_resolved) from public.get_division_standings(pg_temp.i('d'))), 'V-20 el orden elegido no vale para otro empate');
select public.correct_tournament_result(pg_temp.i('m'), 1, 1, '[]'::jsonb);
select is(public.get_division_bracket(pg_temp.i('d')) ->> 'table_changed', 'false', 'V-21 si se vuelve atrás, deja de avisar');
select public.correct_tournament_result(pg_temp.i('m'), 3, 0, '[]'::jsonb);
do $$ begin perform public.create_bracket(pg_temp.i('llave'), (select array_agg((s->>'team_id')::uuid) from jsonb_array_elements(public.propose_bracket(pg_temp.i('llave')) -> 'slots') s)); end $$;
select is(public.get_division_bracket(pg_temp.i('d')) ->> 'table_changed', 'false', 'V-22 al rearmarla queda al día');

select tests.clear_auth();
select ok(not has_function_privilege('anon', 'public.get_division_standings(uuid)', 'execute') and has_function_privilege('authenticated', 'public.get_division_standings(uuid)', 'execute'), 'V-23 la tabla mantiene sus permisos');
select ok(not has_function_privilege('authenticated', 'public.bracket_seed_snapshot(uuid, integer)', 'execute'), 'V-24 la foto de la tabla es interna');

select * from finish();
rollback;
