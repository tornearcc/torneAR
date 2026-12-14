begin;
select plan(4);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Bajas', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false,"points_win":2,"points_draw":1,"points_loss":0,"tiebreakers":["ENTRE_ELLOS","GF"]}'::jsonb, 'LIGA'));
insert into t_ids values ('A', public.create_tournament_team((select id from t_ids where k = 'd'), 'Equipo A'));
insert into t_ids values ('B', public.create_tournament_team((select id from t_ids where k = 'd'), 'Equipo B'));
insert into t_ids values ('C', public.create_tournament_team((select id from t_ids where k = 'd'), 'Equipo C'));
insert into t_ids values ('D', public.create_tournament_team((select id from t_ids where k = 'd'), 'Equipo D'));
select tests.clear_auth();
insert into t_ids select 'liga', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 'liga'), 'Fecha 1'));
insert into t_ids values ('m1', public.create_tournament_match((select id from t_ids where k = 'r'),
  (select id from t_ids where k = 'A'), (select id from t_ids where k = 'C')));
insert into t_ids values ('m2', public.create_tournament_match((select id from t_ids where k = 'r'),
  (select id from t_ids where k = 'B'), (select id from t_ids where k = 'D')));
select public.submit_tournament_result((select id from t_ids where k = 'm1'), 1, 0);
select public.submit_tournament_result((select id from t_ids where k = 'm2'), 5, 0);
-- C se baja después de haber jugado: su partido con A queda en la tabla de A.
select tests.clear_auth();
insert into t_ids select 'eC', e.id from tournament_entries e where e.team_id = (select id from t_ids where k = 'C');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.withdraw_tournament_entry((select id from t_ids where k = 'eC'), 'ANULAR');

create temp view v_tab as select * from public.get_division_standings((select id from t_ids where k = 'd'));
grant select on v_tab to authenticated;

select is((select points from v_tab where team_id = (select id from t_ids where k = 'A')), 2,
  'T-1 el partido ganado contra un equipo que se bajó sigue sumando');
select is((select team_name from v_tab where "position" = 1), 'Equipo B',
  'T-2 «entre ellos» no cuenta partidos contra equipos que se bajaron: A y B empatan y desempata GF');

-- Partido de ranking sin cancha: al cargar el resultado toma la cancha del torneo.
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t2', public.create_tournament('Copa Ranking', 'Palermo'));
select public.update_tournament((select id from t_ids where k = 't2'),
  jsonb_build_object('venue_ids', jsonb_build_array((select id from venues order by name limit 1))));
insert into t_ids values ('d2', public.upsert_tournament_division((select id from t_ids where k = 't2'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":true}'::jsonb, 'LIGA'));
insert into t_ids values ('X', public.create_tournament_team((select id from t_ids where k = 'd2'), 'Equipo X'));
insert into t_ids values ('Y', public.create_tournament_team((select id from t_ids where k = 'd2'), 'Equipo Y'));
select tests.clear_auth();
insert into t_ids select 'liga2', id from tournament_stages where division_id = (select id from t_ids where k = 'd2');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r2', public.create_tournament_round((select id from t_ids where k = 'liga2'), 'Fecha 1'));
insert into t_ids values ('m3', public.create_tournament_match((select id from t_ids where k = 'r2'),
  (select id from t_ids where k = 'X'), (select id from t_ids where k = 'Y')));
select lives_ok($q$ select public.submit_tournament_result((select id from t_ids where k = 'm3'), 2, 1) $q$,
  'T-3 un partido de ranking sin cancha se puede cargar si el torneo tiene cancha');
select tests.clear_auth();
select is((select venue_id from matches where id = (select id from t_ids where k = 'm3')),
  (select id from venues order by name limit 1), 'T-4 el partido queda con la cancha del torneo');

select * from finish();
rollback;
