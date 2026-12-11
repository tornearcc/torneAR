-- ============================================================
-- 735-torneos-lecturas — Torneos etapa 1, tarea 6 (pgTAP)
-- ============================================================
-- Cubre 20261211165000. Organizador: free_agent (…10). Ajeno: cap_beta (…03).
-- División 1 (desempate por defecto: DG primero):
--   A 3–0 D · B 1–0 C · B 1–0 A · C 2–0 D  →  B 6, A 3 (+2), C 3 (+1), D 0.
-- División 2 (desempate: ENTRE_ELLOS primero):
--   P 5–0 S · Q 1–0 P · R 0–0 S  →  Q y P con 3 (Q le ganó a P), R y S con 1.
-- ============================================================

begin;
select plan(14);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Tablas', 'Palermo'));
insert into t_ids values ('d1', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Uno","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('d2', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Dos","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false,
    "tiebreakers":["ENTRE_ELLOS","DG","GF","FAIR_PLAY","SORTEO"]}'::jsonb, 'LIGA'));
insert into t_ids select k, public.create_tournament_team((select id from t_ids where k = 'd1'), 'Equipo ' || k)
  from unnest(array['A','B','C','D']) k;
insert into t_ids select k, public.create_tournament_team((select id from t_ids where k = 'd2'), 'Equipo ' || k)
  from unnest(array['P','Q','R','S']) k;

select tests.clear_auth();
insert into t_ids select 's1', id from tournament_stages where division_id = (select id from t_ids where k = 'd1');
insert into t_ids select 's2', id from tournament_stages where division_id = (select id from t_ids where k = 'd2');
insert into t_ids select 'eA', id from tournament_entries where team_id = (select id from t_ids where k = 'A');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('goleador', public.add_tournament_player((select id from t_ids where k = 'eA'), 'Goleador', 10::smallint));
insert into t_ids values ('r1', public.create_tournament_round((select id from t_ids where k = 's1')));
insert into t_ids values ('r2', public.create_tournament_round((select id from t_ids where k = 's2')));

create temp table t_res (div text, a text, b text, ga int, gb int, ev jsonb default '[]') on commit drop;
grant all on t_res to authenticated;
insert into t_res (div, a, b, ga, gb) values
  ('r1','A','D',3,0), ('r1','B','C',1,0), ('r1','B','A',1,0), ('r1','C','D',2,0),
  ('r2','P','S',5,0), ('r2','Q','P',1,0), ('r2','R','S',0,0);
update t_res set ev = jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'goleador'), 'kind', 'GOL', 'quantity', 3))
 where a = 'A' and b = 'D';

select public.submit_tournament_result(
  public.create_tournament_match((select id from t_ids where k = r.div), (select id from t_ids where k = r.a),
                                 (select id from t_ids where k = r.b), now() - interval '2 hours', '0e000000-0000-0000-0000-0000000000d1'),
  r.ga, r.gb, r.ev)
from t_res r;

-- ── L-1 tabla por DG ───────────────────────────────────────────────────────
select is(
  (select array_agg(team_name order by position) from public.get_division_standings((select id from t_ids where k = 'd1'))),
  array['Equipo B','Equipo A','Equipo C','Equipo D'], 'L-1 posiciones con desempate por diferencia de gol');
select is(
  (select array[played, won, drawn, lost, goals_for, goals_against, goal_diff, points]
     from public.get_division_standings((select id from t_ids where k = 'd1')) where team_name = 'Equipo A'),
  array[2, 1, 0, 1, 3, 1, 2, 3], 'L-1 números de un equipo');

-- ── L-2 tabla por resultado entre ellos ───────────────────────────────────
select is(
  (select array_agg(team_name order by position) from public.get_division_standings((select id from t_ids where k = 'd2'))),
  array['Equipo Q','Equipo P','Equipo R','Equipo S'], 'L-2 el partido entre ellos desempata primero');

-- ── L-3 goleadores ─────────────────────────────────────────────────────────
select is(
  (select display_name || ' ' || goals from public.get_division_scorers((select id from t_ids where k = 'd1')) where position = 1),
  'Goleador 3', 'L-3 goleador sin cuenta en la tabla de goleadores');

-- ── L-4 fixture ────────────────────────────────────────────────────────────
select is((select count(*)::int from public.get_division_fixture((select id from t_ids where k = 'd1'))), 4, 'L-4 fixture con los 4 partidos');
select is(
  (select goals_a || '-' || goals_b from public.get_division_fixture((select id from t_ids where k = 'd1'))
    where team_a_name = 'Equipo A' and team_b_name = 'Equipo D'),
  '3-0', 'L-4 con el resultado');

-- ── L-5 perfil y planteles ─────────────────────────────────────────────────
select is((public.get_tournament((select id from t_ids where k = 't'))->>'my_role'), 'ORGANIZADOR', 'L-5 el perfil dice mi rol');
select is(jsonb_array_length(public.get_tournament((select id from t_ids where k = 't'))->'divisions'), 2, 'L-5 con sus divisiones');
select is((select count(*)::int from public.get_division_entries((select id from t_ids where k = 'd1'))), 4, 'L-5 equipos de la división');
select is((select count(*)::int from public.get_my_tournaments()), 1, 'L-5 aparece en Mis torneos');

-- ── L-6 visibilidad ────────────────────────────────────────────────────────
select ok(not exists (select 1 from public.list_tournaments() where id = (select id from t_ids where k = 't')),
  'L-6 un borrador no se lista');
select public.set_tournament_status((select id from t_ids where k = 't'), 'INSCRIPCION');
select ok(exists (select 1 from public.list_tournaments() where id = (select id from t_ids where k = 't')),
  'L-6 en inscripción sí');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select throws_ok(format($$select public.get_tournament(%L)$$, (select id from t_ids where k = 't')),
  'P0001', 'NOT_ALLOWED', 'L-6 sin acceso no se ve');

select tests.clear_auth();
update app_settings set value = 1 where key = 'tournaments_public';
update tournaments set is_demo = true where id = (select id from t_ids where k = 't');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select throws_ok(format($$select public.get_tournament(%L)$$, (select id from t_ids where k = 't')),
  'P0001', 'NOT_ALLOWED', 'L-6 un torneo de prueba no se ve aunque estén abiertos para todos');

select * from finish();
rollback;
