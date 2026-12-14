-- ============================================================
-- 746-torneos-control-sanciones — suspensiones y quita de puntos (pgTAP)
-- ============================================================
-- Organizador: free_agent (…10). Alfa (…a0, jugador …04) contra Beta (…b0,
-- jugador …07). Cinco partidos seguidos, una hora entre cada uno.
-- ============================================================

begin;
select plan(14);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Sanciones', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('ea', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eb', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0'));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry((select id from t_ids where k = 'ea'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry((select id from t_ids where k = 'eb'), true);

select tests.clear_auth();
insert into t_ids select 'liga', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
insert into t_ids select 'pa', id from tournament_players where entry_id = (select id from t_ids where k = 'ea') and profile_id = '0b000000-0000-0000-0000-000000000004';
insert into t_ids select 'pb', id from tournament_players where entry_id = (select id from t_ids where k = 'eb') and profile_id = '0b000000-0000-0000-0000-000000000007';

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 'liga'), 'Fecha 1'));
do $$ begin
  for n in 1..5 loop
    insert into t_ids values ('m' || n, public.create_tournament_match((select id from t_ids where k = 'r'),
      '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '10 hours' + n * interval '1 hour'));
  end loop;
end $$;

create temp view v_sus as
  select * from public.get_division_sanctions((select id from t_ids where k = 'd'));
grant select on v_sus to authenticated;

-- ── Amarillas acumuladas (5 = 1 fecha) ─────────────────────────────────────
select public.submit_tournament_result((select id from t_ids where k = 'm1'), 0, 0,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'pa'), 'kind', 'AMARILLA', 'quantity', 3)));
select is((select count(*)::int from v_sus), 0, 'S-1 con 3 amarillas no hay suspensión');
select public.submit_tournament_result((select id from t_ids where k = 'm2'), 0, 0,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'pa'), 'kind', 'AMARILLA', 'quantity', 2)));
select is((select kind || ':' || source || ':' || matches || ':' || remaining from v_sus), 'SUSPENSION:AUTO:1:1',
  'S-2 la quinta amarilla suspende 1 fecha');
select is((select player_id from public.get_match_suspended_players((select id from t_ids where k = 'm3'))),
  (select id from t_ids where k = 'pa'), 'S-3 figura suspendido en el partido siguiente');

select public.correct_tournament_result((select id from t_ids where k = 'm2'), 1, 0,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'pa'), 'kind', 'AMARILLA', 'quantity', 2)));
select is((select count(*)::int from v_sus), 1, 'S-4 corregir el partido no duplica la sanción');

select public.submit_tournament_result((select id from t_ids where k = 'm3'), 0, 0);
select is((select remaining from v_sus), 0, 'S-5 con el partido siguiente jugado, la cumplió');
select is((select count(*)::int from public.get_match_suspended_players((select id from t_ids where k = 'm4'))), 0,
  'S-6 y ya no figura suspendido');

select public.annul_tournament_match((select id from t_ids where k = 'm2'));
select is((select count(*)::int from v_sus), 0, 'S-7 anular el partido borra la suspensión');

-- ── Roja directa ───────────────────────────────────────────────────────────
select public.submit_tournament_result((select id from t_ids where k = 'm4'), 0, 1,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'pb'), 'kind', 'ROJA')));
select is((select player_id from public.get_match_suspended_players((select id from t_ids where k = 'm5'))),
  (select id from t_ids where k = 'pb'), 'S-8 la roja suspende el partido siguiente');

-- ── Manuales ───────────────────────────────────────────────────────────────
select is((select points from public.get_division_standings((select id from t_ids where k = 'd')) where team_id = '0c000000-0000-0000-0000-0000000000a0'),
  2, 'S-9 Alfa tiene 2 puntos');
insert into t_ids values ('qp', public.add_tournament_sanction((select id from t_ids where k = 'd'), 'PUNTOS',
  '0c000000-0000-0000-0000-0000000000a0', null, null, 3, 'Incidentes'));
select is((select points from public.get_division_standings((select id from t_ids where k = 'd')) where team_id = '0c000000-0000-0000-0000-0000000000a0'),
  -1, 'S-10 la quita de 3 puntos baja la tabla');
insert into t_ids values ('ms', public.add_tournament_sanction((select id from t_ids where k = 'd'), 'SUSPENSION',
  null, (select id from t_ids where k = 'pa'), 2, null, 'Agresión'));
select is((select team_id || ':' || remaining from v_sus where id = (select id from t_ids where k = 'ms')),
  '0c000000-0000-0000-0000-0000000000a0:2', 'S-11 suspensión manual de 2 fechas para el equipo del jugador');
select public.delete_tournament_sanction((select id from t_ids where k = 'ms'));
select is((select count(*)::int from v_sus where source = 'MANUAL'), 1, 'S-12 se borra la manual');
select throws_ok(format($$select public.delete_tournament_sanction(%L)$$, (select id from v_sus where source = 'AUTO')),
  'P0001', 'AUTO_SANCTION', 'S-13 la automática no se borra a mano');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.add_tournament_sanction(%L, 'PUNTOS', %L, null, null, 3, null)$$,
  (select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0'),
  'P0001', 'NOT_STAFF', 'S-14 un capitán no sanciona');

select * from finish();
rollback;
