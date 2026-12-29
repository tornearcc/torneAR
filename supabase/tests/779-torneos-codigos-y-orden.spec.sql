-- ============================================================
-- 779-torneos-codigos-y-orden — códigos de equipo en su tabla y orden estable (pgTAP)
-- ============================================================
begin;
select plan(11);

update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
create temp table t_txt (k text primary key, v text) on commit drop;
grant all on t_ids, t_txt to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Orden', 'Palermo'));
select public.set_tournament_status((select id from t_ids where k = 't'), 'INSCRIPCION');
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false,"tiebreakers":["DG","ENTRE_ELLOS"]}'::jsonb, 'LIGA'));
-- Creados al revés del abecedario: el orden no puede salir de la carga.
insert into t_ids values ('C', public.create_tournament_team((select id from t_ids where k = 'd'), 'Cometas'));
insert into t_ids values ('B', public.create_tournament_team((select id from t_ids where k = 'd'), 'Barrio'));
insert into t_ids values ('A', public.create_tournament_team((select id from t_ids where k = 'd'), 'Andes'));
select tests.clear_auth();
insert into t_ids select 'e', id from tournament_entries where team_id = (select id from t_ids where k = 'A');

-- Orden estable
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is((select string_agg(team_name, ',' order by "position") from public.get_division_standings((select id from t_ids where k = 'd'))),
  'Andes,Barrio,Cometas', 'O-1 iguales en todos los criterios: por nombre');

-- Códigos
insert into t_txt values ('code', public.get_tournament_entry((select id from t_ids where k = 'e'))->>'claim_code');
select ok(char_length((select v from t_txt where k = 'code')) = 8, 'O-2 el organizador ve el código');
select throws_ok('select * from public.team_claim_codes', '42501', null, 'O-3 la tabla de códigos no se lee directo');
select ok(not has_table_privilege('anon', 'public.team_claim_codes', 'select'), 'O-4 tampoco sin sesión');

-- Capitanía de un equipo de torneo
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select throws_ok(format('insert into public.team_members (team_id, profile_id, role) values (%L, %L, ''CAPITAN'')',
  (select id from t_ids where k = 'A'), '0b000000-0000-0000-0000-000000000011'), '42501', null,
  'O-5 un equipo de torneo no se toma sin el código');
select is((select count(*)::int from teams where claim_code is not null), 0, 'O-6 la columna vieja queda vacía');
select lives_ok(format('select public.claim_tournament_team(%L)', (select v from t_txt where k = 'code')), 'O-7 con el código, sí');
select is(public.get_used_claim_code((select v from t_txt where k = 'code'))->>'is_member', 'true', 'O-8 el código queda como usado');

-- Un equipo común se sigue creando igual que en la app
insert into public.teams (id, name, category, zone, preferred_format)
values ('0c000000-0000-0000-0000-0000000007a9', 'Equipo Común', 'HOMBRES', 'Palermo', 'FUTBOL_5');
select lives_ok($$insert into public.team_members (team_id, profile_id, role)
  values ('0c000000-0000-0000-0000-0000000007a9', '0b000000-0000-0000-0000-000000000011', 'CAPITAN')$$,
  'O-9 quien crea un equipo común queda de capitán');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select throws_ok($$insert into public.team_members (team_id, profile_id, role)
  values ('0c000000-0000-0000-0000-0000000007a9', '0b000000-0000-0000-0000-000000000004', 'CAPITAN')$$,
  '42501', null, 'O-10 y nadie más entra como capitán');
select tests.clear_auth();
select is((select count(*)::int from team_claim_codes where team_id = (select id from t_ids where k = 'A')), 0,
  'O-11 el código usado deja de servir');

select * from finish();
rollback;
