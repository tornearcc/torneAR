-- ============================================================
-- 756-torneos-tanda-1 — fallas de la revisión del 12/12 (pgTAP)
-- ============================================================
-- G: los capitanes no manejan un partido de torneo por el flujo común.
-- B: la baja de cuenta borra el nombre del plantel.
-- N: reprogramar avisa una sola vez.
-- T: terminar se puede deshacer; cancelar cancela los partidos pendientes.
-- Organizador: free_agent (…10). Alfa (…a0, capitán …02, jugador …04) y
-- Beta (…b0, capitán …03).
-- ============================================================

begin;
select plan(31);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Tanda', 'Palermo'));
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
insert into t_ids select k, public.create_tournament_match((select id from t_ids where k = 'r'),
    '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', at, v)
  from (values ('hoy', now() + interval '20 minutes', '0e000000-0000-0000-0000-0000000000d1'::uuid),
               ('vivo', now() + interval '1 hour', null), ('jugado', now() + interval '3 hours', null),
               ('futuro', now() + interval '3 days', null), ('sinfecha', null, null)) x(k, at, v);
select public.start_tournament_match_live((select id from t_ids where k = 'vivo'));

-- Un partido común entre los mismos equipos: lo de siempre tiene que seguir andando.
select tests.clear_auth();
insert into t_ids values ('comun', gen_random_uuid());
insert into matches (id, team_a_id, team_b_id, season_id, status, match_type, format, scheduled_at)
select (select id from t_ids where k = 'comun'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0',
       (select id from seasons where is_active limit 1), 'CONFIRMADO', 'AMISTOSO', 'FUTBOL_5', now() + interval '5 days';

create temp table t_players as
  select jsonb_agg(jsonb_build_object('profile_id', profile_id, 'lineup_role', 'TITULAR')) players
    from (select profile_id from team_members where team_id = '0c000000-0000-0000-0000-0000000000a0' limit 5) x;
grant select on t_players to authenticated;

-- ── G. El flujo común no toca un partido de torneo ──────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_matching(format($$select public.request_match_cancellation(%L, '0c000000-0000-0000-0000-0000000000a0', 'CLIMA', null)$$,
  (select id from t_ids where k = 'futuro')), '^TOURNAMENT_MATCH', 'G-1 un capitán no pide cancelar');
select throws_matching(format($$select public.checkin_team(%L, '0c000000-0000-0000-0000-0000000000a0', -34.5445, -58.4739)$$,
  (select id from t_ids where k = 'hoy')), '^TOURNAMENT_MATCH', 'G-2 sin check-in común');
select throws_matching(format($$select public.submit_team_checkin(%L, '0c000000-0000-0000-0000-0000000000a0', %L, -34.5445, -58.4739)$$,
  (select id from t_ids where k = 'hoy'), (select players from t_players)), '^TOURNAMENT_MATCH', 'G-3 sin lista común');
select throws_ok(format($$select public.claim_wo(%L, '0c000000-0000-0000-0000-0000000000a0', 'No vino', 'foto.jpg')$$,
  (select id from t_ids where k = 'hoy')), 'P0001', null, 'G-4 un capitán no reclama WO (sin check-in común no hay reclamo)');
select throws_ok(format($$insert into match_results (match_id, team_id, submitted_by, goals_scored, goals_against)
  values (%L, '0c000000-0000-0000-0000-0000000000a0', '0b000000-0000-0000-0000-000000000002', 5, 0)$$,
  (select id from t_ids where k = 'vivo')), '42501', null, 'G-5 un capitán no carga el resultado directo');
select throws_matching(format($$insert into match_proposals (match_id, from_team_id, proposed_by, scheduled_at, format, duration_minutes, location)
  values (%L, '0c000000-0000-0000-0000-0000000000a0', '0b000000-0000-0000-0000-000000000002', now() + interval '2 days', 'FUTBOL_5', 60, 'x')$$,
  (select id from t_ids where k = 'sinfecha')), '^TOURNAMENT_MATCH', 'G-6 un capitán no propone fecha');

select tests.clear_auth();
select throws_matching(format($$insert into wo_claims (match_id, claimed_by, claiming_team_id, photo_url, reason)
  values (%L, '0b000000-0000-0000-0000-000000000002', '0c000000-0000-0000-0000-0000000000a0', 'foto.jpg', 'x')$$,
  (select id from t_ids where k = 'hoy')), '^TOURNAMENT_MATCH', 'G-4b y la tabla de reclamos también lo frena');
create temp table t_code as select unique_code from matches where id = (select id from t_ids where k = 'hoy');
grant select on t_code to authenticated;
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000005');
select throws_matching(format($$select public.join_match_as_guest(%L, 'A')$$, (select unique_code from t_code)),
  '^TOURNAMENT_MATCH', 'G-7 nadie se suma como invitado con el código');

select tests.clear_auth();
select is((select count(*)::int from matches where tournament_id = (select id from t_ids where k = 't') and status = 'CANCELADO'), 0,
  'G-8 ningún partido quedó cancelado');
select is((select status::text from matches where id = (select id from t_ids where k = 'vivo')), 'EN_VIVO', 'G-9 el partido en vivo sigue en vivo');
select is((select count(*)::int from match_participants where match_id = (select id from t_ids where k = 'hoy')), 0, 'G-10 no quedaron participantes');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.request_match_cancellation(%L, '0c000000-0000-0000-0000-0000000000a0', 'CLIMA', null)$$,
  (select id from t_ids where k = 'comun')), 'G-11 un partido común se puede pedir cancelar');
select tests.clear_auth();
insert into t_ids select 'pedido', id from cancellation_requests where match_id = (select id from t_ids where k = 'comun');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select is(public.respond_to_cancellation_request((select id from t_ids where k = 'pedido'), true), 'ACEPTADA', 'G-12 y el rival lo acepta');

-- El organizador sigue cargando resultados, con goleadores que tienen cuenta.
select tests.clear_auth();
insert into t_ids select 'p4', id from tournament_players
 where entry_id = (select id from t_ids where k = 'ea') and profile_id = '0b000000-0000-0000-0000-000000000004';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select lives_ok(format($$select public.submit_tournament_result(%L, 2, 1, jsonb_build_array(jsonb_build_object('player_id', %L, 'kind', 'GOL', 'quantity', 2)))$$,
  (select id from t_ids where k = 'jugado'), (select id from t_ids where k = 'p4')), 'G-13 el organizador carga el resultado');

-- El resultado ya cargado tampoco se edita directo.
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
update match_results set goals_scored = 9 where match_id = (select id from t_ids where k = 'jugado');
select tests.clear_auth();
select is((select max(goals_scored)::int from match_results where match_id = (select id from t_ids where k = 'jugado')), 2,
  'G-14 un capitán no cambia un resultado cargado');

-- ── N. Un solo aviso al reprogramar ─────────────────────────────────────────
delete from notifications;
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament_match((select id from t_ids where k = 'futuro'), now() + interval '4 days', null, 'AMISTOSO');
select tests.clear_auth();
select is((select count(*)::int from notifications where profile_id = '0b000000-0000-0000-0000-000000000002'), 1,
  'N-1 cambiar el horario manda un solo aviso');
select ok((select bool_and(title like '%Cambió tu partido%' and body like '%Ahora es el%') from notifications
            where profile_id = '0b000000-0000-0000-0000-000000000002'), 'N-2 y es el que dice el día y la hora');
delete from notifications;
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament_match((select id from t_ids where k = 'sinfecha'), now() + interval '4 days', null, 'AMISTOSO');
select tests.clear_auth();
select is((select count(*)::int from notifications where profile_id = '0b000000-0000-0000-0000-000000000002'), 1,
  'N-3 ponerle fecha por primera vez también avisa una sola vez');

-- ── B. Baja de cuenta ───────────────────────────────────────────────────────
select is((select count(*)::int from tournament_players where id = (select id from t_ids where k = 'p4') and display_name <> 'Jugador eliminado'), 1,
  'B-1 antes de la baja el plantel tiene su nombre');
select public.anonymize_account('0a000000-0000-0000-0000-000000000004', '0b000000-0000-0000-0000-000000000004', 'test');
select is((select display_name from tournament_players where id = (select id from t_ids where k = 'p4')), 'Jugador eliminado',
  'B-2 la baja borra el nombre del plantel');
select is((select count(*)::int from tournament_players where id = (select id from t_ids where k = 'p4') and shirt_number is null), 1,
  'B-3 y el número de camiseta');
select is((select sum(quantity)::int from tournament_match_events where player_id = (select id from t_ids where k = 'p4')), 2,
  'B-4 los goles del partido siguen contando');

-- ── T. Terminar y reabrir; cancelar ─────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.set_tournament_status((select id from t_ids where k = 't'), 'EN_CURSO');
select public.set_tournament_status((select id from t_ids where k = 't'), 'FINALIZADO');
select lives_ok(format($$select public.set_tournament_status(%L, 'EN_CURSO')$$, (select id from t_ids where k = 't')),
  'T-1 un torneo terminado se puede reabrir');
select throws_ok(format($$select public.set_tournament_status(%L, 'INSCRIPCION')$$, (select id from t_ids where k = 't')),
  'INVALID_TRANSITION', 'T-2 pero no volver a inscripción');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.set_tournament_status(%L, 'CANCELADO')$$, (select id from t_ids where k = 't')),
  'NOT_STAFF', 'T-3 un capitán no cancela el torneo');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.set_tournament_status((select id from t_ids where k = 't'), 'CANCELADO');
select tests.clear_auth();
select is((select count(*)::int from matches where tournament_id = (select id from t_ids where k = 't')
            and status in ('PENDIENTE','CONFIRMADO','EN_VIVO')), 0, 'T-4 cancelar el torneo cancela sus partidos pendientes');
select is((select status::text from matches where id = (select id from t_ids where k = 'jugado')), 'FINALIZADO', 'T-5 los jugados quedan como están');
select is((select count(*)::int from tournament_result_log where payload->>'reason' = 'TORNEO_CANCELADO'
            and match_id in (select id from t_ids)), 4, 'T-6 queda registrado en cada partido');
delete from notifications;
update matches set scheduled_at = now() + interval '5 hours', reminder_24h_sent_at = null
 where id = (select id from t_ids where k = 'futuro');
select public.enqueue_match_reminders();
select is((select count(*)::int from notifications where data->>'match_id' = (select id::text from t_ids where k = 'futuro')), 0,
  'T-7 ya no sale el recordatorio');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_ok(format($$select public.update_tournament_match(%L, now() + interval '2 days', null, 'AMISTOSO')$$, (select id from t_ids where k = 'futuro')),
  'TOURNAMENT_CANCELLED', 'T-8 en un torneo cancelado no se reprograma un partido');
select throws_ok(format($$select public.create_tournament_match(%L, '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0')$$, (select id from t_ids where k = 'r')),
  'TOURNAMENT_CANCELLED', 'T-9 ni se suma uno nuevo');

select * from finish();
rollback;
