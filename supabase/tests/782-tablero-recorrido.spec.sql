-- 782 — Recorrido, partidos trabados y días de Argentina (P3-70)
-- Se mide sobre un rango de 2031, sin datos del seed.
begin;
select plan(17);
create function pg_temp.j(p_zone text default null) returns jsonb language sql as $$ select public.dashboard_journey('2031-03-01', '2031-03-31', p_zone) $$;

update profiles set is_admin = true where auth_user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into teams (id, name, category, zone, preferred_format, created_at)
  select ('78200000-0000-0000-0000-00000000000' || n)::uuid, 'Recorrido ' || n, 'HOMBRES', 'Palermo', 'FUTBOL_5', '2031-03-10 12:00-03' from generate_series(1, 3) n;
insert into team_members (team_id, profile_id, role)
  select '78200000-0000-0000-0000-000000000001', id, 'JUGADOR' from (select p.id from profiles p join auth.users u on u.id = p.auth_user_id order by p.id limit 4) x;
insert into teams (name, category, zone, preferred_format, created_at) values ('Equipo de prueba', 'HOMBRES', 'Palermo', 'FUTBOL_5', '2031-03-10 12:00-03');
insert into teams (name, category, zone, preferred_format, created_at, tournament_only) values ('De torneo', 'HOMBRES', 'Palermo', 'FUTBOL_5', '2031-03-10 12:00-03', true);

insert into matches (id, team_a_id, team_b_id, status, format, match_type, created_at)
  select ('78200000-0000-0000-0000-0000000000a' || n)::uuid, '78200000-0000-0000-0000-000000000001', '78200000-0000-0000-0000-000000000002', (array['PENDIENTE','PENDIENTE','PENDIENTE','CONFIRMADO','FINALIZADO'])[n]::match_status, 'FUTBOL_5', 'AMISTOSO', '2031-03-12 12:00-03' from generate_series(1, 5) n;
insert into match_proposals (match_id, from_team_id, proposed_by, format, match_type, scheduled_at, duration_minutes, location, status)
  select ('78200000-0000-0000-0000-0000000000a' || n)::uuid, '78200000-0000-0000-0000-000000000001', (select id from profiles limit 1), 'FUTBOL_5', 'AMISTOSO', '2031-03-20 20:00-03', 60, 'Cancha', (array['','PENDIENTE','RECHAZADA','ACEPTADA','ACEPTADA'])[n]::proposal_status from generate_series(2, 5) n;
insert into challenges (from_team_id, to_team_id, status, created_by, created_at, updated_at, match_type)
  select '78200000-0000-0000-0000-000000000001', '78200000-0000-0000-0000-000000000003', s::challenge_status, (select id from profiles limit 1), '2031-03-05 12:00-03', '2031-03-05 12:00-03'::timestamptz + d * interval '1 day', 'AMISTOSO'
    from (values ('RECHAZADA', 3), ('RECHAZADA', 1), ('ACEPTADA', 1), ('CANCELADA', 1)) v(s, d);
-- Las cuentas del seed son de prueba y no se cuentan: esta pasa a ser real.
update auth.users set email = 'capitan@ejemplo.com' where id = 'aaaaaaaa-0000-0000-0000-000000000004';
insert into app_logs (level, message, details, user_id, created_at)
  select 'info', 'organizador.web', jsonb_build_object('event', e), 'aaaaaaaa-0000-0000-0000-000000000004', '2031-03-10 12:00-03' from unnest(array['ingreso','resultado','resultado','planilla','placa']) e;

select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000004');
select throws_ok('select public.dashboard_journey()', 'P0001', null, 'J-1 solo administradores');
select throws_ok('select * from public.dashboard_stuck_matches()', 'P0001', null, 'J-2 los trabados también');
select throws_ok('select * from public.dashboard_test_profiles()', '42501', null, 'J-3 la lista de cuentas de prueba es interna');

select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
select is(jsonb_build_object('t', pg_temp.j() -> 'teams', 'd', pg_temp.j() -> 'teams_2plus', 'm', pg_temp.j() -> 'teams_ready'), '{"t":3,"d":1,"m":1}'::jsonb, 'J-4 equipos: sin los de prueba ni los de torneo');
select is(pg_temp.j() -> 'matches', '{"agreed":5,"proposed":4,"confirmed":2,"played":1}'::jsonb, 'J-5 partidos comunes por paso');
select is(pg_temp.j() -> 'challenges', '{"sent":4,"accepted":1,"unanswered":1,"rejected":1,"cancelled":1,"waiting":0}'::jsonb, 'J-6 vencido y rechazado se cuentan aparte');
select is((pg_temp.j('Otra zona') ->> 'teams')::int, 0, 'J-7 filtra por zona');
select is(pg_temp.j('Palermo') -> 'accounts', 'null'::jsonb, 'J-8 con zona no se cuentan cuentas sin perfil');
select is((pg_temp.j() ->> 'accounts')::int, 0, 'J-9 sin zona, sí');
select throws_ok($$select public.dashboard_journey('2031-02-02', '2031-02-01')$$, 'P0001', null, 'J-10 rango al revés');
select is((select string_agg(reason, ',' order by match_id) from public.dashboard_stuck_matches() where team_a = 'Recorrido 1'), 'SIN_PROPUESTA,SIN_RESPUESTA,RECHAZADA', 'J-11 cada trabado con su motivo');
select is((select members_a || '/' || members_b || '/' || needed from public.dashboard_stuck_matches() where match_id = '78200000-0000-0000-0000-0000000000a1'), '4/0/4', 'J-12 y cuántos jugadores tiene');
select is(pg_temp.j() -> 'organizer_web', '{"people":1,"visits":1,"results":2,"sheets":1,"cards":1}'::jsonb, 'J-13 uso del panel de organizadores');

-- Días de Argentina: las 22:30 del 31/3 todavía son el 31/3 (en UTC ya es 1/4)
select tests.clear_auth();
insert into teams (name, category, zone, preferred_format, created_at) values ('Trasnoche', 'HOMBRES', 'Palermo', 'FUTBOL_5', '2031-03-31 22:30-03');
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
select is((pg_temp.j() ->> 'teams')::int, 4, 'D-1 a la noche sigue siendo el mismo día');
select is((select teams::int from public.dashboard_growth_timeseries('2031-03-31', '2031-04-01') where day = '2031-03-31'), 1, 'D-2 también en Crecimiento');
select is((select sum(matches_created)::int from public.dashboard_activity_timeseries('2031-03-01', '2031-03-31')), 5, 'D-3 Actividad cuenta los comunes');
select tests.clear_auth();
select is((select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and proname like 'dashboard\_%' and proname <> 'dashboard_test_profiles'
            and not coalesce(proconfig::text, '') ilike '%America/Argentina/Buenos_Aires%'), 0, 'D-4 ninguna función del panel quedó en UTC');

select * from finish();
rollback;
