-- ============================================================
-- 744-torneos-control-staff — reglas de control y equipo de trabajo (pgTAP)
-- ============================================================
-- Organizador: free_agent (…10). Se suman cap_gamma (…08) como administrador
-- y trotamundos (…11) como árbitro.
-- ============================================================

begin;
select plan(13);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Control', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));

-- ── Reglas ─────────────────────────────────────────────────────────────────
select is(
  (select d->>'result_mode' || '/' || (d->>'checkin_required') || '/' || (d->>'yellow_limit') || '/' || (d->>'red_suspension')
     from jsonb_array_elements(public.get_tournament((select id from t_ids where k = 't'))->'divisions') d),
  'STAFF/false/5/1', 'R-1 por defecto carga el staff, sin check-in, 5 amarillas y 1 fecha por roja');

select public.upsert_tournament_division((select id from t_ids where k = 't'),
  jsonb_build_object('id', (select id from t_ids where k = 'd'), 'result_mode', 'CAPITANES',
                     'checkin_required', true, 'yellow_limit', null, 'red_suspension', 2));
select is(
  (select d->>'result_mode' || '/' || (d->>'checkin_required') || '/' || coalesce(d->>'yellow_limit', '-') || '/' || (d->>'red_suspension')
     from jsonb_array_elements(public.get_tournament((select id from t_ids where k = 't'))->'divisions') d),
  'CAPITANES/true/-/2', 'R-2 se cambian las cuatro reglas (amarillas apagadas)');

select throws_ok(format($$select public.upsert_tournament_division(%L, %L::jsonb)$$,
  (select id from t_ids where k = 't'), jsonb_build_object('id', (select id from t_ids where k = 'd'), 'result_mode', 'OTRO')),
  '23514', null, 'R-3 un modo de carga que no existe se rechaza');

-- ── Equipo de trabajo ──────────────────────────────────────────────────────
select ok(public.add_tournament_staff((select id from t_ids where k = 't'), '@Cap_Gamma ', 'ADMINISTRADOR') is not null,
  'S-1 el organizador suma un administrador por su usuario');
select public.add_tournament_staff((select id from t_ids where k = 't'), 'trotamundos', 'ARBITRO');
select throws_ok(format($$select public.add_tournament_staff(%L, 'nadie_existe', 'ARBITRO')$$, (select id from t_ids where k = 't')),
  'P0001', 'USER_NOT_FOUND', 'S-2 usuario inexistente');
select throws_ok(format($$select public.add_tournament_staff(%L, 'cap_gamma', 'ARBITRO')$$, (select id from t_ids where k = 't')),
  'P0001', 'ALREADY_STAFF', 'S-3 ya está en el equipo de trabajo');
select throws_ok(format($$select public.add_tournament_staff(%L, 'cap_alfa', 'ORGANIZADOR')$$, (select id from t_ids where k = 't')),
  'P0001', 'INVALID_ROLE', 'S-4 no se suma otro organizador');
select is((select string_agg(username || ':' || role, ',' order by username) from public.get_tournament_staff((select id from t_ids where k = 't'))),
  'cap_gamma:ADMINISTRADOR,free_agent:ORGANIZADOR,trotamundos:ARBITRO', 'S-5 la lista del equipo de trabajo');
select throws_ok(format($$select public.remove_tournament_staff(%L, '0b000000-0000-0000-0000-000000000010')$$, (select id from t_ids where k = 't')),
  'P0001', 'CANNOT_REMOVE_OWNER', 'S-6 no se puede sacar al dueño');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000008');
select is(public.tournament_role((select id from t_ids where k = 't'))::text, 'ADMINISTRADOR', 'S-7 el administrador entra al panel');
select throws_ok(format($$select public.add_tournament_staff(%L, 'cap_beta', 'ARBITRO')$$, (select id from t_ids where k = 't')),
  'P0001', 'NOT_STAFF', 'S-8 el administrador no suma gente');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select ok(public.is_tournament_staff_anywhere(), 'S-9 el árbitro figura como staff (ve «Mis torneos»)');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.remove_tournament_staff((select id from t_ids where k = 't'), '0b000000-0000-0000-0000-000000000011');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select ok(not public.is_tournament_staff_anywhere(), 'S-10 al sacarlo deja de ser staff');

select * from finish();
rollback;
