-- ============================================================
-- 765-torneos-organizadores-panel — habilitar organizadores desde el panel
-- ============================================================
-- …01 admin. …02 y …10 se habilitan. …08 cuenta suspendida.
-- ============================================================
begin;
select plan(24);

delete from tournament_organizers; -- lo que hubiera en la base local (rollback)
delete from notifications;
create or replace function pg_temp.soy(p text) returns void language sql as $$ select tests.authenticate_as_profile(('0a000000-0000-0000-0000-0000000000' || p)::uuid) $$;
create or replace function pg_temp.avisos(p_who text) returns int language sql security definer as $$
  select count(*)::int from public.notifications where profile_id = ('0b000000-0000-0000-0000-0000000000' || p_who)::uuid $$;
create or replace function pg_temp.logs() returns int language sql security definer as $$
  select count(*)::int from public.app_logs where message = 'admin.set_tournament_organizer' and created_at = now() $$;
create or replace function pg_temp.set_org(p_who text, p_on boolean) returns void language sql as $$
  select public.admin_set_tournament_organizer(('0b000000-0000-0000-0000-0000000000' || p_who)::uuid, p_on) $$;

-- ── Solo administradores ────────────────────────────────────────────────────
select pg_temp.soy('02');
select throws_ok('select * from public.dashboard_tournament_organizers()', 'P0001', 'NOT_ADMIN', 'P-1 un usuario común no ve la lista');
select throws_ok($$select pg_temp.set_org('02', true)$$, 'P0001', 'NOT_ADMIN', 'P-2 ni se habilita solo');
select tests.clear_auth();
select ok(not has_function_privilege('anon', 'public.dashboard_tournament_organizers()', 'execute'), 'P-3 sin sesión no se ejecuta');

-- ── Habilitar avisa una sola vez ────────────────────────────────────────────
select pg_temp.soy('01');
select is((select count(*)::int from public.dashboard_tournament_organizers()), 0, 'H-1 arranca vacía');
select lives_ok($$select pg_temp.set_org('10', true)$$, 'H-2 se habilita');
select is(pg_temp.avisos('10'), 1, 'H-3 le llega el aviso');
select tests.clear_auth();
select is((select title from notifications where profile_id = '0b000000-0000-0000-0000-000000000010'), 'Ya podés crear tu torneo en TorneAR', 'H-4 con el título acordado');
select is((select data->>'url' from notifications where profile_id = '0b000000-0000-0000-0000-000000000010'), 'tornear://organizer/create', 'H-5 abre la pantalla para crearlo');
select is((select type::text from notifications where profile_id = '0b000000-0000-0000-0000-000000000010'), 'ANUNCIO', 'H-6 de un tipo que la app instalada ya abre');
select pg_temp.soy('01');
select lives_ok($$select pg_temp.set_org('10', true)$$, 'H-7 habilitarlo de nuevo no falla');
select is(pg_temp.avisos('10'), 1, 'H-8 ni repite el aviso');
select is(pg_temp.logs(), 1, 'H-9 ni el registro');
select throws_ok($$select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-00000000dead', true)$$, 'P0001', 'PROFILE_NOT_FOUND', 'H-10 una cuenta que no existe');
select tests.clear_auth();
update auth.users set banned_until = now() + interval '1 day' where id = '0a000000-0000-0000-0000-000000000008';
select pg_temp.soy('01');
select throws_ok($$select pg_temp.set_org('08', true)$$, 'P0001', 'ACCOUNT_SUSPENDED', 'H-11 ni una suspendida');

-- ── La lista, con sus torneos ───────────────────────────────────────────────
select pg_temp.soy('10');
create temp table t_ids (k text primary key, id uuid) on commit drop;
insert into t_ids values ('t', public.create_tournament('Copa del Panel', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
select public.set_tournament_status((select id from t_ids where k = 't'), 'INSCRIPCION');
insert into t_ids values ('eA', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eB', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0'));
select tests.clear_auth();
update tournament_entries set status = 'ACEPTADO' where id = (select id from t_ids where k = 'eA');
select pg_temp.soy('01');
select is((select tournaments->0->>'name' || ':' || (tournaments->0->>'status') || ':' || (tournaments->0->>'teams')
             from public.dashboard_tournament_organizers()), 'Copa del Panel:INSCRIPCION:1', 'L-1 nombre, estado y solo los equipos aceptados');
select pg_temp.set_org('02', true);
select is((select tournaments::text from public.dashboard_tournament_organizers() where profile_id = '0b000000-0000-0000-0000-000000000002'), '[]', 'L-2 sin torneos, lista vacía');

-- ── Quitar ──────────────────────────────────────────────────────────────────
select lives_ok($$select pg_temp.set_org('10', false)$$, 'Q-1 se quita');
select is(pg_temp.avisos('10'), 1, 'Q-2 sin aviso');
select ok((select revoked_at is not null and jsonb_array_length(tournaments) = 1 from public.dashboard_tournament_organizers()
            where profile_id = '0b000000-0000-0000-0000-000000000010'), 'Q-3 pasa a los que no tienen permiso, con su torneo');
select pg_temp.soy('10');
select throws_ok($$select public.create_tournament('Otra Copa', 'Palermo')$$, 'P0001', 'NOT_ORGANIZER', 'Q-4 no crea torneos nuevos');
select lives_ok(format('select public.update_tournament(%L, %L::jsonb)', (select id from t_ids where k = 't'), '{"prizes":"Copa"}'), 'Q-5 sigue manejando el que tiene');
select pg_temp.soy('01');
select pg_temp.set_org('10', true);
select is(pg_temp.avisos('10'), 2, 'Q-6 devolverle el permiso avisa otra vez');
select is(pg_temp.logs(), 4, 'Q-7 cada cambio queda registrado');

-- ── Cuentas eliminadas ──────────────────────────────────────────────────────
select pg_temp.soy('02');
select tests.clear_auth();
update profiles set username = 'usuario_eliminado_x' where id = '0b000000-0000-0000-0000-000000000002';
select pg_temp.soy('01');
select is((select count(*)::int from public.dashboard_tournament_organizers()), 1, 'E-1 una cuenta eliminada no sale');

select * from finish();
rollback;
