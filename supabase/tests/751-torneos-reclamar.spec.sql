-- ============================================================
-- 751-torneos-reclamar — logos, código para reclamar un equipo y «Soy yo» (pgTAP)
-- ============================================================
-- Organizador: free_agent (…10). Equipo sin cuenta «Los Pibes» con Juan, Pedro
-- y Lucas. Lo reclama trotamundos (…11) diciendo que es Juan; beta_jug1 (…07)
-- pide ser Pedro y lo aprueba el nuevo capitán.
-- ============================================================

begin;
select plan(25);

update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
create temp table t_txt (k text primary key, v text) on commit drop;
grant all on t_ids, t_txt to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Reclamo', 'Palermo'));
select public.set_tournament_status((select id from t_ids where k = 't'), 'INSCRIPCION');
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('team', public.create_tournament_team((select id from t_ids where k = 'd'), 'Los Pibes'));
select tests.clear_auth();
insert into t_ids select 'e', id from tournament_entries where team_id = (select id from t_ids where k = 'team');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('juan', public.add_tournament_player((select id from t_ids where k = 'e'), 'Juan', 9::smallint));
insert into t_ids values ('pedro', public.add_tournament_player((select id from t_ids where k = 'e'), 'Pedro', 10::smallint));
insert into t_ids values ('lucas', public.add_tournament_player((select id from t_ids where k = 'e'), 'Lucas', 11::smallint));

-- Logos
select lives_ok(format('select public.update_tournament_team(%L, %L, %L)', (select id from t_ids where k = 'e'), 'Los Pibes FC', 'tournaments/abc.jpg'),
  'R-1 el organizador cambia nombre y escudo de un equipo sin cuenta');
select throws_ok(format('select public.update_tournament_team(%L, %L, %L)', (select id from t_ids where k = 'e'), 'Los Pibes FC', 'https://otro.sitio/x.png'),
  'INVALID_SHIELD', 'R-2 el escudo tiene que ser de TorneAR');

-- Código
insert into t_txt values ('code', public.get_tournament_entry((select id from t_ids where k = 'e'))->>'claim_code');
select ok(char_length((select v from t_txt where k = 'code')) = 8, 'R-3 el staff ve un código de 8 caracteres');
select is(public.get_tournament_entry((select id from t_ids where k = 'e'))->>'claim_code', (select v from t_txt where k = 'code'),
  'R-4 el código no cambia al volver a mirarlo');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select is(public.get_tournament_entry((select id from t_ids where k = 'e'))->>'claim_code', null, 'R-5 el público no ve el código');
select throws_ok('select public.find_team_by_claim_code(''ZZZZZZZZ'')', 'INVALID_CLAIM_CODE', 'R-6 un código inválido no encuentra nada');
select is(jsonb_array_length(public.find_team_by_claim_code(lower((select v from t_txt where k = 'code')))->'players'), 3,
  'R-7 con el código ve el plantel para elegir quién es (sin importar mayúsculas)');
select is(public.get_used_claim_code((select v from t_txt where k = 'code')), null, 'R-19 un código sin usar no figura como usado');
-- Antes de reclamar, quien reclama y otra persona pidieron «Soy yo» por Juan.
insert into t_ids values ('c_mio', public.request_tournament_player_claim((select id from t_ids where k = 'juan')));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
insert into t_ids values ('c_otro', public.request_tournament_player_claim((select id from t_ids where k = 'juan')));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select public.claim_tournament_team((select v from t_txt where k = 'code'), (select id from t_ids where k = 'juan'));

select tests.clear_auth();
select is((select tournament_only::text || ':' || coalesce(claim_code, '-') from teams where id = (select id from t_ids where k = 'team')),
  'false:-', 'R-8 el equipo deja de ser solo torneo y pierde el código');
select is((select role::text from team_members where team_id = (select id from t_ids where k = 'team') and profile_id = '0b000000-0000-0000-0000-000000000011'),
  'CAPITAN', 'R-9 quien reclama queda de capitán');
select is((select count(*)::int || ':' || count(profile_id)::int from tournament_players where entry_id = (select id from t_ids where k = 'e')),
  '3:1', 'R-10 Juan queda unido y no se duplica en el plantel');
select is((select count(*)::int from notifications where profile_id = '0b000000-0000-0000-0000-000000000010'
            and data->>'kind' = 'tournament' and title like '%Reclamaron%'), 1, 'R-11 se avisa al organizador');

select is((select status from tournament_player_claims where id = (select id from t_ids where k = 'c_mio')), 'APROBADA',
  'R-17 reclamar eligiéndose cierra su propio «Soy yo» como aprobado');
select is((select status from tournament_player_claims where id = (select id from t_ids where k = 'c_otro')), 'RECHAZADA',
  'R-18 el «Soy yo» de otra persona por el mismo jugador se cierra como rechazado');

-- Código ya usado
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select throws_ok(format('select public.find_team_by_claim_code(%L)', (select v from t_txt where k = 'code')), 'INVALID_CLAIM_CODE',
  'R-20 el código usado no vuelve a servir');
select is(public.get_used_claim_code(' ' || lower((select v from t_txt where k = 'code')) || ' '),
  jsonb_build_object('team_id', (select id from t_ids where k = 'team'), 'team_name', 'Los Pibes FC', 'is_member', true),
  'R-21 al capitán le dice que ese equipo ya es suyo');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select is(public.get_used_claim_code((select v from t_txt where k = 'code'))->>'is_member', 'false', 'R-22 a otra persona, que ya se usó');
select is(public.get_used_claim_code('ZZZZZZZZ'), null, 'R-23 un código inventado no devuelve nada');
select throws_ok('select * from public.used_team_claim_codes', '42501', null, 'R-24 la tabla de códigos usados no se lee directo');
select ok(not has_function_privilege('anon', 'public.get_used_claim_code(text)', 'execute'), 'R-25 sin sesión no se consulta');

-- «Soy yo»
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000007');
insert into t_ids values ('claim', public.request_tournament_player_claim((select id from t_ids where k = 'pedro')));
select throws_ok(format('select public.request_tournament_player_claim(%L)', (select id from t_ids where k = 'juan')),
  'ALREADY_LINKED', 'R-12 no se puede pedir un nombre que ya tiene dueño');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select throws_ok(format('select public.resolve_tournament_player_claim(%L, true)', (select id from t_ids where k = 'claim')),
  'NOT_ALLOWED', 'R-13 un jugador cualquiera no aprueba');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select is(jsonb_array_length(public.get_tournament_entry((select id from t_ids where k = 'e'))->'claims'), 1,
  'R-14 el capitán ve el pedido');
select public.resolve_tournament_player_claim((select id from t_ids where k = 'claim'), true);
select tests.clear_auth();
select is((select profile_id from tournament_players where id = (select id from t_ids where k = 'pedro')),
  '0b000000-0000-0000-0000-000000000007'::uuid, 'R-15 al aprobarse, Pedro queda unido a su perfil');
select is((select count(*)::int from notifications where profile_id = '0b000000-0000-0000-0000-000000000007'
            and data->>'kind' = 'tournament' and title like '%Ya sos%'), 1, 'R-16 se le avisa al jugador');

select * from finish();
rollback;
