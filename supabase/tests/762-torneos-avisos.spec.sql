-- ============================================================
-- 762-torneos-avisos — avisos de torneo de la tanda 4 (pgTAP)
-- ============================================================
-- Organizador …10. Alfa FC (…a0): capitán …02, jugador …04 (en el plantel).
-- Beta United (…b0): capitán …03. Zonas + llave de 2 (final).
-- ============================================================
begin;
select plan(34);

update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
select tests.clear_auth();
delete from notifications; -- los que ya hubiera en la base local (rollback)
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create or replace function pg_temp.i(p text) returns uuid language sql as $$ select id from pg_temp.t_ids where k = p $$;
create or replace function pg_temp.org() returns void language sql as $$ select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010') $$;
-- Cuántos avisos con ese título le llegaron (perfil …NN); sin perfil, a todos.
create or replace function pg_temp.n(p_title text, p_who text default null) returns int language sql security definer as $$
  select count(*)::int from public.notifications
   where title like p_title and (p_who is null or profile_id = ('0b000000-0000-0000-0000-0000000000' || p_who)::uuid) $$;
create or replace function pg_temp.campo(p_title text, p_who text, p_campo text) returns text language sql security definer as $$
  select case p_campo when 'url' then data->>'url' when 'body' then body else title end from public.notifications
   where title like p_title and profile_id = ('0b000000-0000-0000-0000-0000000000' || p_who)::uuid limit 1 $$;

select pg_temp.org();
insert into t_ids values ('t', public.create_tournament('Copa Avisos', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA_PLAYOFFS'));
select public.set_tournament_status(pg_temp.i('t'), 'INSCRIPCION');
insert into t_ids values ('eA', public.invite_team_to_tournament(pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eB', public.invite_team_to_tournament(pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000b0'));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry(pg_temp.i('eA'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry(pg_temp.i('eB'), true);
select tests.clear_auth();
-- En Alfa quedan solo …04 (con cuenta) y Nico (sin cuenta).
delete from tournament_players where entry_id = pg_temp.i('eA') and profile_id is distinct from '0b000000-0000-0000-0000-000000000004';
insert into t_ids select 'p04', id from tournament_players where entry_id = pg_temp.i('eA');
insert into t_ids select 'liga', id from tournament_stages where division_id = pg_temp.i('d') and kind = 'LIGA';
insert into t_ids select 'llave', id from tournament_stages where division_id = pg_temp.i('d') and kind = 'LLAVE';
select pg_temp.org();
insert into t_ids values ('nico', public.add_tournament_player(pg_temp.i('eA'), 'Nico Gómez', 9::smallint));
insert into t_ids values ('r', public.create_tournament_round(pg_temp.i('liga')));
insert into t_ids values ('m1', public.create_tournament_match(pg_temp.i('r'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '2 days'));
insert into t_ids values ('m2', public.create_tournament_match(pg_temp.i('r'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '2 hours'));
insert into t_ids values ('m3', public.create_tournament_match(pg_temp.i('r'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '20 days'));

-- ── Arranca ─────────────────────────────────────────────────────────────────
select public.set_tournament_status(pg_temp.i('t'), 'EN_CURSO');
select is(pg_temp.n('%Arrancó Copa Avisos', '04'), 1, 'A-1 al del plantel le llega que arrancó');
select is(pg_temp.n('%Arrancó Copa Avisos', '02'), 1, 'A-2 al capitán también, aunque no esté en el plantel');
select tests.clear_auth();
select is(pg_temp.n('%Arrancó%'), cardinality(public.tournament_audience(pg_temp.i('t'))), 'A-3 y a nadie más');
select is(pg_temp.campo('%Arrancó%', '04', 'body'), 'Ya podés ver el fixture y tus partidos.', 'A-4 con partidos cargados invita a ver el fixture');
select is(pg_temp.campo('%Arrancó%', '04', 'url'), 'tornear://tournament/' || pg_temp.i('t'), 'A-5 abre el torneo');
select ok(not exists (select 1 from team_members m where m.team_id = '0c000000-0000-0000-0000-0000000000a0' and m.role not in ('CAPITAN','SUBCAPITAN')
   and m.profile_id <> '0b000000-0000-0000-0000-000000000004' and m.profile_id = any (public.tournament_audience(pg_temp.i('t')))),
  'A-6 los del equipo que no juegan el torneo quedan afuera');

-- ── Plantel ─────────────────────────────────────────────────────────────────
select pg_temp.org();
select public.upsert_tournament_division(pg_temp.i('t'), jsonb_build_object('id', pg_temp.i('d'), 'max_roster', 12));
select is(pg_temp.n('%plantel de%'), 0, 'P-1 cambiar el máximo no avisa');
select public.upsert_tournament_division(pg_temp.i('t'), jsonb_build_object('id', pg_temp.i('d'), 'roster_open', false));
select is(pg_temp.n('%Se cerró el plantel de Alfa%', '02'), 1, 'P-2 al cerrar le llega al capitán');
select is(pg_temp.n('%Se cerró el plantel%', '04'), 0, 'P-3 y no al jugador');
select public.upsert_tournament_division(pg_temp.i('t'), jsonb_build_object('id', pg_temp.i('d'), 'roster_open', true));
select is(pg_temp.n('%Se abrió el plantel de Alfa%', '02'), 1, 'P-4 al abrir también');

-- ── Sanciones ───────────────────────────────────────────────────────────────
-- Partido de hace 2 días: el resultado no avisa (fecha vieja), la sanción sí.
select public.submit_tournament_result(pg_temp.i('m1'), 1, 0, jsonb_build_array(
  jsonb_build_object('player_id', pg_temp.i('p04'), 'kind', 'ROJA', 'quantity', 1),
  jsonb_build_object('player_id', pg_temp.i('nico'), 'kind', 'ROJA', 'quantity', 1)));
select is(pg_temp.n('%Te suspendieron 1 fecha', '04'), 1, 'S-1 al suspendido le llega');
select is(pg_temp.n('%Suspendieron a%', '02'), 2, 'S-2 al capitán le llegan los dos');
select is(pg_temp.n('%Suspendieron a Nico G.', '02'), 1, 'S-3 con el nombre y la inicial');
select is(pg_temp.n('Partido finalizado'), 0, 'S-4 el resultado viejo sigue sin avisar');
select is(pg_temp.campo('%Te suspendieron%', '04', 'url'), 'tornear://tournament/team/' || pg_temp.i('eA'), 'S-5 abre la ficha del equipo');
select ok(pg_temp.campo('%Te suspendieron%', '04', 'body') not like '%Roja%', 'S-6 el motivo no va en el aviso');
select public.correct_tournament_result(pg_temp.i('m1'), 2, 0, jsonb_build_array(
  jsonb_build_object('player_id', pg_temp.i('p04'), 'kind', 'ROJA', 'quantity', 1)));
select is(pg_temp.n('%Te suspendieron%', '04'), 1, 'S-7 corregir el resultado no repite');
select public.submit_tournament_result(pg_temp.i('m3'), 1, 0, jsonb_build_array(
  jsonb_build_object('player_id', pg_temp.i('p04'), 'kind', 'ROJA', 'quantity', 1)));
select is(pg_temp.n('%Te suspendieron%', '04'), 1, 'S-8 una roja de hace 20 días no avisa');
select public.add_tournament_sanction(pg_temp.i('d'), 'PUNTOS', '0c000000-0000-0000-0000-0000000000a0', null, null, 3, 'Incidentes');
select is(pg_temp.n('%Le sacaron 3 puntos a Alfa%', '02') || ':' || pg_temp.n('%Le sacaron%', '04'), '1:0', 'S-9 la quita de puntos va a los capitanes');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select is((select string_agg(distinct reason, ',' order by reason) from public.get_entry_sanctions(pg_temp.i('eA'))), 'Incidentes,Roja', 'S-10 el jugador ve las sanciones de su equipo con el motivo');
select is((select count(*)::int from public.get_entry_sanctions(pg_temp.i('eB'))), 0, 'S-11 y no las de otro');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.get_entry_sanctions(pg_temp.i('eA'))), 0, 'S-12 el rival no las ve');
select is((select count(reason)::int from public.get_division_sanctions(pg_temp.i('d'))), 0, 'S-13 ni el motivo por la lista de la división');

-- ── WO ──────────────────────────────────────────────────────────────────────
select pg_temp.org();
select public.submit_tournament_result(pg_temp.i('m2'), 3, 0, '[]'::jsonb, 'A');
select is(pg_temp.n('Partido resuelto por WO', '04') || ':' || pg_temp.n('Partido resuelto por WO', '03'), '1:1', 'W-1 el WO les llega a los dos equipos');
select ok(pg_temp.campo('Partido resuelto por WO', '03', 'body') like 'Alfa% le ganó por WO a Beta%', 'W-2 y dice quién ganó');

-- ── Llave ───────────────────────────────────────────────────────────────────
select public.create_bracket(pg_temp.i('llave'), array['0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0']::uuid[]);
select is(pg_temp.n('%Alfa% está en la final!', '04') || ':' || pg_temp.n('%Beta% está en la final!', '03'), '1:1', 'L-1 cada equipo se entera de que pasó');
select is(pg_temp.n('%Beta% está en%', '04'), 0, 'L-2 solo por su equipo');
select public.create_bracket(pg_temp.i('llave'), array['0c000000-0000-0000-0000-0000000000b0', '0c000000-0000-0000-0000-0000000000a0']::uuid[]);
select is(pg_temp.n('%está en la final!', '04'), 1, 'L-3 rehacer la llave no repite');

-- ── Termina y se cancela ────────────────────────────────────────────────────
select tests.clear_auth();
insert into t_ids select 'fin', match_id from tournament_bracket_slots where stage_id = pg_temp.i('llave');
select pg_temp.org();
select public.submit_tournament_result(pg_temp.i('fin'), 0, 1);
select public.set_tournament_status(pg_temp.i('t'), 'FINALIZADO');
select is(pg_temp.n('🏆 Alfa% salió campeón', '04') || ':' || pg_temp.n('🏆 Alfa% salió campeón', '03'), '1:1', 'F-1 el campeón les llega a todos');
select public.set_tournament_status(pg_temp.i('t'), 'EN_CURSO');
select is(pg_temp.n('%Arrancó%', '04'), 1, 'F-2 reabrir no avisa que arrancó');
select public.set_tournament_status(pg_temp.i('t'), 'FINALIZADO');
select is(pg_temp.n('%salió campeón', '04'), 1, 'F-3 ni repite el campeón');
select public.set_tournament_status(pg_temp.i('t'), 'CANCELADO');
select is(pg_temp.n('Se canceló Copa Avisos', '04'), 1, 'F-4 la cancelación avisa');

-- ── Permisos ────────────────────────────────────────────────────────────────
select throws_ok(format('select public.claim_tournament_notice(%L, %L)', pg_temp.i('t'), 'X'), '42501', null, 'X-1 las ayudas no se exponen');
select throws_ok('select * from public.tournament_notices', '42501', null, 'X-2 ni la tabla');

select * from finish();
rollback;
