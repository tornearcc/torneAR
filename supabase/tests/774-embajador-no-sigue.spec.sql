-- 774-embajador-no-sigue — estado «No sigue» del panel (pgTAP).
-- Cubre 20261222190000_embajador_no_sigue.sql. p1 embajador, p2 admin, p3 común.
begin;
select plan(12);

create function pg_temp.p(n int) returns uuid language sql immutable
  as $$ select ('0c774000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.a(n int) returns uuid language sql immutable
  as $$ select ('0b774000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.t(n int) returns uuid language sql immutable
  as $$ select ('0d774000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.m(n int) returns uuid language sql immutable
  as $$ select ('0e774000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', pg_temp.a(g),
       'authenticated', 'authenticated', 'nsg.' || g || '@test.local', '', now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  from generate_series(1, 3) g;
insert into public.profiles (id, auth_user_id, username, full_name, zone)
select pg_temp.p(g), pg_temp.a(g), 'nsg_' || g, 'Jugador ' || g, 'Palermo'
  from generate_series(1, 3) g;


update public.profiles set is_admin = true where id = pg_temp.p(2);
insert into public.ambassadors (profile_id, instagram, terms_version) values (pg_temp.p(1), 'nsg.uno', 2);
create function pg_temp.pend() returns int language sql as $$ select pending_follow_checks from public.dashboard_ambassador_summary() $$;
create temp table base as select 0 as n;
grant all on base to authenticated;

select tests.authenticate_as_profile(pg_temp.a(3));
select throws_matching($$ select public.admin_mark_ambassador_not_following(pg_temp.p(1)) $$, '^NOT_AUTHORIZED', 'exige is_admin');

select tests.authenticate_as_profile(pg_temp.a(2));
update base set n = pg_temp.pend();
select lives_ok($$ select public.admin_mark_ambassador_not_following(pg_temp.p(1)) $$, 'el admin marca que no sigue');
select ok((select follow_missing_at is not null and follow_verified_at is null
             from public.dashboard_ambassadors() where profile_id = pg_temp.p(1)), 'el panel lo ve como «No sigue»');
select is(pg_temp.pend(), (select n - 1 from base), 'deja de contar como follow por verificar');

select lives_ok($$ select public.admin_verify_ambassador_follow(pg_temp.p(1), true) $$, 'después sigue: se verifica');
select ok((select follow_missing_at is null and follow_verified_at is not null
             from public.dashboard_ambassadors() where profile_id = pg_temp.p(1)), 'verificar borra «No sigue»');

select public.admin_mark_ambassador_not_following(pg_temp.p(1));
select ok((select follow_missing_at is not null and follow_verified_at is null
             from public.dashboard_ambassadors() where profile_id = pg_temp.p(1)), 'dejó de seguir: saca la verificación');
select throws_matching($$ select public.admin_mark_ambassador_not_following(gen_random_uuid()) $$, 'AMBASSADOR_NOT_FOUND', 'embajador inexistente');

select tests.authenticate_as_profile(pg_temp.a(1));
select is(public.upsert_ambassador('nsg.uno', false, true, true), 'updated', 'guarda el mismo Instagram');
select tests.clear_auth();
select ok((select follow_missing_at is not null from public.ambassadors where profile_id = pg_temp.p(1)), 'mismo Instagram: sigue «No sigue»');
select tests.authenticate_as_profile(pg_temp.a(1));
select public.upsert_ambassador('nsg.dos', false, true, true);
select tests.clear_auth();
select ok((select follow_missing_at is null from public.ambassadors where profile_id = pg_temp.p(1)), 'cambia el Instagram: vuelve a «sin revisar»');
select ok(not has_function_privilege('anon', 'public.admin_mark_ambassador_not_following(uuid)', 'execute')
          and not has_function_privilege('anon', 'public.dashboard_ambassadors()', 'execute')
          and has_function_privilege('authenticated', 'public.dashboard_ambassadors()', 'execute'), 'permisos');

select * from finish();
rollback;
