-- ============================================================
-- 733-torneos-fixture — Torneos etapa 1, tarea 4 (pgTAP)
-- ============================================================
-- Cubre 20261211163000. Organizador: free_agent (…10).
-- Canchas del seed: …d1 y …d2. Equipos «solo torneo» creados acá.
-- ============================================================

begin;
select plan(16);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Fixture', 'Palermo'));
-- d6: 6 equipos · d5: 5 equipos (impar)
insert into t_ids values ('d6', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Seis","category":"HOMBRES","format":"FUTBOL_5"}'::jsonb, 'LIGA'));
insert into t_ids values ('d5', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Cinco","category":"HOMBRES","format":"FUTBOL_5"}'::jsonb, 'LIGA'));
select public.create_tournament_team((select id from t_ids where k = 'd6'), 'Seis ' || i) from generate_series(1, 6) i;
select public.create_tournament_team((select id from t_ids where k = 'd5'), 'Cinco ' || i) from generate_series(1, 5) i;

select tests.clear_auth();
insert into t_ids select 's6', id from tournament_stages where division_id = (select id from t_ids where k = 'd6');
insert into t_ids select 's5', id from tournament_stages where division_id = (select id from t_ids where k = 'd5');

-- Próximo domingo como primer día.
create temp table t_dates as select (current_date + ((7 - extract(dow from current_date)::int) % 7) + 7) as first_sunday;
grant all on t_dates to authenticated;

-- ── F-1 liga de 6 a una rueda ──────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is(
  public.generate_league_fixture((select id from t_ids where k = 's6'), jsonb_build_object(
    'legs', 1, 'start_date', (select first_sunday from t_dates), 'weekdays', jsonb_build_array(0),
    'start_time', '14:00', 'match_minutes', 60,
    'venue_ids', jsonb_build_array('0e000000-0000-0000-0000-0000000000d1', '0e000000-0000-0000-0000-0000000000d2'))),
  15, 'F-1 seis equipos a una rueda: 15 partidos');

select tests.clear_auth();
select is((select count(*)::int from tournament_rounds where stage_id = (select id from t_ids where k = 's6')), 5,
  'F-1 en 5 fechas');
select is(
  (select count(*)::int from (
     select r.id, x.team_id, count(*) c
       from tournament_rounds r join matches m on m.round_id = r.id
       cross join lateral (values (m.team_a_id), (m.team_b_id)) x(team_id)
      where r.stage_id = (select id from t_ids where k = 's6')
      group by r.id, x.team_id having count(*) > 1) z),
  0, 'F-1 nadie juega dos veces en una fecha');
select is(
  (select count(distinct least(team_a_id::text, team_b_id::text) || greatest(team_a_id::text, team_b_id::text))::int
     from matches where tournament_id = (select id from t_ids where k = 't') and division_id = (select id from t_ids where k = 'd6')),
  15, 'F-1 los 15 cruces son distintos');
-- 3 partidos por fecha, 2 canchas, 60 minutos desde las 14: dos a las 14 y uno a las 15.
select is(
  (select array_agg(to_char(m.scheduled_at at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI') order by m.scheduled_at, m.venue_id)
     from matches m join tournament_rounds r on r.id = m.round_id
    where r.stage_id = (select id from t_ids where k = 's6') and r.number = 1),
  array['14:00','14:00','15:00'], 'F-1 los horarios se reparten en turnos y canchas');
select is(
  (select count(distinct m.venue_id)::int from matches m join tournament_rounds r on r.id = m.round_id
    where r.stage_id = (select id from t_ids where k = 's6') and r.number = 1
      and to_char(m.scheduled_at at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI') = '14:00'),
  2, 'F-1 los dos de las 14 van en canchas distintas');
select is(
  (select array_agg(distinct m.status::text) from matches m where m.division_id = (select id from t_ids where k = 'd6')),
  array['CONFIRMADO'], 'F-1 con fecha y hora quedan confirmados');
select is(
  (select array_agg(distinct m.match_type::text) from matches m where m.division_id = (select id from t_ids where k = 'd6')),
  array['RANKING'], 'F-1 la división suma al puntaje: partidos de ranking');

-- ── T5-impar: liga de 5 ─────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is(
  public.generate_league_fixture((select id from t_ids where k = 's5'), jsonb_build_object(
    'legs', 1, 'start_date', (select first_sunday from t_dates), 'weekdays', jsonb_build_array(0),
    'start_time', '14:00', 'match_minutes', 60,
    'venue_ids', jsonb_build_array('0e000000-0000-0000-0000-0000000000d1'),
    'skip_dates', jsonb_build_array((select first_sunday + 7 from t_dates)))),
  10, 'T5-impar cinco equipos: 10 partidos');
select tests.clear_auth();
select is((select count(*)::int from tournament_rounds where stage_id = (select id from t_ids where k = 's5')), 5,
  'T5-impar en 5 fechas, cada una con un libre');
select is(
  (select (min(m.scheduled_at) at time zone 'America/Argentina/Buenos_Aires')::date from matches m
     join tournament_rounds r on r.id = m.round_id
    where r.stage_id = (select id from t_ids where k = 's5') and r.number = 2),
  (select first_sunday + 14 from t_dates), 'F-2 la fecha 2 saltea el domingo sin partidos');

-- ── F-3 dos ruedas ──────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is(
  public.generate_league_fixture((select id from t_ids where k = 's6'), jsonb_build_object(
    'legs', 2, 'start_date', (select first_sunday from t_dates), 'weekdays', jsonb_build_array(0),
    'start_time', '14:00', 'match_minutes', 60,
    'venue_ids', jsonb_build_array('0e000000-0000-0000-0000-0000000000d1'))),
  30, 'F-3 regenerar a dos ruedas: 30 partidos');
select tests.clear_auth();
select is(
  (select count(*)::int from matches where division_id = (select id from t_ids where k = 'd6')), 30,
  'F-3 se reemplazó el fixture anterior');
select is(
  (select count(*)::int from (select team_a_id, team_b_id from matches where division_id = (select id from t_ids where k = 'd6')
     group by 1, 2 having count(*) > 1) z),
  0, 'F-3 cada cruce va una vez de local y otra de visitante');

-- ── F-4 fuera de los barridos y del antiabuso ──────────────────────────────
update matches set scheduled_at = now() - interval '3 days'
 where id = (select id from matches where division_id = (select id from t_ids where k = 'd6') limit 1);
select public.sweep_stale_matches();
select is(
  (select count(*)::int from matches where division_id = (select id from t_ids where k = 'd6') and status <> 'CONFIRMADO'),
  0, 'F-4 el barrido no toca partidos de torneo');

select ok(
  public.is_ranking_match_allowed(
    (select team_a_id from matches where division_id = (select id from t_ids where k = 'd6') limit 1),
    (select team_b_id from matches where division_id = (select id from t_ids where k = 'd6') limit 1),
    (select id from seasons where is_active)),
  'F-4 los partidos de torneo no cuentan para el tope entre dos equipos');

select * from finish();
rollback;
