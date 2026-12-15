-- ============================================================
-- 758-torneos-dni-por-torneo — DNI solo donde está prendido (pgTAP)
-- ============================================================
-- Organizador …10. Dos torneos: uno sin DNI (de fábrica) y otro con DNI.
-- ============================================================
begin;
select plan(9);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create or replace function pg_temp.i(p text) returns uuid language sql as $$ select id from pg_temp.t_ids where k = p $$;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Sin DNI', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('B', public.create_tournament_team(pg_temp.i('d'), 'Equipo B'));
insert into t_ids values ('C', public.create_tournament_team(pg_temp.i('d'), 'Equipo C'));
select tests.clear_auth();
insert into t_ids select 'eB', id from tournament_entries where team_id = pg_temp.i('B');
insert into t_ids select 'eC', id from tournament_entries where team_id = pg_temp.i('C');
insert into t_ids select 'liga', id from tournament_stages where division_id = pg_temp.i('d');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('nico', public.add_tournament_player(pg_temp.i('eB'), 'Nico Gómez', 9::smallint));
insert into t_ids values ('r', public.create_tournament_round(pg_temp.i('liga')));
insert into t_ids values ('m', public.create_tournament_match(pg_temp.i('r'), pg_temp.i('B'), pg_temp.i('C')));

select is(public.entry_documents_enabled(pg_temp.i('eB')), false, 'N-1 un torneo nuevo no usa DNI');
select throws_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), '12345678'),
  'DOCUMENTS_DISABLED', 'N-2 no se puede cargar');
select lives_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), ''), 'N-3 borrar no falla');

select tests.clear_auth();
update tournaments set documents_enabled = true where id = pg_temp.i('t');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is(public.entry_documents_enabled(pg_temp.i('eB')), true, 'S-1 prendido por SQL, la pantalla lo muestra');
select lives_ok(format('select public.set_tournament_player_document(%L, %L)', pg_temp.i('nico'), '12345678'), 'S-2 se carga');
select is((select count(*)::int from public.get_entry_documents(pg_temp.i('eB'))), 1, 'S-3 y se lee');

select tests.clear_auth();
update tournaments set documents_enabled = false where id = pg_temp.i('t');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is((select count(*)::int from public.get_entry_documents(pg_temp.i('eB'))), 0, 'A-1 apagado, el DNI cargado deja de leerse');
select ok(public.get_match_sheets(array[pg_temp.i('m')]) -> 0 -> 'teams' -> 0 -> 'players' -> 0 -> 'document' = 'null'::jsonb,
  'A-2 y no sale en la planilla');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select throws_ok(format('select public.entry_documents_enabled(%L)', pg_temp.i('eB')), 'NOT_STAFF', 'A-3 un usuario común no pregunta');

select * from finish();
rollback;
