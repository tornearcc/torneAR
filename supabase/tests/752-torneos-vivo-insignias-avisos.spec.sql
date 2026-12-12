-- ============================================================
-- 752-torneos-vivo-insignias-avisos — en vivo, insignias y avisos (pgTAP)
-- ============================================================
-- Organizador: free_agent (…10). Alfa (…a0, capitán …02, jugador …04) y
-- Beta (…b0, capitán …03). Liga con carga de capitanes (avisos) y una final
-- de eliminación directa (en vivo, cambio de horario e insignias).
-- ============================================================

begin;
select plan(17);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Vivo', 'Palermo'));
select public.set_tournament_status((select id from t_ids where k = 't'), 'INSCRIPCION');
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Liga","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('d2', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Final","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ELIMINACION'));
insert into t_ids values ('ea', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eb', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0'));
insert into t_ids values ('ea2', public.invite_team_to_tournament((select id from t_ids where k = 'd2'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eb2', public.invite_team_to_tournament((select id from t_ids where k = 'd2'), '0c000000-0000-0000-0000-0000000000b0'));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry((select id from t_ids where k = 'ea'), true);
select public.respond_tournament_entry((select id from t_ids where k = 'ea2'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry((select id from t_ids where k = 'eb'), true);
select public.respond_tournament_entry((select id from t_ids where k = 'eb2'), true);

select tests.clear_auth();
insert into t_ids select 'liga', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
insert into t_ids select 'llave', id from tournament_stages where division_id = (select id from t_ids where k = 'd2');
insert into t_ids select 'p4', id from tournament_players where entry_id = (select id from t_ids where k = 'ea2') and profile_id = '0b000000-0000-0000-0000-000000000004';
delete from notifications;

-- ── Avisos de la carga de capitanes ────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.upsert_tournament_division((select id from t_ids where k = 't'),
  jsonb_build_object('id', (select id from t_ids where k = 'd'), 'result_mode', 'CAPITANES'));
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 'liga'), 'Fecha 1'));
insert into t_ids values ('m', public.create_tournament_match((select id from t_ids where k = 'r'),
  '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '2 hours'));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.propose_tournament_result((select id from t_ids where k = 'm'), 1, 0);
select tests.clear_auth();
select is((select count(*)::int from notifications where profile_id = '0b000000-0000-0000-0000-000000000003' and title like '%rival cargó%'),
  1, 'W-1 al otro capitán le llega «el rival cargó»');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select is(public.propose_tournament_result((select id from t_ids where k = 'm'), 0, 0), 'DIFERENTE', 'W-2 cargas distintas');
select tests.clear_auth();
select is((select count(*)::int from notifications where profile_id = '0b000000-0000-0000-0000-000000000010' and title like '%no coinciden%'),
  1, 'W-3 al organizador le llega «las cargas no coinciden»');
select ok((select data->>'url' from notifications where profile_id = '0b000000-0000-0000-0000-000000000010' and title like '%no coinciden%')
  like 'tornear://organizer/%/validate/%', 'W-4 el aviso abre la validación');

-- ── Final: horario, en vivo ─────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.create_bracket((select id from t_ids where k = 'llave'),
  array['0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0']::uuid[]);
select tests.clear_auth();
insert into t_ids select 'fin', match_id from tournament_bracket_slots where stage_id = (select id from t_ids where k = 'llave');
delete from notifications;
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament_match((select id from t_ids where k = 'fin'), now() - interval '1 hour', null, 'AMISTOSO');
select tests.clear_auth();
select is((select count(*)::int from notifications where title like '%Cambió tu partido%'), 0, 'W-5 ponerle horario por primera vez no avisa');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament_match((select id from t_ids where k = 'fin'), now() - interval '30 minutes', null, 'AMISTOSO');
select tests.clear_auth();
select ok((select count(distinct profile_id)::int from notifications where title like '%Cambió tu partido%') >= 4,
  'W-6 cambiar el horario avisa a los dos equipos');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format('select public.start_tournament_match_live(%L)', (select id from t_ids where k = 'fin')), 'NOT_STAFF',
  'V-1 un capitán no pone el partido en vivo');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.start_tournament_match_live((select id from t_ids where k = 'fin'));
select throws_ok(format('select public.start_tournament_match_live(%L)', (select id from t_ids where k = 'fin')), 'ALREADY_LIVE',
  'V-2 no se empieza dos veces');
select public.set_tournament_live_score((select id from t_ids where k = 'fin'), 2, 1);
select is((select goals_a || '-' || goals_b from public.get_tournament_live((select id from t_ids where k = 't'))), '2-1',
  'V-3 el marcador en vivo se ve en la ficha');
select public.cancel_tournament_live((select id from t_ids where k = 'fin'));
select is((select status::text from matches where id = (select id from t_ids where k = 'fin')), 'CONFIRMADO', 'V-4 cancelar el en vivo vuelve atrás');
select public.start_tournament_match_live((select id from t_ids where k = 'fin'));
select public.submit_tournament_result((select id from t_ids where k = 'fin'), 2, 1,
  jsonb_build_array(jsonb_build_object('player_id', (select id from t_ids where k = 'p4'), 'kind', 'GOL', 'quantity', 2)));
select is((select status::text from matches where id = (select id from t_ids where k = 'fin')), 'FINALIZADO', 'V-5 el resultado se carga desde el en vivo');
select is((select count(*)::int from public.get_tournament_live((select id from t_ids where k = 't'))), 0, 'V-6 ya no está en vivo');

-- ── Insignias ───────────────────────────────────────────────────────────────
select is((select string_agg(kind, ',') from public.get_team_tournament_honors('0c000000-0000-0000-0000-0000000000a0')), 'CAMPEON',
  'I-1 el ganador de la final es campeón');
select is((select string_agg(kind, ',') from public.get_team_tournament_honors('0c000000-0000-0000-0000-0000000000b0')), 'SUBCAMPEON',
  'I-2 el perdedor es subcampeón');
select is((select goals || ':' || array_to_string(honors, ',') from public.get_profile_tournaments('0b000000-0000-0000-0000-000000000004')
            where division_name = 'Final'), '2:CAMPEON', 'I-3 el jugador ve sus goles y el título (sin goleador hasta que termine)');
select public.set_tournament_status((select id from t_ids where k = 't'), 'EN_CURSO');
select public.set_tournament_status((select id from t_ids where k = 't'), 'FINALIZADO');
select is((select array_to_string(honors, ',') from public.get_profile_tournaments('0b000000-0000-0000-0000-000000000004')
            where division_name = 'Final'), 'CAMPEON,GOLEADOR', 'I-4 con el torneo terminado, también es goleador');

select * from finish();
rollback;
