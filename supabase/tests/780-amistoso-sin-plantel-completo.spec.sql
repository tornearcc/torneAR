-- ============================================================
-- 780-amistoso-sin-plantel-completo — P3-64 (pgTAP)
-- ============================================================
-- Cubre 20261229000000. Dos equipos de UNA persona (FA y FB) y un jugador de FC.
--   A-1..A-3   un amistoso se confirma con 1 y 1.
--   A-4..A-6   uno de ranking no; la propuesta AMISTOSO lo pasa a amistoso.
--   A-7        una propuesta RANKING no convierte un amistoso.
--   A-8..A-11  el check-in del capitán presenta al equipo y arranca el partido.
--   A-12..A-14 en ranking, y con un jugador raso, sigue contando el mínimo.
--   A-15..A-16 la lista de un amistoso alcanza con un titular.
--   A-17..A-19 el 3-0 automático sigue pidiendo el mínimo de presentes.
--   A-20       se cierra con el resultado de los dos capitanes.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(20);

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', ('a64a0000-0000-0000-0000-00000000000' || g)::uuid,
       'authenticated', 'authenticated', 'p364.' || g || '@test.local', '', now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from generate_series(1, 4) g;

insert into profiles (id, auth_user_id, username, full_name, zone)
select ('a64b0000-0000-0000-0000-00000000000' || g)::uuid, ('a64a0000-0000-0000-0000-00000000000' || g)::uuid,
       '__p364_' || g, 'P364 ' || g, 'Palermo'
from generate_series(1, 4) g;

insert into teams (id, name, category, zone, preferred_format) values
  ('a64c0000-0000-0000-0000-00000000000a', 'FA', 'HOMBRES', 'ZP364', 'FUTBOL_5'),
  ('a64c0000-0000-0000-0000-00000000000b', 'FB', 'HOMBRES', 'ZP364', 'FUTBOL_5'),
  ('a64c0000-0000-0000-0000-00000000000c', 'FC', 'HOMBRES', 'ZP364', 'FUTBOL_5');

insert into team_members (team_id, profile_id, role) values
  ('a64c0000-0000-0000-0000-00000000000a', 'a64b0000-0000-0000-0000-000000000001', 'CAPITAN'),
  ('a64c0000-0000-0000-0000-00000000000b', 'a64b0000-0000-0000-0000-000000000002', 'CAPITAN'),
  ('a64c0000-0000-0000-0000-00000000000c', 'a64b0000-0000-0000-0000-000000000003', 'CAPITAN'),
  ('a64c0000-0000-0000-0000-00000000000c', 'a64b0000-0000-0000-0000-000000000004', 'JUGADOR');

update format_rules set min_players_to_start = 4 where format = 'FUTBOL_5';

-- 1: amistoso. 2: ranking. 3: amistoso con propuesta de ranking.
insert into matches (id, team_a_id, team_b_id, status, match_type, scheduled_at) values
  ('a64d0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000a', 'a64c0000-0000-0000-0000-00000000000b', 'PENDIENTE', 'AMISTOSO', now() + interval '2 days'),
  ('a64d0000-0000-0000-0000-000000000002', 'a64c0000-0000-0000-0000-00000000000a', 'a64c0000-0000-0000-0000-00000000000b', 'PENDIENTE', 'RANKING',  now() + interval '3 days'),
  ('a64d0000-0000-0000-0000-000000000003', 'a64c0000-0000-0000-0000-00000000000a', 'a64c0000-0000-0000-0000-00000000000b', 'PENDIENTE', 'AMISTOSO', now() + interval '4 days');

insert into match_proposals (id, match_id, proposed_by, from_team_id, format, match_type, scheduled_at, duration_minutes) values
  ('a64e0000-0000-0000-0000-000000000001', 'a64d0000-0000-0000-0000-000000000001', 'a64b0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000a', 'FUTBOL_5', 'AMISTOSO', now() + interval '2 days', 60),
  ('a64e0000-0000-0000-0000-000000000002', 'a64d0000-0000-0000-0000-000000000002', 'a64b0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000a', 'FUTBOL_5', 'RANKING',  now() + interval '3 days', 60),
  ('a64e0000-0000-0000-0000-000000000003', 'a64d0000-0000-0000-0000-000000000003', 'a64b0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000a', 'FUTBOL_5', 'RANKING',  now() + interval '4 days', 60),
  ('a64e0000-0000-0000-0000-000000000004', 'a64d0000-0000-0000-0000-000000000002', 'a64b0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000a', 'FUTBOL_5', 'AMISTOSO', now() + interval '3 days', 60);

-- ── Confirmar ───────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('a64a0000-0000-0000-0000-000000000002');
select lives_ok(
  $$ select public.confirm_match_proposal('a64e0000-0000-0000-0000-000000000001', 'a64d0000-0000-0000-0000-000000000001') $$,
  'A-1: dos equipos de una persona confirman un amistoso');
select throws_matching(
  $$ select public.confirm_match_proposal('a64e0000-0000-0000-0000-000000000002', 'a64d0000-0000-0000-0000-000000000002') $$,
  '^SQUAD_TOO_SMALL: FA tiene 1 jugador',
  'A-4: uno de ranking mantiene el mínimo');
select lives_ok(
  $$ select public.confirm_match_proposal('a64e0000-0000-0000-0000-000000000004', 'a64d0000-0000-0000-0000-000000000002') $$,
  'A-5: el mismo partido, propuesto como amistoso, se confirma');
select lives_ok(
  $$ select public.confirm_match_proposal('a64e0000-0000-0000-0000-000000000003', 'a64d0000-0000-0000-0000-000000000003') $$,
  'A-7a: una propuesta RANKING sobre un amistoso se confirma con las reglas del amistoso');
select tests.clear_auth();

select is((select status::text from matches where id = 'a64d0000-0000-0000-0000-000000000001'), 'CONFIRMADO', 'A-2: queda confirmado');
select is((select match_type::text from matches where id = 'a64d0000-0000-0000-0000-000000000001'), 'AMISTOSO', 'A-3: sigue siendo amistoso');
select is((select match_type::text from matches where id = 'a64d0000-0000-0000-0000-000000000002'), 'AMISTOSO', 'A-6: el de ranking pasó a amistoso');
select is((select match_type::text from matches where id = 'a64d0000-0000-0000-0000-000000000003'), 'AMISTOSO', 'A-7b: un amistoso nunca pasa a ranking');
select ok(
  exists (select 1 from notifications where profile_id = 'a64b0000-0000-0000-0000-000000000002'
            and type = 'PROPUESTA_PARTIDO' and title = 'FA te propuso jugarlo como amistoso'),
  'A-8: el rival se entera de que la propuesta cambia el tipo de partido');

-- ── Check-in ────────────────────────────────────────────────────────────────
update matches set scheduled_at = now() where id = 'a64d0000-0000-0000-0000-000000000001';

select tests.authenticate_as_profile('a64a0000-0000-0000-0000-000000000001');
select is(
  public.checkin_team('a64d0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000a', null, null)->>'justSealed',
  'true', 'A-9: el check-in del capitán presenta al equipo');
select tests.authenticate_as_profile('a64a0000-0000-0000-0000-000000000002');
select is(
  public.checkin_team('a64d0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000b', null, null)->>'matchStatus',
  'EN_VIVO', 'A-10: con los dos capitanes, el partido arranca');
select tests.clear_auth();

-- 4: ranking, 5 y 6: amistosos contra FC.
insert into matches (id, team_a_id, team_b_id, status, match_type, format, scheduled_at) values
  ('a64d0000-0000-0000-0000-000000000004', 'a64c0000-0000-0000-0000-00000000000a', 'a64c0000-0000-0000-0000-00000000000c', 'CONFIRMADO', 'RANKING',  'FUTBOL_5', now()),
  ('a64d0000-0000-0000-0000-000000000005', 'a64c0000-0000-0000-0000-00000000000c', 'a64c0000-0000-0000-0000-00000000000b', 'CONFIRMADO', 'AMISTOSO', 'FUTBOL_5', now());

select tests.authenticate_as_profile('a64a0000-0000-0000-0000-000000000001');
select is(
  public.checkin_team('a64d0000-0000-0000-0000-000000000004', 'a64c0000-0000-0000-0000-00000000000a', null, null)->>'teamSealed',
  'false', 'A-12: en ranking, el capitán solo no presenta al equipo');
select throws_matching(
  $$ select public.submit_team_checkin('a64d0000-0000-0000-0000-000000000004', 'a64c0000-0000-0000-0000-00000000000a',
       '[{"profile_id":"a64b0000-0000-0000-0000-000000000001","lineup_role":"TITULAR"}]'::jsonb) $$,
  'MIN_STARTERS_NOT_MET', 'A-13: en ranking, la lista mantiene el mínimo');
select tests.authenticate_as_profile('a64a0000-0000-0000-0000-000000000004');
select is(
  public.checkin_team('a64d0000-0000-0000-0000-000000000005', 'a64c0000-0000-0000-0000-00000000000c', null, null)->>'teamSealed',
  'false', 'A-14: en un amistoso, un jugador solo no presenta al equipo');
select tests.authenticate_as_profile('a64a0000-0000-0000-0000-000000000003');
select lives_ok(
  $$ select public.submit_team_checkin('a64d0000-0000-0000-0000-000000000005', 'a64c0000-0000-0000-0000-00000000000c',
       '[{"profile_id":"a64b0000-0000-0000-0000-000000000003","lineup_role":"TITULAR"}]'::jsonb) $$,
  'A-15: en un amistoso, la lista alcanza con un titular');
select tests.clear_auth();
select ok((select checkin_team_a_at is not null from matches where id = 'a64d0000-0000-0000-0000-000000000005'),
  'A-16: y presenta al equipo');

-- ── 3-0 automático ──────────────────────────────────────────────────────────
update matches set scheduled_at = now() - interval '8 hours' where id = 'a64d0000-0000-0000-0000-000000000005';
select public.sweep_stale_matches();
select is((select status::text from matches where id = 'a64d0000-0000-0000-0000-000000000005'), 'CANCELADO',
  'A-17: si el rival no marca y no estaba el mínimo, el amistoso se cancela sin WO');
select is((select count(*)::int from match_results where match_id = 'a64d0000-0000-0000-0000-000000000005'), 0,
  'A-18: no se inventa un 3-0');

update format_rules set min_players_to_start = 1 where format = 'FUTBOL_5';
insert into matches (id, team_a_id, team_b_id, status, match_type, format, scheduled_at, checkin_team_a_at) values
  ('a64d0000-0000-0000-0000-000000000006', 'a64c0000-0000-0000-0000-00000000000c', 'a64c0000-0000-0000-0000-00000000000b', 'CONFIRMADO', 'AMISTOSO', 'FUTBOL_5', now() - interval '8 hours', now() - interval '8 hours');
insert into match_participants (match_id, profile_id, team_id, did_checkin, checkin_at) values
  ('a64d0000-0000-0000-0000-000000000006', 'a64b0000-0000-0000-0000-000000000003', 'a64c0000-0000-0000-0000-00000000000c', true, now() - interval '8 hours');
select public.sweep_stale_matches();
select is((select status::text from matches where id = 'a64d0000-0000-0000-0000-000000000006'), 'WO_A',
  'A-19: con el mínimo presente, el WO automático sigue igual');

-- ── Resultado ───────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('a64a0000-0000-0000-0000-000000000001');
insert into match_results (match_id, team_id, submitted_by, goals_scored, goals_against) values
  ('a64d0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000a', 'a64b0000-0000-0000-0000-000000000001', 3, 2);
select tests.authenticate_as_profile('a64a0000-0000-0000-0000-000000000002');
insert into match_results (match_id, team_id, submitted_by, goals_scored, goals_against) values
  ('a64d0000-0000-0000-0000-000000000001', 'a64c0000-0000-0000-0000-00000000000b', 'a64b0000-0000-0000-0000-000000000002', 2, 3);
select tests.clear_auth();
select is((select status::text from matches where id = 'a64d0000-0000-0000-0000-000000000001'), 'FINALIZADO',
  'A-20: el amistoso se cierra con lo que cargan los dos capitanes');

select * from finish();
rollback;
