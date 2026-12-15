-- ============================================================
-- 761-torneos-plantel-capitan — el capitán maneja su plantel (D-88, pgTAP)
-- ============================================================
-- Organizador …10. Alfa FC (…a0): capitán …02, jugador …04, 5 integrantes.
-- Beta United (…b0): capitán …03.
-- ============================================================
begin;
select plan(40);

update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create or replace function pg_temp.i(p text) returns uuid language sql as $$ select id from pg_temp.t_ids where k = p $$;
create or replace function pg_temp.reglas(p jsonb) returns void language sql as $$
  select public.upsert_tournament_division(pg_temp.i('t'), jsonb_build_object('id', pg_temp.i('d')) || p) $$;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Plantel', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
select public.set_tournament_status(pg_temp.i('t'), 'INSCRIPCION');
select is((public.get_tournament(pg_temp.i('t'))->'divisions'->0->>'roster_open') || ':' || coalesce(public.get_tournament(pg_temp.i('t'))->'divisions'->0->>'max_roster', '-'),
  'true:-', 'R-1 una división nace abierta y sin máximo');
insert into t_ids values ('eA', public.invite_team_to_tournament(pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eB', public.invite_team_to_tournament(pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000b0'));

-- ── C. Copia al entrar ──────────────────────────────────────────────────────
select pg_temp.reglas('{"max_roster":4}');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format('select public.add_tournament_player(%L, %L)', pg_temp.i('eA'), 'Colado'), 'ROSTER_CLOSED', 'C-1 antes de entrar no se arma el plantel');
select public.respond_tournament_entry(pg_temp.i('eA'), true);
select is(jsonb_array_length(public.get_entry_roster(pg_temp.i('eA'))->'players'), 0, 'C-2 5 integrantes con máximo 4: arranca vacío');
select is(jsonb_array_length(public.get_entry_roster(pg_temp.i('eA'))->'members'), 5, 'C-3 y el capitán ve a los 5 para elegir');

-- ── A. Altas del capitán ────────────────────────────────────────────────────
insert into t_ids values ('p04', public.add_member_to_roster(pg_temp.i('eA'), '0b000000-0000-0000-0000-000000000004'));
select throws_ok(format('select public.add_member_to_roster(%L, %L)', pg_temp.i('eA'), '0b000000-0000-0000-0000-000000000004'), 'ALREADY_IN_ROSTER', 'A-1 no se suma dos veces');
select throws_ok(format('select public.add_member_to_roster(%L, %L)', pg_temp.i('eA'), '0b000000-0000-0000-0000-000000000010'), 'NOT_TEAM_MEMBER', 'A-2 solo integrantes del equipo');
insert into t_ids values ('nico', public.add_tournament_player(pg_temp.i('eA'), 'Nico Gómez', 9::smallint));
insert into t_ids values ('tito', public.add_tournament_player(pg_temp.i('eA'), 'Tito Díaz'));
insert into t_ids values ('leo', public.add_tournament_player(pg_temp.i('eA'), 'Leo Paz'));
select throws_ok(format('select public.add_tournament_player(%L, %L)', pg_temp.i('eA'), 'El quinto'), 'ROSTER_FULL', 'A-3 no pasa el máximo');
select lives_ok(format('select public.update_tournament_player(%L, %L, 10::smallint)', pg_temp.i('tito'), 'Tito Díaz Paz'), 'A-4 corrige nombre y número');
select throws_ok(format('select public.update_tournament_player(%L, %L, 4::smallint)', pg_temp.i('p04'), 'Otro Nombre'), 'PLAYER_NAME_LOCKED', 'A-5 no le cambia el nombre a uno con cuenta');
select is(public.get_tournament_entry(pg_temp.i('eA'))->>'can_edit_roster', 'true', 'A-6 la ficha le ofrece editar');

-- ── P. Permisos ─────────────────────────────────────────────────────────────
select throws_ok(format('select public.add_tournament_player(%L, %L)', pg_temp.i('eB'), 'Espía'), 'NOT_STAFF', 'P-1 no toca el plantel de otro equipo');
select throws_ok(format('select public.get_entry_roster(%L)', pg_temp.i('eB')), 'NOT_STAFF', 'P-2 ni lo abre');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select throws_ok(format('select public.remove_tournament_player(%L)', pg_temp.i('nico')), 'NOT_STAFF', 'P-3 un jugador no edita');
select throws_ok(format('select public.get_entry_roster(%L)', pg_temp.i('eA')), 'NOT_STAFF', 'P-4 ni abre el editor');
select is(public.get_tournament_entry(pg_temp.i('eA'))->>'can_edit_roster', 'false', 'P-5 la ficha no se lo ofrece');
select throws_ok(format('select public.assert_roster_slot(%L)', pg_temp.i('eA')), '42501', null, 'P-6 las ayudas no se exponen');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select throws_ok(format('select public.restore_tournament_player(%L)', pg_temp.i('nico')), 'PLAYER_NOT_FOUND', 'P-7 restaurar a un activo no hace nada');

-- ── B. Bajas ────────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.remove_tournament_player(pg_temp.i('leo'));
select tests.clear_auth();
select is((select count(*)::int from tournament_players where id = pg_temp.i('leo')), 0, 'B-1 sin historia se borra');
insert into t_ids select 'liga', id from tournament_stages where division_id = pg_temp.i('d');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry(pg_temp.i('eB'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round(pg_temp.i('liga')));
insert into t_ids values ('m1', public.create_tournament_match(pg_temp.i('r'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0'));
select public.submit_tournament_result(pg_temp.i('m1'), 1, 0, jsonb_build_array(jsonb_build_object('player_id', pg_temp.i('nico'), 'kind', 'GOL', 'quantity', 1)));
select public.add_tournament_sanction(pg_temp.i('d'), 'SUSPENSION', '0c000000-0000-0000-0000-0000000000a0', pg_temp.i('tito'), 2, null, 'Prueba');
insert into t_ids values ('r2', public.create_tournament_round(pg_temp.i('liga')));
insert into t_ids values ('m2', public.create_tournament_match(pg_temp.i('r2'), '0c000000-0000-0000-0000-0000000000b0', '0c000000-0000-0000-0000-0000000000a0'));

select tests.clear_auth();
update tournaments set documents_enabled = true where id = pg_temp.i('t');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.set_tournament_player_document(pg_temp.i('nico'), '30111222');
select throws_ok(format('select public.update_tournament_player(%L, %L, 9::smallint)', pg_temp.i('nico'), 'Otro Jugador'), 'PLAYER_NAME_LOCKED', 'B-2 con goles, el nombre no se cambia');
select lives_ok(format('select public.remove_tournament_player(%L)', pg_temp.i('nico')), 'B-3 con goles se da de baja');
select lives_ok(format('select public.remove_tournament_player(%L)', pg_temp.i('tito')), 'B-4 con una sanción también');
select is(jsonb_array_length(public.get_tournament_entry(pg_temp.i('eA'))->'left_players'), 2, 'B-5 quedan en «dados de baja»');
select is((select count(*)::int from public.get_entry_players(pg_temp.i('eA'))), 1, 'B-6 y fuera del plantel');
select is((select goals from public.get_division_scorers(pg_temp.i('d')) where player_id = pg_temp.i('nico')), 1, 'B-7 el gol sigue en goleadores');
select ok(public.get_tournament_match(pg_temp.i('m1'))::text like '%Nico Gómez%', 'B-8 sigue en el partido que jugó');
select ok(public.get_tournament_match(pg_temp.i('m2'))::text not like '%Nico Gómez%', 'B-9 y no en el que viene');
select tests.clear_auth();
select is((select count(*)::int from tournament_player_documents where player_id = pg_temp.i('nico')), 0, 'B-10 la baja borra su DNI');
select is((select count(*)::int from tournament_sanctions where player_id = pg_temp.i('tito')), 1, 'B-11 la sanción no se pierde');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select ok(public.get_match_sheets(array[pg_temp.i('m2')])::text not like '%Nico Gómez%', 'B-12 no sale en la planilla');
select is((select player_count from public.get_division_entries(pg_temp.i('d')) where entry_id = pg_temp.i('eA')), 1, 'B-13 ni cuenta en el panel');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.restore_tournament_player(pg_temp.i('nico'));
select is((select goals from public.get_entry_players(pg_temp.i('eA')) where player_id = pg_temp.i('nico')), 1, 'B-14 puede volver, con su gol');

-- ── D. DNI ──────────────────────────────────────────────────────────────────
select public.set_tournament_player_document(pg_temp.i('nico'), '30111222');
select ok(public.get_entry_roster(pg_temp.i('eA'))::text not like '%30111222%', 'D-1 el capitán no recibe el número');
select is((select x->>'has_document' from jsonb_array_elements(public.get_entry_roster(pg_temp.i('eA'))->'players') x where x->>'player_id' = pg_temp.i('nico')::text), 'true', 'D-2 solo sabe que está cargado');
select throws_ok(format('select * from public.get_entry_documents(%L)', pg_temp.i('eA')), 'NOT_STAFF', 'D-3 ni por la función del organizador');
select throws_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), '48.500.000'), 'DOCUMENT_MAYBE_MINOR', 'D-4 un posible menor no entra');
select lives_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), '95111222'), 'D-5 un DNI de extranjero sí');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is((select x->>'document' from jsonb_array_elements(public.get_entry_roster(pg_temp.i('eA'))->'players') x where x->>'player_id' = pg_temp.i('nico')::text), '95111222', 'D-6 el organizador lo ve');

-- ── X. Cerrado ──────────────────────────────────────────────────────────────
select pg_temp.reglas('{"roster_open":false,"max_roster":2}');
select lives_ok(format('select public.add_tournament_player(%L, %L)', pg_temp.i('eA'), 'Suma el organizador'), 'X-1 el organizador edita cerrado y sobre el máximo');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format('select public.remove_tournament_player(%L)', pg_temp.i('nico')), 'ROSTER_CLOSED', 'X-2 cerrado, el capitán no cambia nada');
select is(public.get_entry_roster(pg_temp.i('eA'))->>'access', 'CERRADO', 'X-3 pero lo puede mirar');

select * from finish();
rollback;
