-- ============================================================
-- 730-torneos-acceso — Torneos etapa 1, tarea 1 (pgTAP)
-- ============================================================
-- Cubre 20261211160000. Fixtures de seed_testing:
--   auth 0a…NN ↔ perfil 0b…NN · 01 admin_global · 02 cap_alfa · 10 free_agent.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(11);

-- ── A-1 sin habilitar, nadie ve torneos ─────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select is(public.has_feature('torneos'), false, 'A-1 un perfil común no tiene la función torneos');
select is(public.can_see_tournaments(), false, 'A-1 y no ve torneos');
select is(public.is_tournament_organizer(), false, 'A-1 ni es organizador');

-- ── A-2 un no admin no puede habilitar ──────────────────────────────────────
select throws_ok(
  $$select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true)$$,
  'P0001', 'NOT_ADMIN', 'A-2 un no admin no puede habilitar organizadores');

-- ── A-3 el admin habilita al capitán de Alfa ───────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select lives_ok(
  $$select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000002', true)$$,
  'A-3 el admin habilita');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select is(public.has_feature('torneos'), true, 'A-3 al habilitarlo recibe la función torneos');
select is(public.is_tournament_organizer(), true, 'A-3 y es organizador');

-- ── A-4 revocar ────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000002', false);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select is(public.is_tournament_organizer(), false, 'A-4 revocado deja de ser organizador');

-- ── A-5 apertura general ───────────────────────────────────────────────────
select tests.clear_auth();
update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is(public.can_see_tournaments(), true, 'A-5 con tournaments_public = 1 todos ven torneos');

-- ── A-6 permisos ───────────────────────────────────────────────────────────
select tests.clear_auth();
select ok(
  not has_function_privilege('anon', 'public.can_see_tournaments()', 'execute'),
  'A-6 anon no ejecuta can_see_tournaments');
select ok(
  not has_table_privilege('authenticated', 'public.feature_access', 'insert'),
  'A-6 authenticated no inserta en feature_access');

select * from finish();
rollback;
