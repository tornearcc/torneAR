-- ============================================================
-- 731-torneos-estructura — Torneos etapa 1, tarea 2 (pgTAP)
-- ============================================================
-- Cubre 20261211161000. Organizador: cap_alfa (auth …02, perfil …02),
-- habilitado por el admin (…01). Ajeno: cap_beta (…03).
-- ============================================================

begin;
select plan(13);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select throws_ok(
  $$select public.create_tournament('Copa Test', 'Palermo')$$,
  'P0001', 'NOT_ORGANIZER', 'E-1 un no organizador no puede crear torneos');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000002', true);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
insert into t_ids values ('t', public.create_tournament('Copa Test', 'Palermo', 'Torneo de prueba'));

select tests.clear_auth();
select is(
  (select role::text from tournament_staff
    where tournament_id = (select id from t_ids where k = 't')
      and profile_id = '0b000000-0000-0000-0000-000000000002'),
  'ORGANIZADOR', 'E-2 quien crea queda como organizador');
select ok(
  (select join_code ~ '^[A-HJ-NP-Z2-9]{6}$' from tournaments where id = (select id from t_ids where k = 't')),
  'E-2 el código para anotarse tiene 6 caracteres sin ambiguos');
select is(
  (select status::text from tournaments where id = (select id from t_ids where k = 't')),
  'BORRADOR', 'E-2 arranca en borrador');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_like(
  $$select public.create_tournament('Copa pelotudo', 'Palermo')$$,
  'CONTENT_BLOCKED%', 'E-3 el nombre pasa por el filtro de contenido');

insert into t_ids values ('d', public.upsert_tournament_division(
  (select id from t_ids where k = 't'),
  '{"name":"Masculino","category":"HOMBRES","format":"FUTBOL_7"}'::jsonb,
  'ZONAS_LLAVE'));

select tests.clear_auth();
select is(
  (select array_agg(kind::text order by position) from tournament_stages where division_id = (select id from t_ids where k = 'd')),
  array['LIGA','LLAVE'], 'E-4 la plantilla de zonas con llave crea liga y llave');
select is(
  (select points_win from tournament_divisions where id = (select id from t_ids where k = 'd')),
  3, 'E-4 puntos por defecto: 3 por ganar');
select is(
  (select group_count from tournament_stages where division_id = (select id from t_ids where k = 'd') and kind = 'LIGA'),
  2::smallint, 'E-4 zonas con llave arranca con 2 zonas');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select lives_ok(
  format($$select public.update_tournament(%L, '{"prizes":"Trofeo y medallas","instagram":"@copatest"}')$$,
         (select id from t_ids where k = 't')),
  'E-5 el organizador edita el perfil');
select throws_ok(
  format($$select public.update_tournament(%L, '{"owner_id":"x"}')$$, (select id from t_ids where k = 't')),
  'P0001', 'INVALID_FIELD', 'E-5 no puede tocar campos que no son del perfil');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select throws_ok(
  format($$select public.update_tournament(%L, '{"prizes":"x"}')$$, (select id from t_ids where k = 't')),
  'P0001', 'NOT_STAFF', 'E-6 alguien ajeno no edita');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(
  format($$select public.set_tournament_status(%L, 'FINALIZADO')$$, (select id from t_ids where k = 't')),
  'P0001', 'INVALID_TRANSITION', 'E-7 de borrador no se pasa a finalizado');
select lives_ok(
  format($$select public.set_tournament_status(%L, 'INSCRIPCION')$$, (select id from t_ids where k = 't')),
  'E-7 de borrador a inscripción sí');

select * from finish();
rollback;
