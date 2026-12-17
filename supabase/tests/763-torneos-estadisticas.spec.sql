-- ============================================================
-- 763-torneos-estadisticas — get_division_stats (pgTAP)
-- ============================================================
-- Organizador …10. Alfa FC (…a0): jugador …04 con cuenta y Nico sin cuenta.
-- Beta United (…b0): capitán …03. Tres partidos de liga: dos jugados y un WO.
-- ============================================================
begin;
select plan(13);

update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
select tests.clear_auth();
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create or replace function pg_temp.i(p text) returns uuid language sql as $$ select id from pg_temp.t_ids where k = p $$;
create or replace function pg_temp.org() returns void language sql as $$ select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010') $$;
-- La lista como texto: «puesto|jugador o equipo|total|jugados; …»
create or replace function pg_temp.lista(p_kind text, p_limit int default 10) returns text language sql as $$
  select string_agg(concat_ws('|', s."position", coalesce(s.player_name, left(s.team_name, 4)), s.total, s.played), '; ')
    from public.get_division_stats(pg_temp.i('d'), p_limit) s where s.kind = p_kind $$;
create or replace function pg_temp.ev(p_player text, p_kind text, p_n int default 1) returns jsonb language sql as $$
  select jsonb_build_object('player_id', pg_temp.i(p_player), 'kind', p_kind, 'quantity', p_n) $$;

select pg_temp.org();
insert into t_ids values ('t', public.create_tournament('Copa Números', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
select public.set_tournament_status(pg_temp.i('t'), 'INSCRIPCION');
insert into t_ids values ('eA', public.invite_team_to_tournament(pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eB', public.invite_team_to_tournament(pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000b0'));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry(pg_temp.i('eA'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry(pg_temp.i('eB'), true);
select tests.clear_auth();
insert into t_ids select 'p04', id from tournament_players
 where entry_id = pg_temp.i('eA') and profile_id = '0b000000-0000-0000-0000-000000000004';
insert into t_ids select 'liga', id from tournament_stages where division_id = pg_temp.i('d') and kind = 'LIGA';
select pg_temp.org();
insert into t_ids values ('nico', public.add_tournament_player(pg_temp.i('eA'), 'Nico Gómez', 9::smallint));
insert into t_ids values ('r', public.create_tournament_round(pg_temp.i('liga')));
insert into t_ids select k, public.create_tournament_match(pg_temp.i('r'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - d)
  from (values ('m1', interval '9 days'), ('m2', interval '8 days'), ('m3', interval '7 days')) v(k, d);
select public.set_tournament_status(pg_temp.i('t'), 'EN_CURSO');

select is((select count(*)::int from public.get_division_stats(pg_temp.i('d'))), 0, 'E-1 sin resultados no hay nada');

select public.submit_tournament_result(pg_temp.i('m1'), 3, 1, jsonb_build_array(pg_temp.ev('nico', 'MVP')));
select is(pg_temp.lista('VALLA'), '1|Alfa|1|1; 2|Beta|3|1', 'E-2 la valla sale del resultado');
select is(pg_temp.lista('FIGURA'), '1|Nico Gómez|1', 'E-3 la figura, con el nombre entero para el organizador');
select is(pg_temp.lista('FAIR_PLAY'), null, 'E-4 sin tarjetas no hay fair play');

select public.submit_tournament_result(pg_temp.i('m2'), 0, 0, jsonb_build_array(
  pg_temp.ev('p04', 'MVP'), pg_temp.ev('p04', 'AMARILLA'), pg_temp.ev('nico', 'ROJA')));
select is(pg_temp.lista('VALLA'), '1|Alfa|1|2; 2|Beta|3|2', 'E-5 suma los partidos');
select is(pg_temp.lista('FAIR_PLAY'), '1|Beta|0|2; 2|Alfa|4|2', 'E-6 amarilla 1 y roja 3; gana el que menos tiene');
select is((select count(*)::int from public.get_division_stats(pg_temp.i('d')) where kind = 'FIGURA' and "position" = 1), 2, 'E-7 los empatados comparten el puesto');

select public.submit_tournament_result(pg_temp.i('m3'), 3, 0, '[]'::jsonb, 'A');
select is(pg_temp.lista('VALLA'), '1|Alfa|1|2; 2|Beta|3|2', 'E-8 el WO no cuenta');
select is(pg_temp.lista('VALLA', 1), '1|Alfa|1|2', 'E-9 el tope es por lista');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select ok(pg_temp.lista('FIGURA') like '%Nico G.|1%', 'E-10 el rival ve nombre e inicial');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select ok(pg_temp.lista('FIGURA') like '%Nico Gómez|1%', 'E-11 el capitán del equipo ve el nombre entero');

select pg_temp.org();
select public.correct_tournament_result(pg_temp.i('m1'), 0, 5);
select is(pg_temp.lista('VALLA'), '1|Beta|0|2; 2|Alfa|5|2', 'E-12 corregir un resultado se refleja');
select tests.clear_auth();
select ok(not has_function_privilege('anon', 'public.get_division_stats(uuid, int)', 'execute'), 'E-13 sin sesión no se puede');

select * from finish();
rollback;
