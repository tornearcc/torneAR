-- ============================================================
-- 737-torneos-partidos — los partidos de torneo en «Partidos» (pgTAP)
-- ============================================================
-- get_my_matches devuelve tournament_id y tournament_name: la app etiqueta la
-- tarjeta con el torneo y la abre en la ficha del torneo, no en el flujo de
-- desafío (propuestas, check-in, carga de los capitanes).
-- Organizador: free_agent (…10). Alfa (…a0, capitán …02) entra por invitación.
-- ============================================================

begin;
select plan(3);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Partidos', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Uno","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('rival', public.create_tournament_team((select id from t_ids where k = 'd'), 'Rival Torneo'));
insert into t_ids values ('entry', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry((select id from t_ids where k = 'entry'), true);

select tests.clear_auth();
insert into t_ids select 's', id from tournament_stages where division_id = (select id from t_ids where k = 'd');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 's')));
insert into t_ids values ('m', public.create_tournament_match((select id from t_ids where k = 'r'),
  '0c000000-0000-0000-0000-0000000000a0', (select id from t_ids where k = 'rival'), now() + interval '3 days'));

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');

select is(
  (select tournament_name from public.get_my_matches('0c000000-0000-0000-0000-0000000000a0') where id = (select id from t_ids where k = 'm')),
  'Copa Partidos',
  'get_my_matches: el partido de torneo trae el nombre del torneo');

select is(
  (select tournament_id from public.get_my_matches('0c000000-0000-0000-0000-0000000000a0') where id = (select id from t_ids where k = 'm')),
  (select id from t_ids where k = 't'),
  'get_my_matches: y su tournament_id');

select ok(
  not exists (select 1 from public.get_my_matches('0c000000-0000-0000-0000-0000000000a0')
               where id <> (select id from t_ids where k = 'm') and tournament_id is not null),
  'get_my_matches: los partidos comunes no tienen torneo');

select * from finish();
rollback;
