-- ============================================================
-- 710-venue-requests — pedidos de canchas y ciudades: tabla, RLS y límite (pgTAP)
-- ============================================================
-- Cubre 20261210190000. Fixtures de seed_testing:
--   · cap_alfa  (perfil …0b02, auth …0a02) pide.
--   · cap_beta  (perfil …0b03, auth …0a03) no ve lo ajeno.
--
--   V-1  pedido de cancha propio con GPS entra.
--   V-2  no se puede pedir a nombre de otro.
--   V-3  cancha sin zona / sin ubicación y ciudad sin provincia se rechazan.
--   V-4  el link de Maps tiene que ser de Google.
--   V-5  el usuario no puede insertar un pedido ya resuelto.
--   V-6  el 6.º pedido PENDIENTE se rechaza con VENUE_REQUEST_LIMIT.
--   V-7  cada uno ve solo los suyos.
--   V-8  el usuario no puede editar ni borrar pedidos.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(18);

create temp table _z on commit drop as select id from zones order by name limit 1;
grant select on _z to authenticated;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"0a000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

-- V-1
select lives_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats, lat, lng, location_source)
     values ('CANCHA', 'Cancha de Prueba', (select id from _z), '{FUTBOL_5}', -34.6, -58.4, 'GPS') $$,
  'V-1 pedido de cancha propio con GPS entra');

-- V-2
select throws_ok(
  $$ insert into venue_requests (profile_id, kind, name, zone_id, formats, lat, lng, location_source)
     values ('0b000000-0000-0000-0000-000000000003', 'CANCHA', 'Ajena', (select id from _z),
             '{FUTBOL_5}', -34.6, -58.4, 'GPS') $$,
  '42501', null, 'V-2 no se puede pedir a nombre de otro');

-- V-3
select throws_ok(
  $$ insert into venue_requests (kind, name, formats, lat, lng, location_source)
     values ('CANCHA', 'Sin zona', '{FUTBOL_5}', -34.6, -58.4, 'GPS') $$,
  '23514', null, 'V-3a cancha sin zona');
select throws_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats)
     values ('CANCHA', 'Sin ubicación', (select id from _z), '{FUTBOL_5}') $$,
  '23514', null, 'V-3b cancha sin coordenadas ni link');
select throws_ok(
  $$ insert into venue_requests (kind, name) values ('CIUDAD', 'Recreo') $$,
  '23514', null, 'V-3c ciudad sin provincia');

-- V-4
select throws_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats, maps_url, location_source)
     values ('CANCHA', 'Link raro', (select id from _z), '{FUTBOL_5}', 'https://evil.com/maps', 'MAPS_LINK') $$,
  '23514', null, 'V-4a link que no es de Google');
select lives_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats, maps_url, location_source)
     values ('CANCHA', 'Link bueno', (select id from _z), '{FUTBOL_7}', 'https://maps.app.goo.gl/abc', 'MAPS_LINK') $$,
  'V-4b link corto de Google entra');

-- V-5
select throws_ok(
  $$ insert into venue_requests (kind, name, province, status) values ('CIUDAD', 'Recreo', 'Catamarca', 'APROBADO') $$,
  '42501', null, 'V-5 no se inserta un pedido ya resuelto');

-- V-9..V-12 (revisión final): el origen de las coordenadas no se puede falsear.
-- Van antes de V-6 porque el trigger del límite corre antes que los checks.
select throws_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats, lat, lng, maps_url, location_source)
     values ('CANCHA', 'Spoof', (select id from _z), '{FUTBOL_5}', -34.6, -58.4,
             'https://maps.app.goo.gl/abc', 'MAPS_LINK') $$,
  '42501', null, 'V-9 un pedido con link no puede traer coordenadas propias');
select throws_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats, lat, lng, maps_url, location_source)
     values ('CANCHA', 'GPS con link', (select id from _z), '{FUTBOL_5}', -34.6, -58.4,
             'https://maps.app.goo.gl/abc', 'GPS') $$,
  '23514', null, 'V-10 GPS no lleva link');
select throws_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats, lat, lng, location_source)
     values ('CANCHA', 'Fuera', (select id from _z), '{FUTBOL_5}', -10, -58.4, 'GPS') $$,
  '23514', null, 'V-11 coordenadas fuera de Argentina');
select throws_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats, lat, lng)
     values ('CANCHA', 'Sin origen', (select id from _z), '{FUTBOL_5}', -34.6, -58.4) $$,
  '23514', null, 'V-12 cancha sin origen de la ubicación');
select throws_ok(
  $$ insert into venue_requests (kind, name, zone_id, formats, lat, lng, location_source)
     values ('CANCHA', 'Admin falso', (select id from _z), '{FUTBOL_5}', -34.6, -58.4, 'ADMIN') $$,
  '42501', null, 'V-13 el usuario no puede marcar coordenadas como cargadas por un admin');

-- V-6: ya hay 2 pendientes; 3 más llegan a 5 y el 6.º se rechaza.
select lives_ok(
  $$ insert into venue_requests (kind, name, province) values
       ('CIUDAD', 'Recreo', 'Catamarca'), ('CIUDAD', 'Collucio', 'Formosa'), ('CIUDAD', 'Los Andes', 'Mendoza') $$,
  'V-6a hasta 5 pendientes entran');
select throws_like(
  $$ insert into venue_requests (kind, name, province) values ('CIUDAD', 'Sexta', 'Salta') $$,
  '%VENUE_REQUEST_LIMIT%', 'V-6b el 6.º pendiente se rechaza');

-- V-7
select set_config('request.jwt.claims',
  '{"sub":"0a000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from venue_requests), 0, 'V-7 no ve los pedidos ajenos');

-- V-8
select set_config('request.jwt.claims',
  '{"sub":"0a000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok($$ update venue_requests set status = 'APROBADO' $$, '42501', null,
  'V-8a no puede editar sus pedidos');
select throws_ok($$ delete from venue_requests $$, '42501', null,
  'V-8b no puede borrar sus pedidos');

select * from finish();
rollback;
