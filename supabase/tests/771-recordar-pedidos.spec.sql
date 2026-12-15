-- ============================================================
-- 771-recordar-pedidos — pedidos de ingreso sin responder (pgTAP)
-- ============================================================
-- Cubre 20261215160000 (P3-52, mejora 8). Alfa FC (…a0: capitán …0002 y
-- subcapitán …0006), Gamma (…c0: capitán …0008). `updated_at` se pisa con el
-- trigger apagado. Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(18);

alter table team_join_requests disable trigger team_join_requests_updated_at;
delete from team_join_requests where status = 'PENDIENTE';

create function pg_temp.avisos(p uuid) returns int language sql as $$
  select count(*)::int from public.notifications where profile_id = p and data->>'kind' = 'join_request_reminder' $$;
-- Adelantar el reloj: se corre todo lo anterior hacia atrás.
create function pg_temp.pasan(p interval) returns void language sql as $$
  update public.team_join_requests set updated_at = updated_at - p where status = 'PENDIENTE';
  update public.join_request_nudges set sent_at = sent_at - p $$;

update profiles set full_name = 'Jugador Mercado' where id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678';
update profiles set full_name = 'Agente Libre' where id = '0b000000-0000-0000-0000-000000000010';
insert into team_join_requests (id, team_id, profile_id, updated_at) values
  ('78000000-0000-0000-0000-000000000001', '0c000000-0000-0000-0000-0000000000a0', 'ef88b757-4d4e-48b1-b300-51da1cb2e678', now() - interval '23 hours');

select is(public.remind_join_requests(), 0, 'R-1 antes de las 24 h no avisa');

select pg_temp.pasan('2 hours');
insert into team_join_requests (id, team_id, profile_id, updated_at) values
  ('78000000-0000-0000-0000-000000000002', '0c000000-0000-0000-0000-0000000000a0', '0b000000-0000-0000-0000-000000000010', now() - interval '1 hour');
select is(public.remind_join_requests(), 2, 'R-2 a las 24 h avisa al capitán y al subcapitán');
select results_eq(
  $$ select type::text, title, body, data->>'team_id', data->>'url' from notifications
      where profile_id = '0b000000-0000-0000-0000-000000000002' and data->>'kind' = 'join_request_reminder' $$,
  $$ values ('ANUNCIO', '⏳ 2 jugadores esperan tu respuesta',
             'Jugador Mercado y Agente Libre quieren sumarse a Alfa FC. Aceptá o rechazá desde la gestión del equipo.',
             '0c000000-0000-0000-0000-0000000000a0', 'tornear://team-manage?teamId=0c000000-0000-0000-0000-0000000000a0') $$,
  'R-3 uno solo por persona, con todos sus pedidos');
select is(pg_temp.avisos('0b000000-0000-0000-0000-000000000004'), 0, 'R-4 a un jugador del equipo no le llega');
select is(public.remind_join_requests(), 0, 'R-5 otra corrida enseguida no repite');

select pg_temp.pasan('25 hours');
select is(public.remind_join_requests(), 0, 'R-6 al otro día no insiste (el segundo pedido ya salió en el primero)');

select pg_temp.pasan('47 hours');
select is(public.remind_join_requests(), 2, 'R-7 a los 4 días manda el segundo');
select pg_temp.pasan('24 hours');
select is(public.remind_join_requests(), 2, 'R-8 el pedido que cumple 4 días un día después tiene el suyo');
select pg_temp.pasan('30 days');
select is(public.remind_join_requests(), 0, 'R-9 después del segundo no insiste más');

-- Volver a pedirlo empieza de nuevo.
update team_join_requests set updated_at = now() - interval '25 hours' where id = '78000000-0000-0000-0000-000000000001';
select is(public.remind_join_requests(), 2, 'R-10 si lo rechazan y lo vuelve a pedir, cuenta de nuevo');

-- Máximo uno por persona por día, aunque llegue a las 24 h otro pedido.
insert into team_join_requests (id, team_id, profile_id, updated_at) values
  ('78000000-0000-0000-0000-000000000003', '0c000000-0000-0000-0000-0000000000a0', '33333333-3333-3333-3333-000000000004', now() - interval '25 hours');
select is(public.remind_join_requests(), 0, 'R-11 uno por persona por día');
select pg_temp.pasan('24 hours');
select is(public.remind_join_requests(), 2, 'R-12 y al otro día sale');

-- Pedido muy viejo en la primera pasada: uno solo, no los dos seguidos.
delete from team_join_requests where status = 'PENDIENTE';
insert into team_join_requests (id, team_id, profile_id, updated_at) values
  ('78000000-0000-0000-0000-000000000004', '0c000000-0000-0000-0000-0000000000c0', 'ef88b757-4d4e-48b1-b300-51da1cb2e678', now() - interval '20 days');
select is(public.remind_join_requests(), 1, 'R-13 un pedido viejo recibe el primero');
select pg_temp.pasan('24 hours');
select is(public.remind_join_requests(), 0, 'R-14 y al otro día no recibe el segundo');

-- Equipo de baja.
select pg_temp.pasan('10 days');
update teams set is_active = false where id = '0c000000-0000-0000-0000-0000000000c0';
select is(public.remind_join_requests(), 0, 'R-15 a un equipo dado de baja no se le avisa');

select ok(
  not has_function_privilege('anon', 'public.remind_join_requests()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.remind_join_requests()', 'EXECUTE')
  and not has_table_privilege('anon', 'public.join_request_nudges', 'SELECT')
  and not has_table_privilege('authenticated', 'public.join_request_nudges', 'SELECT')
  and not has_table_privilege('authenticated', 'public.join_request_nudges', 'INSERT'),
  'R-16 ni la función ni la tabla se tocan desde la app');
select results_eq(
  $$ select schedule, command from cron.job where jobname = 'remind-join-requests' $$,
  $$ values ('0 14,21 * * *'::text, 'SELECT public.remind_join_requests()'::text) $$,
  'R-17 el cron corre a las 14 y 21 UTC (11 y 18 h)');

-- PostgREST toma como puente a una tabla con claves foráneas a dos tablas, y
-- `team_join_requests` → `profiles(...)` (gestión del equipo) queda ambiguo.
select is(
  (select count(*)::int from pg_constraint
    where contype = 'f' and conrelid = 'public.join_request_nudges'::regclass and confrelid = 'public.profiles'::regclass),
  0, 'R-18 no abre un segundo camino entre pedidos y perfiles (20261215170000)');

select * from finish();
rollback;
