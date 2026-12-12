-- ============================================================
-- 747-torneos-control-checkin — check-in de los equipos (pgTAP)
-- ============================================================
-- Alfa (…a0, capitán …02, jugador …04) contra Beta (…b0). Cancha: Parque
-- Sarmiento (…d1, -34.5445, -58.4739).
-- ============================================================

begin;
select plan(7);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Check-in', 'Palermo'));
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

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 'liga'), 'Fecha 1'));
insert into t_ids values ('ya', public.create_tournament_match((select id from t_ids where k = 'r'),
  '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() + interval '20 minutes', '0e000000-0000-0000-0000-0000000000d1'));
insert into t_ids values ('tarde', public.create_tournament_match((select id from t_ids where k = 'r'),
  '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() + interval '5 hours', '0e000000-0000-0000-0000-0000000000d1'));

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.tournament_checkin(%L, %L, -34.5445, -58.4739)$$, (select id from t_ids where k = 'ya'), '0c000000-0000-0000-0000-0000000000a0'),
  'P0001', 'CHECKIN_DISABLED', 'C-1 sin check-in en la división');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.upsert_tournament_division((select id from t_ids where k = 't'),
  jsonb_build_object('id', (select id from t_ids where k = 'd'), 'checkin_required', true));

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.tournament_checkin(%L, %L, -34.5445, -58.4739)$$, (select id from t_ids where k = 'tarde'), '0c000000-0000-0000-0000-0000000000a0'),
  'P0001', 'CHECKIN_WINDOW', 'C-2 faltan más de 60 minutos');
select throws_ok(format($$select public.tournament_checkin(%L, %L, -34.60, -58.38)$$, (select id from t_ids where k = 'ya'), '0c000000-0000-0000-0000-0000000000a0'),
  'P0001', 'TOO_FAR', 'C-3 lejos de la cancha');
select public.tournament_checkin((select id from t_ids where k = 'ya'), '0c000000-0000-0000-0000-0000000000a0', -34.5446, -58.4740);
select public.tournament_checkin((select id from t_ids where k = 'ya'), '0c000000-0000-0000-0000-0000000000a0', -34.5446, -58.4740);
select is((select count(*)::int from public.get_match_checkins((select id from t_ids where k = 'ya'))), 1, 'C-4 check-in hecho (y repetirlo no duplica)');
select ok((select distance_m < 50 from public.get_match_checkins((select id from t_ids where k = 'ya'))), 'C-5 guarda la distancia');
select throws_ok(format($$select public.tournament_checkin(%L, %L, -34.5445, -58.4739)$$, (select id from t_ids where k = 'ya'), '0c000000-0000-0000-0000-0000000000b0'),
  'P0001', 'NOT_TEAM_ADMIN', 'C-6 no hace el check-in del rival');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.tournament_checkin(%L, %L, -34.5445, -58.4739)$$, (select id from t_ids where k = 'ya'), '0c000000-0000-0000-0000-0000000000a0'),
  'P0001', 'NOT_TEAM_ADMIN', 'C-7 un jugador común no hace el check-in');

select * from finish();
rollback;
