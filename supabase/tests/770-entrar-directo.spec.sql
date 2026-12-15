-- ============================================================
-- 770-entrar-directo — sin equipo y aceptado: entrás directo (pgTAP)
-- ============================================================
-- Cubre 20261215150000 (P3-52, mejora 7). Escribe las mismas filas que la app
-- ya instalada, con los permisos de cada usuario.
-- Leones (…221, capitán auth …0001), Tigres (…222, capitán auth …0004).
-- Jugador Mercado (ef88b757…), sin equipo. Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(23);

-- Grants de producción (deriva P2-7), como en 530.
grant select, insert, update on public.team_join_requests, public.market_team_post_applications,
  public.market_player_post_applications to authenticated;
grant insert on public.notifications to authenticated;
grant select on public.notifications, public.team_members, public.profiles, public.challenges, public.matches,
  public.team_stints, public.market_team_posts, public.market_player_posts to authenticated;

create function pg_temp.esta(p_team uuid) returns int language sql as $$
  select count(*)::int from public.team_members
   where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678' and team_id = p_team and role = 'JUGADOR' $$;
create function pg_temp.sacar() returns void language sql as $$
  delete from public.team_members where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678';
  delete from public.team_stints where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678';
  delete from public.team_join_requests where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678' $$;

select pg_temp.sacar();
insert into team_join_requests (id, team_id, profile_id) values
  ('77000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222221', 'ef88b757-4d4e-48b1-b300-51da1cb2e678'),
  ('77000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'ef88b757-4d4e-48b1-b300-51da1cb2e678');

-- ── «Sumarme» sin equipo ────────────────────────────────────────────────────
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
update team_join_requests set status = 'ACEPTADA' where id = '77000000-0000-0000-0000-000000000001';
insert into notifications (profile_id, type, title, body, data) values
  ('ef88b757-4d4e-48b1-b300-51da1cb2e678', 'SOLICITUD_UNION_ACEPTADA', '¡Solicitud aceptada!', 'confirmá tu traspaso',
   '{"team_id":"22222222-2222-2222-2222-222222222221","server_push":true}');
select tests.clear_auth();

select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 1, 'E-1 sin equipo: al aceptarlo entra como JUGADOR');
select is((select count(*)::int from team_stints where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678' and ended_at is null),
  1, 'E-2 se abre su ciclo en el equipo');
select results_eq(
  $$ select title, data->>'joined', body like '%traspaso%', pushed_at is null from notifications
      where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678' and data->>'team_id' = '22222222-2222-2222-2222-222222222221' $$,
  $$ values ('¡Ya estás en Los Leones FC!'::text, 'true'::text, false, true) $$,
  'E-3 el aviso de la app dice que ya entró, y el push sale por el servidor');

-- ── Con equipo: sigue D-18 ──────────────────────────────────────────────────
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000004');
update team_join_requests set status = 'ACEPTADA' where id = '77000000-0000-0000-0000-000000000002';
insert into notifications (profile_id, type, title, body, data) values
  ('ef88b757-4d4e-48b1-b300-51da1cb2e678', 'SOLICITUD_UNION_ACEPTADA', 'original', 'confirmá tu traspaso',
   '{"team_id":"22222222-2222-2222-2222-222222222222"}');
select tests.clear_auth();
select is(pg_temp.esta('22222222-2222-2222-2222-222222222222'), 0, 'E-4 con equipo no entra solo: confirma el traspaso');
select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 1, 'E-5 y sigue en su equipo');
select is((select body from notifications where title = 'original'), 'confirmá tu traspaso', 'E-6 con equipo el aviso no cambia');

-- ── Sin pedido, aceptar no suma ─────────────────────────────────────────────
delete from team_members where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678';
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
update team_join_requests set status = 'RECHAZADA' where id = '77000000-0000-0000-0000-000000000001';
update team_join_requests set status = 'ACEPTADA' where id = '77000000-0000-0000-0000-000000000001';
select throws_ok(
  $$ update team_join_requests set status = 'PENDIENTE' where id = '77000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'E-7 el capitán no puede reabrir el pedido de otro');
select throws_ok(
  $$ update team_join_requests set profile_id = '33333333-3333-3333-3333-000000000004' where id = '77000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'E-8 ni cambiar de quién es');
select tests.clear_auth();
select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 0, 'E-9 a quien se fue, el capitán no lo vuelve a sumar solo');

-- Si lo vuelve a pedir él, sí.
select tests.authenticate_as_profile((select auth_user_id from profiles where id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678'));
select lives_ok(
  $$ update team_join_requests set status = 'PENDIENTE' where id = '77000000-0000-0000-0000-000000000001' $$,
  'E-10 el jugador puede volver a pedir');
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
update team_join_requests set status = 'ACEPTADA' where id = '77000000-0000-0000-0000-000000000001';
select tests.clear_auth();
select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 1, 'E-11 y si lo aceptan de nuevo, entra');

-- ── Equipo dado de baja ─────────────────────────────────────────────────────
select pg_temp.sacar();
update teams set is_active = false where id = '22222222-2222-2222-2222-222222222222';
insert into team_join_requests (team_id, profile_id) values ('22222222-2222-2222-2222-222222222222', 'ef88b757-4d4e-48b1-b300-51da1cb2e678');
update team_join_requests set status = 'ACEPTADA' where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678';
select is(pg_temp.esta('22222222-2222-2222-2222-222222222222'), 0, 'E-12 a un equipo dado de baja no entra');
update teams set is_active = true where id = '22222222-2222-2222-2222-222222222222';

-- ── Aviso de equipo del Mercado ─────────────────────────────────────────────
select pg_temp.sacar();
insert into market_team_posts (id, team_id, created_by) values
  ('77000000-0000-0000-0000-0000000000a1', '22222222-2222-2222-2222-222222222221',
   (select profile_id from team_members where team_id = '22222222-2222-2222-2222-222222222221' and role = 'CAPITAN'));
insert into market_team_post_applications (id, post_id, profile_id) values
  ('77000000-0000-0000-0000-0000000000b1', '77000000-0000-0000-0000-0000000000a1', 'ef88b757-4d4e-48b1-b300-51da1cb2e678');

select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
update market_team_post_applications set status = 'ACEPTADA' where id = '77000000-0000-0000-0000-0000000000b1';
insert into team_join_requests (team_id, profile_id, status) values
  ('22222222-2222-2222-2222-222222222221', 'ef88b757-4d4e-48b1-b300-51da1cb2e678', 'ACEPTADA')
  on conflict (team_id, profile_id) do update
    set team_id = excluded.team_id, profile_id = excluded.profile_id, status = excluded.status;
insert into notifications (profile_id, type, title, body, data) values
  ('ef88b757-4d4e-48b1-b300-51da1cb2e678', 'POSTULACION_RESPONDIDA', '✅ Postulación aceptada', 'confirmá tu traspaso',
   '{"applicationId":"77000000-0000-0000-0000-0000000000b1","team_id":"22222222-2222-2222-2222-222222222221"}');
select throws_ok(
  $$ update market_team_post_applications set profile_id = '33333333-3333-3333-3333-000000000004' where id = '77000000-0000-0000-0000-0000000000b1' $$,
  '42501', null, 'E-13 el capitán no puede cambiar quién se postuló');
select tests.clear_auth();
select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 1, 'E-14 aceptado en el Mercado sin equipo: entra');
select is((select title from notifications where type = 'POSTULACION_RESPONDIDA' and data->>'applicationId' = '77000000-0000-0000-0000-0000000000b1'),
  '¡Ya estás en Los Leones FC!', 'E-15 y el aviso lo dice');

-- Se fue después de postularse: volver a aceptar la misma postulación no lo trae.
delete from team_members where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678';
update team_join_requests set status = 'ACEPTADA' where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678';
select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 0, 'E-16 una postulación vieja no lo vuelve a sumar');
update market_team_post_applications set created_at = now() + interval '1 minute' where id = '77000000-0000-0000-0000-0000000000b1';
update team_join_requests set status = 'ACEPTADA' where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678';
select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 1, 'E-17 si se postuló después de irse, sí');

-- ── El jugador acepta a un equipo ───────────────────────────────────────────
select pg_temp.sacar();
insert into market_player_posts (id, profile_id, post_type) values
  ('77000000-0000-0000-0000-0000000000c1', 'ef88b757-4d4e-48b1-b300-51da1cb2e678', 'BUSCA_PARTIDO'),
  ('77000000-0000-0000-0000-0000000000c2', 'ef88b757-4d4e-48b1-b300-51da1cb2e678', 'BUSCA_EQUIPO');
insert into market_player_post_applications (id, post_id, team_id, applicant_profile_id)
select x.id::uuid, x.post::uuid, '22222222-2222-2222-2222-222222222221', m.profile_id
  from (values ('77000000-0000-0000-0000-0000000000d1', '77000000-0000-0000-0000-0000000000c1'),
               ('77000000-0000-0000-0000-0000000000d2', '77000000-0000-0000-0000-0000000000c2')) x(id, post)
  join team_members m on m.team_id = '22222222-2222-2222-2222-222222222221' and m.role = 'CAPITAN';

select tests.authenticate_as_profile((select auth_user_id from profiles where id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678'));
select throws_ok(
  $$ update market_player_post_applications set team_id = '22222222-2222-2222-2222-222222222222' where id = '77000000-0000-0000-0000-0000000000d2' $$,
  '42501', null, 'E-18 el jugador no puede elegir otro equipo');
update market_player_post_applications set status = 'ACEPTADA' where id = '77000000-0000-0000-0000-0000000000d1';
select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 0, 'E-19 «busco partido» no suma al equipo');
update market_player_post_applications set status = 'ACEPTADA' where id = '77000000-0000-0000-0000-0000000000d2';
insert into notifications (profile_id, type, title, body, data)
select applicant_profile_id, 'POSTULACION_RESPONDIDA', '✅ Postulación aceptada', 'x', jsonb_build_object('applicationId', id)
  from market_player_post_applications where id = '77000000-0000-0000-0000-0000000000d2';
select tests.clear_auth();
select is(pg_temp.esta('22222222-2222-2222-2222-222222222221'), 1, 'E-20 «busco equipo» sin equipo: entra');
select is((select status::text from team_join_requests where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678'),
  'ACEPTADA', 'E-21 y queda en el historial de pedidos');
select ok((select title like '%se sumó a Los Leones FC!' from notifications where data->>'applicationId' = '77000000-0000-0000-0000-0000000000d2'),
  'E-22 al capitán le llega quién se sumó');

select ok(
  not has_function_privilege('authenticated', 'public.join_team_if_free(uuid, uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.join_team_if_free(uuid, uuid)', 'EXECUTE'),
  'E-23 la función que suma no se llama desde la app');

select * from finish();
rollback;
