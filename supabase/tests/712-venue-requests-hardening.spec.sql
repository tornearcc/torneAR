-- ============================================================
-- 712-venue-requests-hardening — ajustes de la revisión final (pgTAP)
-- ============================================================
-- Cubre 20261210230100. Fixtures de seed_testing:
--   · admin_global (perfil …0b01, auth …0a01).
--   · cap_alfa     (perfil …0b02, auth …0a02), pide.
--
--   H-1  la fecha del pedido la pone el servidor, no el cliente.
--   H-2  authenticated no ejecuta los helpers internos.
--   H-3  el límite de 5 se toma con un lock por persona (pedidos simultáneos).
--   H-4  una ciudad no se marca cargada con una zona inactiva.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(7);

create temp table _z on commit drop as
  select (select id from zones where is_active order by name limit 1) as z1;
grant select on _z to authenticated;

-- ── H-1 ─────────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"0a000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

insert into venue_requests (id, kind, name, zone_id, formats, lat, lng, location_source, created_at)
values ('0f712000-0000-0000-0000-000000000001', 'CANCHA', 'Vieja', (select z1 from _z), '{FUTBOL_5}',
        -34.6, -58.4, 'GPS', '2020-01-01T00:00:00Z');

select tests.clear_auth();

select ok(
  (select created_at > now() - interval '1 minute'
     from venue_requests where id = '0f712000-0000-0000-0000-000000000001'),
  'H-1: el created_at que manda el cliente se ignora');

-- ── H-2 ─────────────────────────────────────────────────────────────────────
select ok(not has_function_privilege('authenticated', 'public.venue_request_require_admin()', 'execute'),
  'H-2a: authenticated no ejecuta venue_request_require_admin');
select ok(not has_function_privilege('authenticated', 'public.venue_request_lock_pending(uuid, text)', 'execute'),
  'H-2b: authenticated no ejecuta venue_request_lock_pending');
select ok(not has_function_privilege('authenticated',
  'public.venue_request_notify(public.venue_requests, text, text, text)', 'execute'),
  'H-2c: authenticated no ejecuta venue_request_notify');

-- ── H-3 ─────────────────────────────────────────────────────────────────────
select ok(
  (select prosrc like '%pg_advisory_xact_lock%' from pg_proc
    where proname = 'venue_requests_enforce_limit' and pronamespace = 'public'::regnamespace),
  'H-3: el límite toma un lock por persona antes de contar');

-- ── H-4 ─────────────────────────────────────────────────────────────────────
insert into zones (id, name, slug, is_active) values
  ('0f712000-0000-0000-0000-0000000000f1', '__Zona Apagada', '__zona-apagada', false);
insert into venue_requests (id, profile_id, kind, name, province) values
  ('0f712000-0000-0000-0000-000000000002', '0b000000-0000-0000-0000-000000000002', 'CIUDAD', 'Apagada', 'Catamarca');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"0a000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select throws_like(
  $$ select public.admin_resolve_city_request('0f712000-0000-0000-0000-000000000002',
                                              '0f712000-0000-0000-0000-0000000000f1') $$,
  'ZONE_REQUIRED%', 'H-4a: con una zona inactiva no se marca cargada');

select tests.clear_auth();

select is(
  (select status from venue_requests where id = '0f712000-0000-0000-0000-000000000002'),
  'PENDIENTE', 'H-4b: el pedido sigue pendiente');

select * from finish();
rollback;
