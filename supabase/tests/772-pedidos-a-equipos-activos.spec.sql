-- ============================================================
-- 772-pedidos-a-equipos-activos — lista con capitanes activos y pedidos que
-- vencen a los 7 días (pgTAP)
-- ============================================================
-- Cubre 20261222120000 (P3-52, mejora 9). Se pasan Alfa (…a0, 5 de 5 en F5;
-- capitán …0002, subcapitán …0006), Beta (…b0, 3 de 5; capitán …0003,
-- jugador …0007) y Gamma (…c0, 1 de 7; capitán …0008) a una zona propia.
-- Consulta free_agent (…0010, sin equipo). Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(18);

update teams set zone = 'Zona 772'
 where id in ('0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', '0c000000-0000-0000-0000-0000000000c0');
delete from app_logs where message = 'Apertura del día';

create function pg_temp.abre(p_profile uuid, p_hace interval) returns void language sql as $$
  insert into public.app_logs (level, message, details, user_id, created_at)
  select 'info', 'Apertura del día', '{}'::jsonb, p.auth_user_id, now() - p_hace
    from public.profiles p where p.id = p_profile $$;

create function pg_temp.lista(p_auth uuid) returns text language plpgsql as $$
declare v text;
begin
  perform tests.authenticate_as_profile(p_auth);
  select coalesce(string_agg(name || ':' || members || '/' || missing, ',' order by ord), '')
    into v
    from (select l.*, row_number() over () as ord from public.teams_looking_for_players('Zona 772') l) x;
  perform tests.clear_auth();
  return v;
end $$;

-- ─── Lista ───────────────────────────────────────────────────────────────────
select is(pg_temp.lista('0a000000-0000-0000-0000-000000000010'), '', 'L-1 sin aperturas de capitanes no muestra nada');

select pg_temp.abre('0b000000-0000-0000-0000-000000000007', '1 day');
select is(pg_temp.lista('0a000000-0000-0000-0000-000000000010'), '', 'L-2 que abra un jugador no cuenta');

select pg_temp.abre('0b000000-0000-0000-0000-000000000003', '3 days');
select pg_temp.abre('0b000000-0000-0000-0000-000000000008', '20 days');
select is(pg_temp.lista('0a000000-0000-0000-0000-000000000010'), 'Beta United:3/2',
  'L-3 solo equipos con capitán activo en 14 días');

select pg_temp.abre('0b000000-0000-0000-0000-000000000008', '1 day');
select is(pg_temp.lista('0a000000-0000-0000-0000-000000000010'), 'Beta United:3/2,Gamma Nuevo:1/6',
  'L-4 primero el que tiene más jugadores');

select pg_temp.abre('0b000000-0000-0000-0000-000000000006', '1 day');
select is(pg_temp.lista('0a000000-0000-0000-0000-000000000010'), 'Beta United:3/2,Gamma Nuevo:1/6',
  'L-5 un equipo completo no aparece aunque su subcapitán esté activo');

select is(pg_temp.lista('0a000000-0000-0000-0000-000000000003'), 'Gamma Nuevo:1/6',
  'L-6 no muestra los equipos de quien consulta');

update teams set tournament_only = true where id = '0c000000-0000-0000-0000-0000000000c0';
select is(pg_temp.lista('0a000000-0000-0000-0000-000000000010'), 'Beta United:3/2',
  'L-7 no muestra equipos de torneo');
update teams set tournament_only = false where id = '0c000000-0000-0000-0000-0000000000c0';

select ok(
  not has_function_privilege('anon', 'public.teams_looking_for_players(text, integer)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.teams_looking_for_players(text, integer)', 'EXECUTE'),
  'L-8 la lista es solo para usuarios con sesión');

-- ─── Vencimiento ─────────────────────────────────────────────────────────────
alter table team_join_requests disable trigger team_join_requests_updated_at;
delete from team_join_requests where status = 'PENDIENTE';
delete from app_logs where message = 'Pedido de ingreso vencido';

insert into team_join_requests (id, team_id, profile_id, updated_at) values
  -- free_agent, sin equipo: dos pedidos vencidos
  ('78200000-0000-0000-0000-000000000001', '0c000000-0000-0000-0000-0000000000b0', '0b000000-0000-0000-0000-000000000010', now() - interval '8 days'),
  ('78200000-0000-0000-0000-000000000002', '0c000000-0000-0000-0000-0000000000c0', '0b000000-0000-0000-0000-000000000010', now() - interval '10 days'),
  -- player_market, sin equipo: todavía no vence
  ('78200000-0000-0000-0000-000000000003', '0c000000-0000-0000-0000-0000000000b0', 'ef88b757-4d4e-48b1-b300-51da1cb2e678', now() - interval '6 days'),
  -- cap_gamma, con equipo: vence sin aviso
  ('78200000-0000-0000-0000-000000000004', '0c000000-0000-0000-0000-0000000000a0', '0b000000-0000-0000-0000-000000000008', now() - interval '9 days');

select is(public.expire_join_requests(), 3, 'E-1 vencen los pedidos con más de 7 días');

select results_eq(
  $$ select type::text, title, body, data->>'url', data->>'count', data ? 'team_id'
       from notifications
      where profile_id = '0b000000-0000-0000-0000-000000000010' and data->>'kind' = 'join_request_expired' $$,
  $$ values ('ANUNCIO', '⏳ 2 equipos no respondieron tus pedidos',
             'Pasó una semana sin respuesta, así que cerramos los pedidos. Mirá los equipos de tu zona cuyos capitanes están usando la app.',
             'tornear://team-join', '2', false) $$,
  'E-2 un solo aviso con todos sus pedidos, que abre «Sumarme a un equipo» y no lleva team_id');

select is((select count(*)::int from notifications
            where profile_id = '0b000000-0000-0000-0000-000000000008' and data->>'kind' = 'join_request_expired'),
          0, 'E-3 a quien ya tiene equipo no se le avisa');

select results_eq(
  $$ select id from team_join_requests where id::text like '78200000-%' order by id $$,
  $$ values ('78200000-0000-0000-0000-000000000003'::uuid) $$,
  'E-4 los vencidos se borran; el de 6 días sigue');

select results_eq(
  $$ select details->>'request_id', details->>'notified' from app_logs
      where message = 'Pedido de ingreso vencido' order by details->>'request_id' $$,
  $$ values ('78200000-0000-0000-0000-000000000001', 'true'),
            ('78200000-0000-0000-0000-000000000002', 'true'),
            ('78200000-0000-0000-0000-000000000004', 'false') $$,
  'E-5 cada pedido vencido queda registrado');

select is(public.expire_join_requests(), 0, 'E-6 otra corrida enseguida no hace nada');

update team_join_requests set updated_at = now() - interval '8 days' where id = '78200000-0000-0000-0000-000000000003';
select is(public.expire_join_requests(), 1, 'E-7 al cumplir 7 días vence');
select results_eq(
  $$ select title, body from notifications
      where profile_id = 'ef88b757-4d4e-48b1-b300-51da1cb2e678' and data->>'kind' = 'join_request_expired' $$,
  $$ values ('⏳ Beta United no respondió tu pedido',
             'Pasó una semana sin respuesta, así que cerramos el pedido. Mirá los equipos de tu zona cuyos capitanes están usando la app.') $$,
  'E-8 con un solo pedido nombra al equipo');

-- Los aceptados y rechazados no se tocan.
update team_join_requests set updated_at = now() - interval '30 days' where id = '0e000000-0000-0000-0000-0000000000f3';
select public.expire_join_requests();
select ok(exists(select 1 from team_join_requests where id = '0e000000-0000-0000-0000-0000000000f3'),
  'E-9 un pedido rechazado viejo no se borra');

select ok(
  not has_function_privilege('anon', 'public.expire_join_requests()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.expire_join_requests()', 'EXECUTE')
  and exists(select 1 from cron.job where jobname = 'expire-join-requests' and schedule = '0 14,21 * * *'),
  'E-10 solo la corre el cron, a las 11 y a las 18');

select * from finish();
rollback;
