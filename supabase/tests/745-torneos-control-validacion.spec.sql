-- ============================================================
-- 745-torneos-control-validacion — los capitanes cargan y el staff valida (pgTAP)
-- ============================================================
-- Organizador: free_agent (…10). Alfa (…a0, capitán …02, jugador …04) contra
-- Beta (…b0, capitán …03, jugador …07). Árbitro: trotamundos (…11) no sirve
-- (juega en Alfa), así que el árbitro es cap_gamma (…08).
-- ============================================================

begin;
select plan(20);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Validación', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('ea', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eb', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0'));
select public.add_tournament_staff((select id from t_ids where k = 't'), 'cap_gamma', 'ARBITRO');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry((select id from t_ids where k = 'ea'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry((select id from t_ids where k = 'eb'), true);

select tests.clear_auth();
insert into t_ids select 'liga', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
insert into t_ids select 'p_alfa', id from tournament_players where entry_id = (select id from t_ids where k = 'ea') and profile_id = '0b000000-0000-0000-0000-000000000004';
insert into t_ids select 'p_beta', id from tournament_players where entry_id = (select id from t_ids where k = 'eb') and profile_id = '0b000000-0000-0000-0000-000000000007';
grant select on matches, match_results, tournament_result_log, tournament_match_events to authenticated;
alter table tournament_result_log disable row level security; -- solo dentro del test (rollback)
alter table tournament_match_events disable row level security;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 'liga'), 'Fecha 1'));
insert into t_ids values ('m1', public.create_tournament_match((select id from t_ids where k = 'r'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '2 hours'));
insert into t_ids values ('m2', public.create_tournament_match((select id from t_ids where k = 'r'), '0c000000-0000-0000-0000-0000000000b0', '0c000000-0000-0000-0000-0000000000a0', now() - interval '1 hours'));
insert into t_ids values ('m3', public.create_tournament_match((select id from t_ids where k = 'r'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '30 minutes'));

-- ── En modo STAFF los capitanes no cargan ───────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.propose_tournament_result(%L, 1, 0)$$, (select id from t_ids where k = 'm1')),
  'P0001', 'CAPTAINS_DISABLED', 'V-1 en modo «cargo yo» el capitán no carga');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.upsert_tournament_division((select id from t_ids where k = 't'),
  jsonb_build_object('id', (select id from t_ids where k = 'd'), 'result_mode', 'CAPITANES'));

-- ── Una carga sola queda pendiente ─────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select is(public.propose_tournament_result((select id from t_ids where k = 'm1'), 2, 1,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'p_alfa'), 'kind', 'GOL', 'quantity', 2))),
  'PENDIENTE', 'V-2 la primera carga queda pendiente');
select is((select status::text from matches where id = (select id from t_ids where k = 'm1')), 'CONFIRMADO', 'V-3 el partido no se cierra');
select is((select count(*)::int from match_results where match_id = (select id from t_ids where k = 'm1')), 0, 'V-4 y no mueve la tabla');
select throws_ok(format($$select public.propose_tournament_result(%L, 2, 1, %L::jsonb)$$, (select id from t_ids where k = 'm1'),
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'p_beta'), 'kind', 'GOL'))),
  'P0001', 'PLAYER_NOT_IN_TEAM', 'V-5 el capitán sólo carga a los suyos');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.propose_tournament_result(%L, 2, 1)$$, (select id from t_ids where k = 'm1')),
  'P0001', 'NOT_CAPTAIN', 'V-6 un jugador común no carga');

-- ── Las dos cargas coinciden: queda oficial ────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select is(public.propose_tournament_result((select id from t_ids where k = 'm1'), 2, 1,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'p_beta'), 'kind', 'GOL'))),
  'OFICIAL', 'V-7 si coinciden, queda oficial');
select is((select status::text from matches where id = (select id from t_ids where k = 'm1')), 'FINALIZADO', 'V-8 el partido se cierra');
select is((select string_agg(goals_scored::text, '-' order by team_id) from match_results where match_id = (select id from t_ids where k = 'm1')),
  '2-1', 'V-9 con el marcador cargado');
select is((select count(distinct team_id)::int from tournament_match_events where match_id = (select id from t_ids where k = 'm1') and kind = 'GOL'), 2,
  'V-10 y los goles de cada equipo (los cargó cada capitán)');
select is((select action || ':' || jsonb_array_length(payload->'proposals') from tournament_result_log
            where match_id = (select id from t_ids where k = 'm1')), 'VALIDACION:2',
  'V-11 el registro guarda quién cargó');

-- ── No coinciden: lo resuelve el staff ─────────────────────────────────────
select is(public.propose_tournament_result((select id from t_ids where k = 'm2'), 0, 0), 'PENDIENTE', 'V-12 Beta carga 0-0');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select is(public.propose_tournament_result((select id from t_ids where k = 'm2'), 1, 0), 'DIFERENTE', 'V-13 Alfa carga 1-0: no coinciden');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000008');
select is((select differs::text || '/' || proposals from public.get_division_pending_validations((select id from t_ids where k = 'd'))
            where match_id = (select id from t_ids where k = 'm2')), 'true/2', 'V-14 el staff lo ve para validar');
select public.accept_tournament_proposal((select id from t_ids where k = 'm2'), '0c000000-0000-0000-0000-0000000000a0');
select is((select status::text from matches where id = (select id from t_ids where k = 'm2')), 'FINALIZADO', 'V-15 el árbitro acepta la carga de Alfa');
select is((select actor from tournament_result_log where match_id = (select id from t_ids where k = 'm2')),
  '0b000000-0000-0000-0000-000000000008'::uuid, 'V-16 y queda registrado quién validó');

-- ── Antes de jugarse no se carga ───────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('m4', public.create_tournament_match((select id from t_ids where k = 'r'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() + interval '1 day'));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.propose_tournament_result(%L, 1, 0)$$, (select id from t_ids where k = 'm4')),
  'P0001', 'MATCH_NOT_STARTED', 'V-20 el capitán carga recién cuando empieza el partido');

-- ── Rechazar y cargar directo ──────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.propose_tournament_result((select id from t_ids where k = 'm3'), 5, 0);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000008');
select public.reject_tournament_proposals((select id from t_ids where k = 'm3'));
select is((select count(*)::int from public.get_match_proposals((select id from t_ids where k = 'm3'))), 0, 'V-17 rechazar borra las cargas');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.propose_tournament_result((select id from t_ids where k = 'm3'), 0, 3);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.submit_tournament_result((select id from t_ids where k = 'm3'), 1, 1);
select is((select count(*)::int from public.get_match_proposals((select id from t_ids where k = 'm3'))), 0, 'V-18 si el staff carga directo, se borran');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.propose_tournament_result(%L, 1, 1)$$, (select id from t_ids where k = 'm3')),
  'P0001', 'ALREADY_FINISHED', 'V-19 con el resultado oficial ya no se carga');

select * from finish();
rollback;
