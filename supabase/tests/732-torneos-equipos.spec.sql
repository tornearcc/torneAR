-- ============================================================
-- 732-torneos-equipos — Torneos etapa 1, tarea 3 (pgTAP)
-- ============================================================
-- Cubre 20261211162000. Organizador: free_agent (auth/perfil …10).
-- Alfa FC (…a0, HOMBRES, 5 integrantes, capitán …02, jugador …04).
-- Beta United (…b0, HOMBRES, capitán …03). Gamma Nuevo (…c0, MIXTO, capitán …08).
-- ============================================================

begin;
select plan(17);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create temp table t_code (code text) on commit drop;
grant all on t_code to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Equipos', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(
  (select id from t_ids where k = 't'), '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5"}'::jsonb, 'LIGA'));

-- ── Q-1 equipo «solo torneo» ───────────────────────────────────────────────
insert into t_ids values ('x', public.create_tournament_team((select id from t_ids where k = 'd'), 'Los Sin Cuenta'));

select tests.clear_auth();
select is((select tournament_only from teams where id = (select id from t_ids where k = 'x')), true,
  'Q-1 el equipo creado por el organizador es solo torneo');
select is((select count(*)::int from team_members where team_id = (select id from t_ids where k = 'x')), 0,
  'Q-1 y no tiene integrantes');
select is((select status::text from tournament_entries where team_id = (select id from t_ids where k = 'x')), 'ACEPTADO',
  'Q-1 queda inscripto');
select ok(not exists (select 1 from public.get_team_ranking(null, null, null) r where r.team_id = (select id from t_ids where k = 'x')),
  'Q-1 no aparece en el ranking');
select ok(not exists (select 1 from public.search_teams('Los Sin') s where s.team_id = (select id from t_ids where k = 'x')),
  'Q-1 ni en la búsqueda');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_like(
  format($$select public.send_challenge('0c000000-0000-0000-0000-0000000000a0', %L, 'RANKING')$$, (select id from t_ids where k = 'x')),
  'TOURNAMENT_ONLY_TEAM%', 'Q-1 no se lo puede desafiar');

-- ── Q-2 plantel a mano ─────────────────────────────────────────────────────
select tests.clear_auth();
insert into t_ids values ('xe', (select id from tournament_entries where team_id = (select id from t_ids where k = 'x')));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('p', public.add_tournament_player(
  (select id from t_ids where k = 'xe'), 'Nico Gómez', 9::smallint));
select tests.clear_auth();
select is((select display_name || ' #' || shirt_number from tournament_players where id = (select id from t_ids where k = 'p')),
  'Nico Gómez #9', 'Q-2 el organizador carga un jugador sin cuenta');

-- ── Q-3 código, pedido y aceptación ────────────────────────────────────────
select tests.clear_auth();
insert into t_code select join_code from tournaments where id = (select id from t_ids where k = 't');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(
  format($$select public.request_tournament_entry('ZZZZZZ', %L, '0c000000-0000-0000-0000-0000000000a0')$$, (select id from t_ids where k = 'd')),
  'P0001', 'INVALID_CODE', 'Q-3 código equivocado');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select throws_ok(
  format($$select public.request_tournament_entry(%L, %L, '0c000000-0000-0000-0000-0000000000a0')$$,
         (select code from t_code), (select id from t_ids where k = 'd')),
  'P0001', 'NOT_CAPTAIN', 'Q-3 un jugador no puede anotar al equipo');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000008');
select throws_ok(
  format($$select public.request_tournament_entry(%L, %L, '0c000000-0000-0000-0000-0000000000c0')$$,
         (select code from t_code), (select id from t_ids where k = 'd')),
  'P0001', 'CATEGORY_MISMATCH', 'Q-3 un equipo mixto no entra en una división de hombres');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
insert into t_ids values ('e', public.request_tournament_entry(
  (select code from t_code),
  (select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));
select tests.clear_auth();
select is((select status::text from tournament_entries where id = (select id from t_ids where k = 'e')), 'SOLICITADO',
  'Q-3 el capitán pide entrar');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.respond_tournament_entry((select id from t_ids where k = 'e'), true);
select tests.clear_auth();
select is((select count(*)::int from tournament_players where entry_id = (select id from t_ids where k = 'e') and profile_id is not null),
  5, 'Q-3 al aceptarlo, sus 5 integrantes quedan en el plantel');

insert into team_members (team_id, profile_id, role) values
  ('0c000000-0000-0000-0000-0000000000a0', '0b000000-0000-0000-0000-000000000010', 'JUGADOR');
select is((select count(*)::int from tournament_players where entry_id = (select id from t_ids where k = 'e')),
  5, 'Q-3 un integrante nuevo no se suma solo al plantel (D-88)');

-- ── Q-4 invitación ─────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('i', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0'));
select tests.clear_auth();
select is((select count(*)::int from notifications
            where profile_id = '0b000000-0000-0000-0000-000000000003' and data->>'kind' = 'tournament_invite'),
  1, 'Q-4 el capitán invitado recibe el aviso');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_ok(
  format($$select public.respond_tournament_entry(%L, true)$$, (select id from t_ids where k = 'i')),
  'P0001', 'NOT_CAPTAIN', 'Q-4 la invitación la acepta el capitán, no el organizador');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry((select id from t_ids where k = 'i'), true);
select tests.clear_auth();
select is((select status::text from tournament_entries where id = (select id from t_ids where k = 'i')), 'ACEPTADO',
  'Q-4 el capitán acepta');

-- ── Q-5 zona ───────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.set_entry_group((select id from t_ids where k = 'i'), 'A');
select tests.clear_auth();
select is((select group_label from tournament_entries where id = (select id from t_ids where k = 'i')), 'A',
  'Q-5 el organizador ubica al equipo en una zona');

select * from finish();
rollback;
