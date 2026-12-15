-- ============================================================
-- 734-torneos-resultados — Torneos etapa 1, tarea 5 (pgTAP)
-- ============================================================
-- Cubre 20261211164000. Organizador: free_agent (…10).
-- X1 y X2: equipos «solo torneo» (puntaje inicial 1000).
-- Alfa (…a0, capitán …02, jugador …04) y Beta (…b0) inscriptos a mano.
-- …02 también es administrador del torneo (para probar «su propio equipo»).
-- ============================================================

begin;
select plan(22);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create temp table t_snap (k text primary key, v numeric) on commit drop;
grant all on t_snap to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Resultados', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5"}'::jsonb, 'LIGA'));
insert into t_ids values ('x1', public.create_tournament_team((select id from t_ids where k = 'd'), 'Equipo Uno'));
insert into t_ids values ('x2', public.create_tournament_team((select id from t_ids where k = 'd'), 'Equipo Dos'));

select tests.clear_auth();
insert into t_ids select 's', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
insert into tournament_entries (division_id, team_id, status) values
  ((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0', 'ACEPTADO'),
  ((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0', 'ACEPTADO');
select public.sync_entry_roster(id) from tournament_entries where division_id = (select id from t_ids where k = 'd');
insert into tournament_staff (tournament_id, profile_id, role)
values ((select id from t_ids where k = 't'), '0b000000-0000-0000-0000-000000000002', 'ADMINISTRADOR');
insert into t_ids select 'ex1', id from tournament_entries where team_id = (select id from t_ids where k = 'x1');
insert into t_ids select 'ex2', id from tournament_entries where team_id = (select id from t_ids where k = 'x2');
insert into t_ids select 'ealfa', id from tournament_entries where team_id = '0c000000-0000-0000-0000-0000000000a0';
-- El jugador …04 de Alfa también figura en el plantel de X1.
insert into tournament_players (entry_id, profile_id, display_name)
values ((select id from t_ids where k = 'ex1'), '0b000000-0000-0000-0000-000000000004', 'Alfa Jug 1');
insert into t_ids select 'p04alfa', id from tournament_players
 where entry_id = (select id from t_ids where k = 'ealfa') and profile_id = '0b000000-0000-0000-0000-000000000004';

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 's')));
insert into t_ids values ('nico', public.add_tournament_player((select id from t_ids where k = 'ex1'), 'Nico Gómez', 9::smallint));
insert into t_ids values ('m1', public.create_tournament_match((select id from t_ids where k = 'r'),
  (select id from t_ids where k = 'x1'), (select id from t_ids where k = 'x2'), now() - interval '2 hours', '0e000000-0000-0000-0000-0000000000d1'));
insert into t_ids values ('m2', public.create_tournament_match((select id from t_ids where k = 'r'),
  (select id from t_ids where k = 'x1'), (select id from t_ids where k = 'x2'), now() - interval '2 hours', '0e000000-0000-0000-0000-0000000000d1'));
insert into t_ids values ('m3', public.create_tournament_match((select id from t_ids where k = 'r'),
  (select id from t_ids where k = 'x1'), (select id from t_ids where k = 'x2'), now() - interval '2 hours', '0e000000-0000-0000-0000-0000000000d1'));
insert into t_ids values ('m4', public.create_tournament_match((select id from t_ids where k = 'r'),
  (select id from t_ids where k = 'x1'), (select id from t_ids where k = 'x2'), now() - interval '2 hours', '0e000000-0000-0000-0000-0000000000d1'));
insert into t_ids values ('m5', public.create_tournament_match((select id from t_ids where k = 'r'),
  '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '10 days', '0e000000-0000-0000-0000-0000000000d1'));
insert into t_ids values ('m6', public.create_tournament_match((select id from t_ids where k = 'r'),
  '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '1 hour', '0e000000-0000-0000-0000-0000000000d1'));
insert into t_ids values ('m7', public.create_tournament_match((select id from t_ids where k = 'r'),
  (select id from t_ids where k = 'x1'), (select id from t_ids where k = 'x2'), now() - interval '2 hours', '0e000000-0000-0000-0000-0000000000d1'));

-- ── R-1 carga normal: 3–1 ──────────────────────────────────────────────────
select public.submit_tournament_result((select id from t_ids where k = 'm1'), 3, 1,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'nico'), 'kind', 'GOL', 'quantity', 2)));

select tests.clear_auth();
select is((select status::text from matches where id = (select id from t_ids where k = 'm1')), 'FINALIZADO', 'R-1 el partido queda finalizado');
select ok((select elo_rating > 1000 from teams where id = (select id from t_ids where k = 'x1')), 'R-1 el ganador sube de puntaje');
select ok((select elo_score < 1000 from team_rankings where team_id = (select id from t_ids where k = 'x2') and format = 'FUTBOL_5'),
  'R-1 el perdedor baja en el puntaje del formato');
select is((select count(*)::int from tournament_match_ledger where match_id = (select id from t_ids where k = 'm1')), 2,
  'R-1 queda anotado lo que movió a cada equipo');
select is((select coalesce(sum(quantity), 0)::int from tournament_match_events
            where match_id = (select id from t_ids where k = 'm1') and kind = 'GOL'), 2, 'R-1 los goles del jugador sin cuenta se guardan');
select is((select count(*)::int from match_goals where match_id = (select id from t_ids where k = 'm1')), 0,
  'R-1 y no van a las estadísticas de cuentas');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_ok(format($$select public.submit_tournament_result(%L, 1, 0)$$, (select id from t_ids where k = 'm1')),
  'P0001', 'ALREADY_FINISHED', 'R-1 no se carga dos veces: se corrige');
select lives_ok(format($$select public.remove_tournament_player(%L)$$, (select id from t_ids where k = 'nico')),
  'R-1 a un jugador con goles se lo da de baja (D-88)');
select public.restore_tournament_player((select id from t_ids where k = 'nico'));

-- ── T6-corregir-dos-veces ──────────────────────────────────────────────────
select public.correct_tournament_result((select id from t_ids where k = 'm1'), 0, 2);
select public.correct_tournament_result((select id from t_ids where k = 'm1'), 1, 1);
select tests.clear_auth();
select is(
  (select array_agg(elo_rating order by name) from teams where id in ((select id from t_ids where k = 'x1'), (select id from t_ids where k = 'x2'))),
  array[1000, 1000], 'T6-corregir-dos-veces el puntaje queda como un empate cargado directo');
select is(
  (select array[matches_played, season_wins, season_draws, season_losses, season_goals_for, season_goals_against]
     from teams where id = (select id from t_ids where k = 'x1')),
  array[1, 0, 1, 0, 1, 1], 'T6-corregir-dos-veces partidos, resultados y goles sin duplicar');
select is(
  (select array[elo_score, matches_played, draws] from team_rankings
    where team_id = (select id from t_ids where k = 'x1') and format = 'FUTBOL_5'),
  array[1000, 1, 1], 'T6-corregir-dos-veces el puntaje del formato tampoco se duplica');
select is((select count(*)::int from elo_history where match_id = (select id from t_ids where k = 'm1')), 2,
  'T6-corregir-dos-veces una sola entrada por equipo en el historial');

-- ── R-2 anular ─────────────────────────────────────────────────────────────
insert into t_snap select 'x1', elo_rating from teams where id = (select id from t_ids where k = 'x1');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.submit_tournament_result((select id from t_ids where k = 'm2'), 3, 0);
select public.annul_tournament_match((select id from t_ids where k = 'm2'), 'Se jugó mal cargado');
select tests.clear_auth();
select is((select elo_rating::numeric from teams where id = (select id from t_ids where k = 'x1')), (select v from t_snap where k = 'x1'),
  'R-2 anular devuelve el puntaje');
select is((select status::text from matches where id = (select id from t_ids where k = 'm2')), 'CANCELADO', 'R-2 y el partido queda cancelado');

-- ── R-3 amistoso ───────────────────────────────────────────────────────────
delete from t_snap; insert into t_snap select 'x1', elo_rating from teams where id = (select id from t_ids where k = 'x1');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament_match((select id from t_ids where k = 'm3'), now() - interval '2 hours', '0e000000-0000-0000-0000-0000000000d1', 'AMISTOSO');
select public.submit_tournament_result((select id from t_ids where k = 'm3'), 2, 0);
select tests.clear_auth();
select is((select elo_rating::numeric from teams where id = (select id from t_ids where k = 'x1')), (select v from t_snap where k = 'x1'),
  'R-3 un partido que no suma no mueve el puntaje');

-- ── R-4 WO ─────────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.submit_tournament_result((select id from t_ids where k = 'm4'), 0, 0, '[]'::jsonb, 'B');
select tests.clear_auth();
select is((select status::text from matches where id = (select id from t_ids where k = 'm4')), 'WO_B', 'R-4 WO a favor de B');

-- ── T6-organizador-propio-equipo ───────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.submit_tournament_result(%L, 1, 0)$$, (select id from t_ids where k = 'm6')),
  'P0001', 'OWN_TEAM_MATCH', 'T6-organizador-propio-equipo no carga partidos de su equipo');

-- ── T6-fecha-vieja-silenciosa ──────────────────────────────────────────────
select tests.clear_auth();
delete from t_snap; insert into t_snap select 'n', count(*) from notifications;
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.submit_tournament_result((select id from t_ids where k = 'm5'), 2, 1,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'p04alfa'), 'kind', 'GOL', 'quantity', 1)));
select tests.clear_auth();
select is((select count(*)::numeric from notifications), (select v from t_snap where k = 'n'),
  'T6-fecha-vieja-silenciosa una fecha de hace 10 días no manda avisos');
select ok((select count(*) > 0 from elo_history where match_id = (select id from t_ids where k = 'm5')),
  'T6-fecha-vieja-silenciosa pero suma puntaje');

-- ── T6-jugador-en-dos-equipos ──────────────────────────────────────────────
select is(
  (select array_agg(team_id::text) from match_goals
    where match_id = (select id from t_ids where k = 'm5') and player_id = '0b000000-0000-0000-0000-000000000004'),
  array['0c000000-0000-0000-0000-0000000000a0'], 'T6-jugador-en-dos-equipos el gol cuenta para el equipo donde se cargó');

-- ── R-5 fecha de hoy sí avisa ──────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.submit_tournament_result((select id from t_ids where k = 'm6'), 1, 0);
select tests.clear_auth();
select ok((select count(*) > 0 from notifications where type = 'PARTIDO_FINALIZADO' and data->>'match_id' = (select id from t_ids where k = 'm6')::text),
  'R-5 un partido de hoy avisa a los equipos');

-- ── R-6 más goles que el marcador ──────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_ok(format($$select public.submit_tournament_result(%L, 2, 0, %L::jsonb)$$, (select id from t_ids where k = 'm7'),
    jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'nico'), 'kind', 'GOL', 'quantity', 3))::text),
  'P0001', 'GOALS_MISMATCH', 'R-6 los goles por jugador no pueden pasar el marcador');

select * from finish();
rollback;
