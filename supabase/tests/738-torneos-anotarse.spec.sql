-- ============================================================
-- 738-torneos-anotarse — buscar un torneo por código y ver invitaciones (pgTAP)
-- ============================================================
-- find_tournament_by_code: el capitán escribe el código y ve el torneo y sus
-- divisiones aunque esté en BORRADOR (el código ya es la invitación).
-- get_my_tournament_invites: las invitaciones pendientes de los equipos que
-- capitaneo, para aceptarlas o rechazarlas desde la app.
-- Organizador: free_agent (…10). Alfa (…a0, capitán …02; jugador …03).
-- ============================================================

begin;
select plan(8);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Código', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('entry', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));

select tests.clear_auth();
create temp table t_code on commit drop as select join_code from tournaments where id = (select id from t_ids where k = 't');
grant select on t_code to authenticated;

-- ── Sin la función habilitada no se encuentra nada ─────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok(
  $$select public.find_tournament_by_code((select join_code from t_code))$$,
  'P0001', 'NOT_ALLOWED', 'C-1 sin acceso a torneos, el código no abre nada');

select tests.clear_auth();
update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');

select is(
  public.find_tournament_by_code(lower((select join_code from t_code)) || ' ') ->> 'id',
  (select id from t_ids where k = 't')::text,
  'C-2 el código encuentra el torneo (sin importar mayúsculas ni espacios), aunque esté en borrador');

select is(
  jsonb_array_length(public.find_tournament_by_code((select join_code from t_code)) -> 'divisions'),
  1,
  'C-3 y trae sus divisiones');

select throws_ok(
  $$select public.find_tournament_by_code('ZZZZZZ')$$,
  'P0001', 'INVALID_CODE', 'C-4 un código que no existe avisa');

-- ── Invitaciones ───────────────────────────────────────────────────────────
select is(
  (select team_name from public.get_my_tournament_invites((select id from t_ids where k = 't'))),
  (select name from teams where id = '0c000000-0000-0000-0000-0000000000a0'),
  'I-1 el capitán ve la invitación de su equipo');

select is(
  (select count(*)::int from public.get_my_tournament_invites(null)),
  1,
  'I-2 sin torneo, ve todas sus invitaciones');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select is(
  (select count(*)::int from public.get_my_tournament_invites(null)),
  0,
  'I-3 un jugador que no es capitán no ve invitaciones');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry((select id from t_ids where k = 'entry'), true);
select is(
  (select count(*)::int from public.get_my_tournament_invites(null)),
  0,
  'I-4 al aceptar, la invitación deja de estar pendiente');

select * from finish();
rollback;
