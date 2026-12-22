-- ============================================================
-- 773-embajadores-sin-torneos — los torneos no cuentan (pgTAP)
-- ============================================================
-- Cubre 20261222180000_embajadores_sin_torneos.sql. E = p1 (embajador),
-- O = p38 (organizador y también embajador). Todo en BEGIN…ROLLBACK.
--   T-1  un partido de torneo con check-in no paga; uno común posterior, sí.
--   T-2  equipo cargado por el organizador y reclamado: no se atribuye ni paga.
--   T-3  equipo propio inscripto en un torneo: otro embajador puede
--        atribuírselo; el organizador, no.
--   T-4  el organizador no cobra por un equipo traído inscripto en su torneo.
--   T-5  permisos.
-- ============================================================

begin;
select plan(12);

-- ── Setup (postgres) ────────────────────────────────────────────────────────
create function pg_temp.p(n int) returns uuid language sql immutable
  as $$ select ('0c773000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.a(n int) returns uuid language sql immutable
  as $$ select ('0b773000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.t(n int) returns uuid language sql immutable
  as $$ select ('0d773000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.m(n int) returns uuid language sql immutable
  as $$ select ('0e773000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', pg_temp.a(g),
       'authenticated', 'authenticated', 'emt.' || g || '@test.local', '', now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  from generate_series(1, 40) g;
insert into public.profiles (id, auth_user_id, username, full_name, zone)
select pg_temp.p(g), pg_temp.a(g), 'emt_' || g, 'Jugador ' || g, 'Palermo'
  from generate_series(1, 40) g;

-- Equipo de F5 con sus integrantes desde hace 30 días. p_amb = embajador que lo trajo.
create function pg_temp.team(p_team int, p_name text, p_players int[], p_amb int default null)
returns void language plpgsql as $$
begin
  insert into public.teams (id, name, category, zone, preferred_format, created_at, ambassador_profile_id)
  values (pg_temp.t(p_team), p_name, 'HOMBRES', 'Palermo', 'FUTBOL_5', now() - interval '40 days',
          case when p_amb is null then null else pg_temp.p(p_amb) end);
  insert into public.team_members (team_id, profile_id, role, joined_at)
  select pg_temp.t(p_team), pg_temp.p(u.x),
         (case when u.ord = 1 then 'CAPITAN' else 'JUGADOR' end)::team_role, now() - interval '30 days'
    from unnest(p_players) with ordinality as u(x, ord);
end $$;

create function pg_temp.match(p_id int, p_a int, p_b int, p_hours_ago int, p_type match_type default 'RANKING')
returns void language sql as $$
  insert into public.matches (id, team_a_id, team_b_id, status, format, finished_at,
                              checkin_team_a_at, checkin_team_b_at, match_type)
  values (pg_temp.m(p_id), pg_temp.t(p_a), pg_temp.t(p_b), 'FINALIZADO', 'FUTBOL_5',
          now() - make_interval(hours => p_hours_ago),
          now() - make_interval(hours => p_hours_ago + 2),
          now() - make_interval(hours => p_hours_ago + 2), p_type);
$$;

create function pg_temp.rewards(p_team int) returns int language sql as $$
  select count(*)::int from public.ambassador_rewards
   where team_id = pg_temp.t(p_team) and kind = 'TEAM_BROUGHT' and status <> 'RECHAZADO';
$$;

update public.app_settings set value = 1 where key = 'ambassador_program_enabled';
update public.app_settings set value = floor(extract(epoch from now() - interval '15 days'))
 where key = 'ambassador_program_start_epoch';

-- E (p1): embajador con las bases vigentes, sin equipo propio.
insert into public.ambassadors (profile_id, instagram, terms_version)
values (pg_temp.p(1), 'emt.e', (select value::int from public.app_settings where key = 'ambassador_terms_version'));
select pg_temp.team(1, 'Rival R', array[2, 3, 4, 5, 6]);
insert into public.ambassadors (profile_id, instagram, terms_version)
values (pg_temp.p(38), 'emt.o', (select value::int from public.app_settings where key = 'ambassador_terms_version'));

insert into public.tournaments (id, owner_id, name, slug, zone, join_code, status)
values (pg_temp.m(900), pg_temp.p(38), 'Copa 773', 'copa-773', 'Palermo', 'CP773X', 'EN_CURSO');
insert into public.tournament_divisions (id, tournament_id, name, category, format)
values (pg_temp.m(901), pg_temp.m(900), 'Libre', 'HOMBRES', 'FUTBOL_5');

-- ── T-1: partido de torneo ──────────────────────────────────────────────────
select pg_temp.team(2, 'Traído T1', array[7, 8, 9, 10, 11], 1);
select pg_temp.match(1, 2, 1, 100);
update public.matches set tournament_id = pg_temp.m(900) where id = pg_temp.m(1);
select is(public.sweep_ambassador_rewards(), 0, 'T-1: partido de torneo por ranking y con check-in → no paga');
select pg_temp.match(2, 2, 1, 90);
select is(public.sweep_ambassador_rewards(), 1, 'T-1: después juega un partido común → paga');
select is((select match_id from public.ambassador_rewards where team_id = pg_temp.t(2)), pg_temp.m(2),
  'T-1: el premio es del partido común');

-- ── T-2: equipo cargado por el organizador, ya reclamado ────────────────────
select pg_temp.team(3, 'Reclamado', array[12, 13, 14, 15, 16]);
update public.teams set created_at = now() - interval '1 hour' where id = pg_temp.t(3);
insert into public.tournament_entries (division_id, team_id, status, created_at)
values (pg_temp.m(901), pg_temp.t(3), 'ACEPTADO', now() - interval '1 hour');
select tests.authenticate_as_profile(pg_temp.a(12));
select is(public.set_team_ambassador(pg_temp.t(3), 'emt_1'), 'noop_excluded',
  'T-2: el capitán que lo reclamó no lo puede atribuir');
select tests.clear_auth();
update public.teams set ambassador_profile_id = pg_temp.p(1) where id = pg_temp.t(3);
select pg_temp.match(3, 3, 1, 80);
select is(public.sweep_ambassador_rewards(), 0, 'T-2: aunque tuviera embajador, no paga');

-- ── T-3: equipo creado por su capitán, inscripto después ────────────────────
select pg_temp.team(4, 'Propio', array[17, 18, 19, 20, 21]);
update public.teams set created_at = now() - interval '2 hours' where id = pg_temp.t(4);
insert into public.tournament_entries (division_id, team_id, status, created_at)
values (pg_temp.m(901), pg_temp.t(4), 'ACEPTADO', now() - interval '1 hour');
select tests.authenticate_as_profile(pg_temp.a(17));
select is(public.set_team_ambassador(pg_temp.t(4), 'emt_38'), 'noop_excluded',
  'T-3: el organizador del torneo no se lo puede atribuir');
select is(public.set_team_ambassador(pg_temp.t(4), 'emt_1'), 'applied',
  'T-3: otro embajador, sí');
select tests.clear_auth();

-- ── T-4: traído por el organizador e inscripto en su torneo ─────────────────
select pg_temp.team(5, 'Traído por O', array[22, 23, 24, 25, 26], 38);
insert into public.tournament_entries (division_id, team_id, status, created_at)
values (pg_temp.m(901), pg_temp.t(5), 'ACEPTADO', now() - interval '20 days');
select pg_temp.match(4, 5, 1, 70);
select is(public.sweep_ambassador_rewards(), 0, 'T-4: inscripto en el torneo del embajador → no paga');
update public.tournament_entries set status = 'RECHAZADO' where team_id = pg_temp.t(5);
select is(public.sweep_ambassador_rewards(), 1, 'T-4: con la inscripción rechazada → paga');

-- ── T-5: permisos ───────────────────────────────────────────────────────────
select ok(not has_function_privilege('authenticated', 'public.ambassador_tournament_blocked(uuid, uuid)', 'execute')
          and not has_function_privilege('anon', 'public.ambassador_tournament_blocked(uuid, uuid)', 'execute'),
  'T-5: ambassador_tournament_blocked es interna');
select ok(not has_function_privilege('authenticated', 'public.sweep_ambassador_rewards()', 'execute'),
  'T-5: el barrido sigue siendo interno');
select ok(has_function_privilege('authenticated', 'public.set_team_ambassador(uuid, text)', 'execute')
          and not has_function_privilege('anon', 'public.set_team_ambassador(uuid, text)', 'execute'),
  'T-5: set_team_ambassador sólo para authenticated');

select * from finish();
rollback;
