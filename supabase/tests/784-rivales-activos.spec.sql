-- 784 · Rivales activos (P3-73, migración 20261229040000). BEGIN…ROLLBACK.
begin;
select plan(17);

insert into zones (id, name, slug, is_active) values ('0a784000-0000-0000-0000-000000000001', 'RA Centro', 'ra-centro', true);
insert into venues (id, name, address, zone_id, lat, lng, formats, is_active) values
  ('0f784000-0000-0000-0000-000000000001', 'Cancha RA', 'Calle 1', '0a784000-0000-0000-0000-000000000001', -50.0000, -70.0000, '{FUTBOL_5}', true);
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', ('0b784000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'authenticated', 'authenticated', 'ra' || g || '@test.local', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '' from generate_series(1, 7) g;
insert into profiles (id, auth_user_id, username, full_name, zone)
select ('0c784000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, ('0b784000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'ra_' || g, 'RA ' || g, 'RA Centro' from generate_series(1, 7) g;
insert into teams (id, name, category, zone, preferred_format, elo_rating, created_at)
select ('0d784000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'Activos ' || g, 'HOMBRES', 'RA Centro', 'FUTBOL_5', 1000 + g, now() - interval '60 days' from generate_series(1, 6) g;
insert into team_members (team_id, profile_id, role, joined_at)
select ('0d784000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, ('0c784000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid, 'CAPITAN', now() - interval '60 days' from generate_series(1, 6) g;
-- El 7 es un jugador del equipo 4: que entre él no vuelve activo al equipo.
insert into team_members (team_id, profile_id, role) values ('0d784000-0000-0000-0000-000000000004', '0c784000-0000-0000-0000-000000000007', 'JUGADOR');

-- 1 (yo) y 2: hoy. 3: hace 3 días. 4: solo el jugador, hoy. 5: hace 8 días. 6: solo un registro del servidor.
insert into app_logs (level, message, user_id, created_at) values
  ('info', 'Apertura del día', '0b784000-0000-0000-0000-000000000001', now()),
  ('info', 'Apertura del día', '0b784000-0000-0000-0000-000000000002', now()),
  ('info', 'Apertura del día', '0b784000-0000-0000-0000-000000000003', now() - interval '3 days'),
  ('info', 'Apertura del día', '0b784000-0000-0000-0000-000000000007', now()),
  ('info', 'Apertura del día', '0b784000-0000-0000-0000-000000000005', now() - interval '8 days'),
  ('info', 'Pedido de ingreso vencido', '0b784000-0000-0000-0000-000000000006', now());

select ok(not has_function_privilege('anon', 'public.get_team_activity(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.team_leaders_last_active()', 'EXECUTE'), 'A-1 la fecha exacta no sale de la base');
select ok(has_function_privilege('authenticated', 'public.search_teams(text, text, team_category, team_format, integer, integer)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.search_teams(text, text, team_category, team_format, integer, integer)', 'EXECUTE'), 'A-2 search_teams conserva sus permisos');

select tests.authenticate_as_profile('0b784000-0000-0000-0000-000000000001');
select is(get_team_activity('0d784000-0000-0000-0000-000000000002'), 'HOY', 'A-3 abrió hoy');
select is(get_team_activity('0d784000-0000-0000-0000-000000000003'), 'SEMANA', 'A-4 abrió hace 3 días');
select is(get_team_activity('0d784000-0000-0000-0000-000000000004'), 'INACTIVO', 'A-5 un jugador no puede aceptar: no cuenta');
select is(get_team_activity('0d784000-0000-0000-0000-000000000005'), 'INACTIVO', 'A-6 hace 8 días');
select is(get_team_activity('0d784000-0000-0000-0000-000000000006'), 'INACTIVO', 'A-7 un registro del servidor no cuenta');

select is((select array_agg(team_name order by ord) from (select team_name, row_number() over () ord from search_teams('Activos')) x),
  array['Activos 3', 'Activos 2', 'Activos 1', 'Activos 6', 'Activos 5', 'Activos 4'], 'B-1 activos primero, después por rating');
select is((select count(*)::int from search_teams('Activos') where activity is null), 3, 'B-2 al inactivo no se lo marca');

create temp table r1 on commit drop as select * from get_suggested_rivals('0d784000-0000-0000-0000-000000000001', 30);
select ok((select 'Activo hoy' = any(reasons) from r1 where team_name = 'Activos 2')
  and (select 'Activo esta semana' = any(reasons) from r1 where team_name = 'Activos 3'), 'C-1 los sugeridos usan la misma regla');
select ok((select count(*) from r1 where team_name in ('Activos 4', 'Activos 5', 'Activos 6')) = 3
  and not exists (select 1 from r1 where team_name in ('Activos 4', 'Activos 6') and array_to_string(reasons, ',') like '%Activo %'), 'C-2 los inactivos siguen sugeridos, sin decir que son activos');
select is((select array_agg(team_name order by team_name) from get_suggested_rivals('0d784000-0000-0000-0000-000000000001', 3, true)),
  array['Activos 2', 'Activos 3'], 'C-3 solo activos');

select tests.clear_auth();
insert into challenges (id, from_team_id, to_team_id, created_by, match_type, status, created_at) values
  ('0e784000-0000-0000-0000-000000000001', '0d784000-0000-0000-0000-000000000001', '0d784000-0000-0000-0000-000000000002', '0c784000-0000-0000-0000-000000000001', 'AMISTOSO', 'ENVIADA', now() - interval '4 days');
select ok((sweep_stale_matches() ->> 'challengesExpired')::int >= 1, 'D-1 el desafío vence');
select is((select data ->> 'url' from notifications where profile_id = '0c784000-0000-0000-0000-000000000001' and type = 'DESAFIO_RECHAZADO'),
  'tornear://rival-search?expired=1&teamId=0d784000-0000-0000-0000-000000000001', 'D-2 el aviso abre rivales activos');
select is((select data ->> 'from_team_id' from notifications where profile_id = '0c784000-0000-0000-0000-000000000001' and type = 'DESAFIO_RECHAZADO'),
  '0d784000-0000-0000-0000-000000000001', 'D-3 con el equipo que desafió');
select ok((select not data ? 'url' from notifications where profile_id = '0c784000-0000-0000-0000-000000000002' and type = 'DESAFIO_RECHAZADO'), 'D-4 el que no respondió no cambia');

select tests.authenticate_as_profile('0b784000-0000-0000-0000-000000000001');
select is((select array_agg(team_name) from get_suggested_rivals('0d784000-0000-0000-0000-000000000001', 3, true)),
  array['Activos 3'], 'D-5 no vuelve a ofrecer al que no respondió');
select * from finish();
rollback;
