-- ============================================================
-- 711-venue-requests-admin — RPCs de admin, avisos y resumen diario (pgTAP)
-- ============================================================
-- Cubre 20261210190100. Fixtures de seed_testing:
--   · admin_global (perfil …0b01, auth …0a01) resuelve. El seed tiene 2 admins.
--   · cap_alfa     (perfil …0b02, auth …0a02) pide; tampoco es admin.
-- Pedidos (insertados como dueño de la tabla):
--   r1 cancha con GPS (se aprueba) · r2 cancha solo con link (ubicación)
--   r3 cancha con GPS (se vincula)  · r4 cancha con GPS (se rechaza)
--   r5 ciudad (se marca cargada)
-- Canchas: «Cerca» a ~100 m de r1 y «Lejos» a ~500 m.
--
--   A-1  todas las RPCs exigen is_admin.
--   A-2  la lista trae a quien pidió y las canchas a < 300 m.
--   A-3  aprobar crea la cancha corregida, resuelve y avisa.
--   A-4  aprobar dos veces → NOT_PENDING y una sola cancha.
--   A-5  sin coordenadas no se aprueba; fuera de Argentina no se guarda.
--   A-6  vincular y rechazar resuelven y avisan; rechazar pide motivo.
--   A-7  ciudad y cancha no se cruzan; ciudad cargada avisa.
--   A-8  el resumen avisa a cada admin solo si hay pendientes.
--   A-9  el resumen no lo ejecuta authenticated y el cron corre a las 14 UTC.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(34);

create temp table _z on commit drop as
  select (select id from zones order by name limit 1) as z1,
         (select id from zones order by name offset 1 limit 1) as z2;

insert into venues (id, name, address, zone_id, lat, lng, formats) values
  ('0f710000-0000-0000-0000-0000000000a1', 'Cerca', 'Calle 1', (select z1 from _z), -34.6009, -58.4000, '{FUTBOL_5}'),
  ('0f710000-0000-0000-0000-0000000000a2', 'Lejos', 'Calle 2', (select z1 from _z), -34.6045, -58.4000, '{FUTBOL_5}');

insert into venue_requests (id, profile_id, kind, name, zone_id, formats, lat, lng, location_source, maps_url, province) values
  ('0f710000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000002', 'CANCHA', 'cancha r1',
   (select z1 from _z), '{FUTBOL_5}', -34.6000, -58.4000, 'GPS', null, null),
  ('0f710000-0000-0000-0000-000000000002', '0b000000-0000-0000-0000-000000000002', 'CANCHA', 'cancha r2',
   (select z1 from _z), '{FUTBOL_5}', null, null, 'MAPS_LINK', 'https://maps.app.goo.gl/abc', null),
  ('0f710000-0000-0000-0000-000000000003', '0b000000-0000-0000-0000-000000000002', 'CANCHA', 'cancha r3',
   (select z1 from _z), '{FUTBOL_5}', -34.6000, -58.4000, 'GPS', null, null),
  ('0f710000-0000-0000-0000-000000000004', '0b000000-0000-0000-0000-000000000002', 'CANCHA', 'cancha r4',
   (select z1 from _z), '{FUTBOL_5}', -34.6000, -58.4000, 'GPS', null, null),
  ('0f710000-0000-0000-0000-000000000005', '0b000000-0000-0000-0000-000000000002', 'CIUDAD', 'Recreo',
   null, '{}', null, null, null, null, 'Catamarca');

create temp table _ids on commit drop as select
  '0f710000-0000-0000-0000-000000000001'::uuid as r1,
  '0f710000-0000-0000-0000-000000000002'::uuid as r2,
  '0f710000-0000-0000-0000-000000000003'::uuid as r3,
  '0f710000-0000-0000-0000-000000000004'::uuid as r4,
  '0f710000-0000-0000-0000-000000000005'::uuid as r5;
grant select on _z, _ids to authenticated;

-- ── A-1: un usuario común no puede ─────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"0a000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

select throws_like($$ select public.admin_list_venue_requests() $$, '%NOT_AUTHORIZED%', 'A-1 list');
select throws_like($$ select public.admin_count_pending_venue_requests() $$, '%NOT_AUTHORIZED%', 'A-1 count');
select throws_like($$ select public.admin_set_venue_request_location((select r2 from _ids), -34.6, -58.4) $$,
  '%NOT_AUTHORIZED%', 'A-1 set location');
select throws_like($$ select public.admin_approve_venue_request((select r1 from _ids), 'x', null, (select z1 from _z), '{FUTBOL_5}') $$,
  '%NOT_AUTHORIZED%', 'A-1 approve');
select throws_like($$ select public.admin_link_venue_request((select r3 from _ids), '0f710000-0000-0000-0000-0000000000a1') $$,
  '%NOT_AUTHORIZED%', 'A-1 link');
select throws_like($$ select public.admin_reject_venue_request((select r4 from _ids), 'no') $$,
  '%NOT_AUTHORIZED%', 'A-1 reject');
select throws_like($$ select public.admin_resolve_city_request((select r5 from _ids), (select z1 from _z)) $$,
  '%NOT_AUTHORIZED%', 'A-1 resolve city');

-- ── Desde acá, admin ────────────────────────────────────────────────────────
select set_config('request.jwt.claims',
  '{"sub":"0a000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

-- A-2
select is(
  (select e->'requester'->>'username' from jsonb_array_elements(public.admin_list_venue_requests()) e
    where (e->>'id')::uuid = (select r1 from _ids)),
  'cap_alfa', 'A-2 la lista trae quién pidió');
select is(
  (select array_agg(n->>'name' order by n->>'name')
     from jsonb_array_elements(public.admin_list_venue_requests()) e,
          jsonb_array_elements(e->'nearby') n
    where (e->>'id')::uuid = (select r1 from _ids)),
  array['Cerca'], 'A-2 cercanas: solo la de ~100 m');
select is(public.admin_count_pending_venue_requests(), 5, 'A-2 cuenta 5 pendientes');

-- A-3
select isnt(
  public.admin_approve_venue_request((select r1 from _ids), 'Cancha Corregida', 'Calle 123',
                                     (select z2 from _z), '{FUTBOL_5,FUTBOL_7}'),
  null, 'A-3 aprobar devuelve el id de la cancha');

-- A-4
select throws_like(
  $$ select public.admin_approve_venue_request((select r1 from _ids), 'Otra', null, (select z1 from _z), '{FUTBOL_5}') $$,
  '%NOT_PENDING%', 'A-4 aprobar dos veces → NOT_PENDING');

-- A-5
select throws_like(
  $$ select public.admin_approve_venue_request((select r2 from _ids), 'cancha r2', null, (select z1 from _z), '{FUTBOL_5}') $$,
  '%LOCATION_REQUIRED%', 'A-5 sin coordenadas no se aprueba');
select throws_like(
  $$ select public.admin_set_venue_request_location((select r2 from _ids), -10, -58) $$,
  '%OUT_OF_RANGE%', 'A-5 fuera de Argentina no se guarda');
select lives_ok(
  $$ select public.admin_set_venue_request_location((select r2 from _ids), -34.61, -58.41, 'MAPS_LINK');
     select public.admin_approve_venue_request((select r2 from _ids), 'cancha r2', null, (select z1 from _z), '{FUTBOL_5}') $$,
  'A-5 con coordenadas del link se aprueba');

-- A-6
select lives_ok(
  $$ select public.admin_link_venue_request((select r3 from _ids), '0f710000-0000-0000-0000-0000000000a1') $$,
  'A-6 vincular');
select throws_like(
  $$ select public.admin_reject_venue_request((select r4 from _ids), '  ') $$,
  '%REASON_REQUIRED%', 'A-6 rechazar sin motivo');
select lives_ok(
  $$ select public.admin_reject_venue_request((select r4 from _ids), 'No es una cancha de fútbol') $$,
  'A-6 rechazar con motivo');

-- A-7
select throws_like(
  $$ select public.admin_resolve_city_request((select r4 from _ids), (select z1 from _z)) $$,
  '%WRONG_KIND%', 'A-7 marcar ciudad sobre una cancha');
select throws_like(
  $$ select public.admin_approve_venue_request((select r5 from _ids), 'x', null, (select z1 from _z), '{FUTBOL_5}') $$,
  '%WRONG_KIND%', 'A-7 aprobar cancha sobre una ciudad');
select lives_ok(
  $$ select public.admin_resolve_city_request((select r5 from _ids), (select z1 from _z)) $$,
  'A-7 ciudad cargada');

-- ── Verificaciones como dueño ───────────────────────────────────────────────
reset role;

select results_eq(
  $$ select v.name, v.address, v.zone_id, v.formats::text, v.lat, v.lng, v.is_active
       from venue_requests r join venues v on v.id = r.venue_id
      where r.id = (select r1 from _ids) $$,
  $$ values ('Cancha Corregida'::text, 'Calle 123'::text, (select z2 from _z), '{FUTBOL_5,FUTBOL_7}'::text,
             -34.6000000::numeric, -58.4000000::numeric, true) $$,
  'A-3 la cancha queda con lo corregido y las coordenadas del pedido');
select results_eq(
  $$ select status, resolved_by, resolved_at is not null from venue_requests where id = (select r1 from _ids) $$,
  $$ values ('APROBADO'::text, '0b000000-0000-0000-0000-000000000001'::uuid, true) $$,
  'A-3 el pedido queda APROBADO por el admin');
select is((select count(*)::int from venues where name in ('Cancha Corregida', 'Otra')), 1,
  'A-4 una sola cancha creada');
select is(
  (select array_agg(r.status order by r.id) from venue_requests r
    where r.id in ((select r3 from _ids), (select r4 from _ids), (select r5 from _ids))),
  array['YA_EXISTIA', 'RECHAZADO', 'APROBADO'], 'A-6/A-7 estados finales (r3, r4, Recreo)');

-- Un aviso por pedido resuelto (r1, r2, r3, r4, r5), todos a cap_alfa.
select is(
  (select count(distinct data->>'request_id')::int from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000002'
      and type = 'ANUNCIO' and data->>'kind' = 'venue_request_result'),
  5, 'A-3/A-6/A-7 un aviso a quien pidió por cada resolución');
select ok(
  (select body like '%No es una cancha de fútbol%' from notifications
    where data->>'request_id' = (select r4 from _ids)::text),
  'A-6 el aviso de rechazo lleva el motivo');

-- A-8
insert into venue_requests (profile_id, kind, name, province) values
  ('0b000000-0000-0000-0000-000000000002', 'CIUDAD', 'Collucio', 'Formosa'),
  ('0b000000-0000-0000-0000-000000000002', 'CIUDAD', 'Los Andes', 'Mendoza');
select is(public.notify_admins_venue_requests(), 2, 'A-8 avisa a los 2 admins');
select is(
  (select count(*)::int from notifications
    where data->>'kind' = 'venue_requests_digest' and title like '%2 pedidos%'
      and profile_id in (select id from profiles where is_admin)),
  2, 'A-8 el resumen dice cuántos pedidos hay');
update venue_requests set status = 'RECHAZADO' where status = 'PENDIENTE';
select is(public.notify_admins_venue_requests(), 0, 'A-8 sin pendientes no avisa');

-- A-9
select ok(
  not has_function_privilege('authenticated', 'public.notify_admins_venue_requests()', 'execute')
  and exists (select 1 from cron.job where jobname = 'notify-admins-venue-requests' and schedule = '0 14 * * *'),
  'A-9 resumen solo por cron, a las 14 UTC');

-- A-10 / A-11 (revisión final): el admin corrige coordenadas antes de aprobar,
-- y el pedido dice de dónde salieron.
insert into venue_requests (id, profile_id, kind, name, zone_id, formats, lat, lng, location_source) values
  ('0f710000-0000-0000-0000-000000000006', '0b000000-0000-0000-0000-000000000002', 'CANCHA', 'cancha r6',
   (select z1 from _z), '{FUTBOL_5}', -34.6000, -58.4000, 'GPS');
set local role authenticated;
select lives_ok(
  $$ select public.admin_set_venue_request_location('0f710000-0000-0000-0000-000000000006', -34.65, -58.45);
     select public.admin_approve_venue_request('0f710000-0000-0000-0000-000000000006', 'cancha r6', null,
                                               (select z1 from _z), '{FUTBOL_5}') $$,
  'A-10 el admin corrige las coordenadas de un pedido con GPS y lo aprueba');
reset role;
select results_eq(
  $$ select r.location_source, v.lat, v.lng from venue_requests r join venues v on v.id = r.venue_id
      where r.id = '0f710000-0000-0000-0000-000000000006' $$,
  $$ values ('ADMIN'::text, -34.6500000::numeric, -58.4500000::numeric) $$,
  'A-10 la cancha queda donde la puso el admin y el pedido lo dice');
select is((select location_source from venue_requests where id = (select r2 from _ids)), 'MAPS_LINK',
  'A-11 las coordenadas resueltas desde el link quedan como MAPS_LINK');

select * from finish();
rollback;
