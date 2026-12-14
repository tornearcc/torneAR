begin;
select plan(9);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Ajustes', 'Palermo'));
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
select public.upsert_tournament_division((select id from t_ids where k = 't'),
  jsonb_build_object('id', (select id from t_ids where k = 'd'), 'red_suspension', 2, 'yellow_limit', 3));
select is((select (d->>'double_yellow_suspension')::int from jsonb_array_elements(public.get_tournament((select id from t_ids where k = 't'))->'divisions') d),
  1, 'A-1 la roja por doble amarilla vale 1 fecha por defecto');

-- Roja directa: 2 fechas
select public.submit_tournament_result((select id from t_ids where k = 'm1'), 0, 0,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'pa'), 'kind', 'ROJA', 'quantity', 1)));
select is((select reason || ':' || matches from v_sus), 'Roja:2', 'A-2 roja directa = red_suspension (2)');

-- Doble amarilla del otro jugador: 1 fecha y las amarillas no se acumulan (límite 3)
select public.submit_tournament_result((select id from t_ids where k = 'm2'), 0, 0,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'pb'), 'kind', 'AMARILLA', 'quantity', 2),
                    jsonb_build_object('player_id', (select id from t_ids where k = 'pb'), 'kind', 'ROJA', 'quantity', 1)));
select is((select reason || ':' || matches from v_sus where player_id = (select id from t_ids where k = 'pb')),
  'Roja por doble amarilla:1', 'A-3 2 amarillas + roja = doble amarilla, 1 fecha');
select public.submit_tournament_result((select id from t_ids where k = 'm3'), 0, 0,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'pb'), 'kind', 'AMARILLA', 'quantity', 1)));
select is((select count(*)::int from v_sus where player_id = (select id from t_ids where k = 'pb')), 1,
  'A-4 las amarillas de la doble amarilla no suman a la acumulación');

-- El staff cambia la roja directa a 3 fechas y sobrevive a la corrección
select public.set_auto_sanction_matches((select id from v_sus where player_id = (select id from t_ids where k = 'pa')), 3);
select is((select matches from v_sus where player_id = (select id from t_ids where k = 'pa')), 3, 'A-5 el ajuste cambia las fechas');
select public.correct_tournament_result((select id from t_ids where k = 'm1'), 1, 0,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'pa'), 'kind', 'ROJA', 'quantity', 1)));
select is((select matches from v_sus where player_id = (select id from t_ids where k = 'pa')), 3, 'A-6 el ajuste sobrevive al recálculo');
select public.set_auto_sanction_matches((select id from v_sus where player_id = (select id from t_ids where k = 'pa')), 0);
select is((select count(*)::int from v_sus where player_id = (select id from t_ids where k = 'pa')), 0, 'A-7 0 fechas saca la sanción');

select public.add_tournament_sanction((select id from t_ids where k = 'd'), 'PUNTOS', '0c000000-0000-0000-0000-0000000000a0', null, null, 1, 'x');
select throws_ok(format('select public.set_auto_sanction_matches(%L, 1)', (select id from v_sus where kind = 'PUNTOS')),
  'NOT_AUTO_SANCTION', 'A-8 una sanción manual no se ajusta por acá');
insert into t_ids select 'sx', id from v_sus where reason like 'Roja por%';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format('select public.set_auto_sanction_matches(%L, 1)', (select id from t_ids where k = 'sx')),
  'NOT_STAFF', 'A-9 un capitán no puede ajustar sanciones');

select * from finish();
rollback;
