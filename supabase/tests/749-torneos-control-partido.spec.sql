-- ============================================================
-- 749-torneos-control-partido — lo que la ficha del partido le dice a cada uno (pgTAP)
-- ============================================================
begin;
select plan(4);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Ficha', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false,"result_mode":"CAPITANES"}'::jsonb, 'LIGA'));
select public.upsert_tournament_division((select id from t_ids where k = 't'),
  jsonb_build_object('id', (select id from t_ids where k = 'd'), 'result_mode', 'CAPITANES'));
insert into t_ids values ('ea', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eb', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0'));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry((select id from t_ids where k = 'ea'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry((select id from t_ids where k = 'eb'), true);
select tests.clear_auth();
insert into t_ids select 'liga', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
update app_settings set value = 1 where key = 'tournaments_public';
update tournaments set status = 'EN_CURSO' where id = (select id from t_ids where k = 't');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 'liga'), 'Fecha 1'));
insert into t_ids values ('m', public.create_tournament_match((select id from t_ids where k = 'r'),
  '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now()));

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select is(public.get_tournament_match((select id from t_ids where k = 'm'))->'control'->>'my_captain_side', 'B',
  'P-1 el capitán de Beta carga del lado B');
select public.propose_tournament_result((select id from t_ids where k = 'm'), 1, 0);
select is((public.get_tournament_match((select id from t_ids where k = 'm'))->'control'->>'my_proposal')::boolean, true,
  'P-2 sabe que ya cargó');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select is(public.get_tournament_match((select id from t_ids where k = 'm'))->'control'->>'my_captain_side', null,
  'P-3 un jugador común no carga');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is((public.get_tournament_match((select id from t_ids where k = 'm'))->'control'->>'proposal_count')::int, 1,
  'P-4 el organizador ve que hay una carga');

select * from finish();
rollback;
