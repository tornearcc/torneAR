-- ============================================================
-- 760-torneos-denunciar — denunciar torneo o jugador (pgTAP)
-- ============================================================
-- Organizador …10; usuario común …11; Alfa (…a0, capitán …02).
-- ============================================================
begin;
select plan(8);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create or replace function pg_temp.i(p text) returns uuid language sql as $$ select id from pg_temp.t_ids where k = p $$;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Denuncia', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('B', public.create_tournament_team(pg_temp.i('d'), 'Equipo B'));
select tests.clear_auth();
insert into t_ids select 'eB', id from tournament_entries where team_id = pg_temp.i('B');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('nico', public.add_tournament_player(pg_temp.i('eB'), 'Nico Gómez', 9::smallint));

-- En borrador, un usuario común no lo ve: no lo puede denunciar.
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select throws_like(format($$select public.submit_content_report('TOURNAMENT', %L, 'Estafa o engaño')$$, pg_temp.i('t')),
  'ENTITY_NOT_FOUND%', 'V-1 un torneo que no ve no se denuncia');

select tests.clear_auth();
update tournaments set status = 'EN_CURSO' where id = pg_temp.i('t');
update app_settings set value = 1 where key = 'tournaments_public';

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select lives_ok(format($$select public.submit_content_report('TOURNAMENT', %L, 'Estafa o engaño')$$, pg_temp.i('t')), 'T-1 denuncia el torneo');
select lives_ok(format($$select public.submit_content_report('TOURNAMENT_PLAYER', %L, 'Nombre inapropiado o falso')$$, pg_temp.i('nico')), 'P-1 denuncia un jugador');
select tests.clear_auth();
select is((select reported_profile_id from content_reports where reported_entity_id = pg_temp.i('t')),
  '0b000000-0000-0000-0000-000000000010'::uuid, 'T-2 el autor es el dueño del torneo');
select ok((select content_snapshot from content_reports where reported_entity_id = pg_temp.i('t')) like 'Copa Denuncia%', 'T-3 guarda el nombre');
select ok((select content_snapshot from content_reports where reported_entity_id = pg_temp.i('nico')) like 'Nico Gómez (Equipo B, Copa Denuncia)', 'P-2 moderación ve el nombre entero');
select is((select reported_profile_id from content_reports where reported_entity_id = pg_temp.i('nico')), null, 'P-3 sin cuenta, sin autor');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_like(format($$select public.submit_content_report('TOURNAMENT', %L, 'Spam')$$, pg_temp.i('t')),
  'INVALID_TARGET%', 'T-4 el organizador no denuncia su propio torneo');

select * from finish();
rollback;
