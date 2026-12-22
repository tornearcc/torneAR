-- 775-recordatorio-cancelacion-pendiente (pgTAP).
-- Cubre 20261222200000_recordatorio_sin_cancelacion_pendiente.sql.
-- m1 sin pedido, m2 con cancelación pendiente, m3 con cancelación rechazada.
begin;
select plan(8);

create function pg_temp.p(n int) returns uuid language sql immutable
  as $$ select ('0c775000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.a(n int) returns uuid language sql immutable
  as $$ select ('0b775000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.t(n int) returns uuid language sql immutable
  as $$ select ('0d775000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.m(n int) returns uuid language sql immutable
  as $$ select ('0e775000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.avisos(n int) returns int language sql
  as $$ select count(*)::int from public.notifications
         where type = 'RECORDATORIO_PARTIDO_24H' and data->>'match_id' = pg_temp.m(n)::text $$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', pg_temp.a(g),
       'authenticated', 'authenticated', 'rcp.' || g || '@test.local', '', now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  from generate_series(1, 2) g;
insert into public.profiles (id, auth_user_id, username, full_name, zone)
select pg_temp.p(g), pg_temp.a(g), 'rcp_' || g, 'Jugador ' || g, 'Palermo'
  from generate_series(1, 2) g;
insert into public.teams (id, name, zone, category, preferred_format)
select pg_temp.t(g), 'RCP ' || g, 'Palermo', 'HOMBRES', 'FUTBOL_5' from generate_series(1, 2) g;
insert into public.team_members (team_id, profile_id, role)
select pg_temp.t(g), pg_temp.p(g), 'CAPITAN' from generate_series(1, 2) g
on conflict do nothing;

insert into public.matches (id, team_a_id, team_b_id, season_id, status, match_type, format, scheduled_at)
select pg_temp.m(g), pg_temp.t(1), pg_temp.t(2), (select id from public.seasons order by is_active desc limit 1),
       'CONFIRMADO', 'AMISTOSO', 'FUTBOL_5', now() + interval '20 hours' + g * interval '10 minutes'
  from generate_series(1, 3) g;
insert into public.cancellation_requests (match_id, requested_by_team_id, reason, status) values
  (pg_temp.m(2), pg_temp.t(1), 'UNILATERAL', 'PENDIENTE'),
  (pg_temp.m(3), pg_temp.t(1), 'UNILATERAL', 'RECHAZADA');

select public.enqueue_match_reminders();
select is(pg_temp.avisos(1), 2, 'sin pedido de cancelación: sale a los dos equipos');
select is(pg_temp.avisos(2), 0, 'con cancelación pendiente: no sale');
select ok((select reminder_24h_sent_at is null from public.matches where id = pg_temp.m(2)), 'y no queda marcado como enviado');
select is(pg_temp.avisos(3), 2, 'cancelación ya rechazada: sale');

select tests.authenticate_as_profile(pg_temp.a(2));
select is(public.respond_to_cancellation_request(
  (select id from public.cancellation_requests where match_id = pg_temp.m(2)), false), 'RECHAZADA', 'el rival rechaza la cancelación');
select tests.clear_auth();
select public.enqueue_match_reminders();
select is(pg_temp.avisos(2), 2, 'tras el rechazo sale en la corrida siguiente');
select public.enqueue_match_reminders();
select is(pg_temp.avisos(1) + pg_temp.avisos(2) + pg_temp.avisos(3), 6, 'otra corrida no repite avisos');
select ok(not has_function_privilege('authenticated', 'public.enqueue_match_reminders()', 'execute'), 'sigue siendo interna');

select * from finish();
rollback;
