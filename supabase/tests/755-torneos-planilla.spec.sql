-- Planilla de partido y DNI de los jugadores (20261212126000).
--   D-x  el DNI lo lee solo el staff (el capitán carga los suyos: 761); nunca sale en las lecturas públicas.
--   S-x  la planilla trae torneo, fecha, equipos y planteles con DNI.
--   B-x  el DNI se borra al quitar al jugador y al dar de baja la cuenta.
-- Perfiles: …10 organizador, …02 capitán de Alfa, …04 jugador de Alfa, …05 árbitro, …11 usuario común.
begin;
select plan(26);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create or replace function pg_temp.i(p text) returns uuid language sql as $$ select id from pg_temp.t_ids where k = p $$;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Planilla', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('B', public.create_tournament_team(pg_temp.i('d'), 'Equipo B'));
insert into t_ids values ('C', public.create_tournament_team(pg_temp.i('d'), 'Equipo C'));

select tests.clear_auth();
insert into tournament_entries (division_id, team_id, status) values (pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000a0', 'ACEPTADO');
select public.sync_entry_roster(id) from tournament_entries where division_id = pg_temp.i('d');
insert into t_ids select 'eA', id from tournament_entries where division_id = pg_temp.i('d') and team_id = '0c000000-0000-0000-0000-0000000000a0';
insert into t_ids select 'eB', id from tournament_entries where division_id = pg_temp.i('d') and team_id = pg_temp.i('B');
insert into t_ids select 'eC', id from tournament_entries where division_id = pg_temp.i('d') and team_id = pg_temp.i('C');
insert into t_ids select 'liga', id from tournament_stages where division_id = pg_temp.i('d');
insert into t_ids select 'p04', id from tournament_players where entry_id = pg_temp.i('eA') and profile_id = '0b000000-0000-0000-0000-000000000004';
insert into tournament_staff (tournament_id, profile_id, role) values (pg_temp.i('t'), '0b000000-0000-0000-0000-000000000005', 'ARBITRO');
update app_settings set value = 1 where key = 'tournaments_public';
update tournaments set status = 'EN_CURSO', documents_enabled = true where id = pg_temp.i('t');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.set_entry_group(pg_temp.i('eA'), 'A');
select public.set_entry_group(pg_temp.i('eB'), 'B');
insert into t_ids values ('nico', public.add_tournament_player(pg_temp.i('eB'), 'Nico Gómez', 9::smallint));
insert into t_ids values ('ana', public.add_tournament_player(pg_temp.i('eB'), 'Ana sin número'));
insert into t_ids values ('r', public.create_tournament_round(pg_temp.i('liga')));
insert into t_ids values ('m', public.create_tournament_match(pg_temp.i('r'), '0c000000-0000-0000-0000-0000000000a0', pg_temp.i('B')));
insert into t_ids values ('m2', public.create_tournament_match(pg_temp.i('r'), pg_temp.i('C'), pg_temp.i('B')));

-- ── D. Carga y lectura ──────────────────────────────────────────────────────
select lives_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), ' 12.345.678 '), 'D-1 el organizador carga un DNI');
select is((select document from public.get_entry_documents(pg_temp.i('eB')) where player_id = pg_temp.i('nico')), '12345678', 'D-2 se guarda solo con números');
select throws_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), '123'), 'INVALID_DOCUMENT', 'D-3 un DNI corto no entra');
select throws_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), 'abc'), 'INVALID_DOCUMENT', 'D-4 letras solas no borran el DNI: avisa');
select throws_ok(format('select public.set_tournament_player_document(%L, %L)', gen_random_uuid(), '12345678'), 'PLAYER_NOT_FOUND', 'D-5 un jugador inexistente avisa');
select lives_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('ana'), '30111222'), 'D-6 carga otro');
select lives_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('ana'), ''), 'D-7 vacío lo borra');
select is((select count(*)::int from public.get_entry_documents(pg_temp.i('eB'))), 1, 'D-8 queda uno solo');
select public.set_tournament_player_document(pg_temp.i('p04'), '40111222');

-- El capitán de Alfa ve el torneo pero no los DNI, ni siquiera los de su equipo.
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format('select * from public.get_entry_documents(%L)', pg_temp.i('eA')), 'NOT_STAFF', 'D-9 un capitán no lee los DNI');
select throws_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), '40111223'), 'NOT_STAFF', 'D-10 ni carga los de otro equipo');
select throws_ok(format('select public.get_match_sheets(array[%L]::uuid[])', pg_temp.i('m')), 'NOT_STAFF', 'D-11 ni saca la planilla');
select throws_ok('select * from public.tournament_player_documents', '42501', null, 'D-12 la tabla no se lee directo');
select ok(public.get_tournament_match(pg_temp.i('m'))::text not like '%40111222%', 'D-13 la ficha pública del partido no trae DNI');
select ok((select coalesce(string_agg(x::text, ''), '') from public.get_entry_players(pg_temp.i('eA')) x) not like '%40111222%', 'D-14 el plantel público tampoco');
select ok(public.get_tournament_entry(pg_temp.i('eA'))::text not like '%40111222%', 'D-15 ni la ficha del equipo');

-- ── S. Planilla ─────────────────────────────────────────────────────────────
-- El árbitro la imprime (controla identidad), pero no entra al editor de DNI.
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000005');
select throws_ok(format('select * from public.get_entry_documents(%L)', pg_temp.i('eA')), 'NOT_STAFF', 'S-1 el árbitro no abre el editor de DNI');
select is(
  public.get_match_sheets(array[pg_temp.i('m')])->0 #- '{teams}',
  jsonb_build_object('match_id', pg_temp.i('m'), 'tournament_name', 'Copa Planilla', 'division_name', 'Libre',
    'round_number', 1, 'round_name', (select r.round_name from public.get_division_fixture(pg_temp.i('d')) r limit 1),
    'stage_kind', 'LIGA', 'group_a', 'A', 'group_b', 'B', 'scheduled_at', null, 'venue_name', null),
  'S-2 encabezado de la planilla');
select is(
  (select x->'players' from jsonb_array_elements(public.get_match_sheets(array[pg_temp.i('m')])->0->'teams') x where x->>'side' = 'B'),
  '[{"name":"Nico Gómez","shirt_number":9,"document":"12345678","suspended":false},
    {"name":"Ana sin número","shirt_number":null,"document":null,"suspended":false}]'::jsonb,
  'S-3 plantel ordenado por número, los sin número al final');
select is(
  (select jsonb_agg(x->>'match_id') from jsonb_array_elements(public.get_match_sheets(array[pg_temp.i('m2'), pg_temp.i('m')])) x),
  jsonb_build_array(pg_temp.i('m2'), pg_temp.i('m')), 'S-4 varias planillas, en el orden pedido');
select throws_ok('select public.get_match_sheets(array[]::uuid[])', 'MATCH_NOT_FOUND', 'S-5 sin partidos avisa');
select throws_ok(format('select public.get_match_sheets(array[%L, %L]::uuid[])', pg_temp.i('m'), gen_random_uuid()), 'MATCH_NOT_FOUND', 'S-6 un partido inexistente avisa');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.add_tournament_sanction(pg_temp.i('d'), 'SUSPENSION', pg_temp.i('B'), pg_temp.i('nico'), 1, null, 'Prueba');
select is(
  (select x->'players'->0->>'suspended' from jsonb_array_elements(public.get_match_sheets(array[pg_temp.i('m')])->0->'teams') x where x->>'side' = 'B'),
  'true', 'S-7 marca al suspendido');

select tests.clear_auth();
select throws_ok(format('select public.get_match_sheets(array[%L]::uuid[])', pg_temp.i('m')), 'NOT_STAFF', 'S-8 sin sesión no hay planilla');

-- ── B. Borrado ──────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select tests.clear_auth();
insert into t_ids values ('solo', gen_random_uuid());
insert into tournament_players (id, entry_id, display_name) values (pg_temp.i('solo'), pg_temp.i('eC'), 'Uno');
insert into tournament_player_documents (player_id, document) values (pg_temp.i('solo'), '30111222');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.remove_tournament_player(pg_temp.i('solo'));
select tests.clear_auth();
select is((select count(*)::int from tournament_player_documents where player_id = pg_temp.i('solo')), 0, 'B-1 quitar al jugador borra su DNI');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select public.delete_own_account();
select tests.clear_auth();
select is((select count(*)::int from tournament_player_documents where player_id = pg_temp.i('p04')), 0, 'B-2 dar de baja la cuenta borra su DNI');
select is((select count(*)::int from tournament_player_documents where player_id = pg_temp.i('nico')), 1, 'B-3 y no toca los demás');

select * from finish();
rollback;
