-- ============================================================
-- 757-torneos-nombre-inicial — nombre con inicial (pgTAP)
-- ============================================================
-- Organizador: free_agent (…10). Alfa (…a0, capitán …02) y Beta (…b0,
-- capitán …03). Los dos planteles tienen un jugador sin cuenta.
-- ============================================================

begin;
select plan(16);

select is(public.short_player_name('Juan Pérez'), 'Juan P.', 'S1: nombre e inicial');
select is(public.short_player_name('  Juan   Carlos  de Ávila '), 'Juan Á.', 'S2: varios nombres y espacios de más');
select is(public.short_player_name('Pelusa'), 'Pelusa', 'S3: una sola palabra queda igual');
select is(public.short_player_name('Jugador eliminado'), 'Jugador eliminado', 'S4: la baja de cuenta no se recorta');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Inicial', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
insert into t_ids values ('ea', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eb', public.invite_team_to_tournament((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000b0'));
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select public.respond_tournament_entry((select id from t_ids where k = 'ea'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000003');
select public.respond_tournament_entry((select id from t_ids where k = 'eb'), true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('pa', public.add_tournament_player((select id from t_ids where k = 'ea'), 'Ramiro Quintana', 77::smallint));
insert into t_ids values ('pb', public.add_tournament_player((select id from t_ids where k = 'eb'), 'Sergio Zabala', 78::smallint));
select tests.clear_auth();
insert into t_ids select 'liga', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('r', public.create_tournament_round((select id from t_ids where k = 'liga'), 'Fecha 1'));
insert into t_ids values ('m', public.create_tournament_match((select id from t_ids where k = 'r'),
  '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() + interval '1 hour', null));
select tests.clear_auth();
insert into tournament_match_events (match_id, player_id, team_id, kind, quantity)
values ((select id from t_ids where k = 'm'), (select id from t_ids where k = 'pa'), '0c000000-0000-0000-0000-0000000000a0', 'GOL', 2);
insert into tournament_sanctions (division_id, team_id, player_id, kind, source, matches, reason)
values ((select id from t_ids where k = 'd'), '0c000000-0000-0000-0000-0000000000a0', (select id from t_ids where k = 'pa'), 'SUSPENSION', 'MANUAL', 1, 'Prueba');
update tournaments set status = 'EN_CURSO' where id = (select id from t_ids where k = 't');
insert into app_settings (key, value) values ('tournaments_public', '1') on conflict (key) do update set value = excluded.value;

-- Todo lo que cada uno recibe, en un solo texto.
create or replace function pg_temp.todo() returns text language sql as $$
  select concat_ws(' ',
    (select string_agg(display_name, ' ') from public.get_entry_players((select id from t_ids where k = 'ea'))),
    (select string_agg(display_name, ' ') from public.get_entry_players((select id from t_ids where k = 'eb'))),
    public.get_tournament_entry((select id from t_ids where k = 'ea'))::text,
    public.get_tournament_entry((select id from t_ids where k = 'eb'))::text,
    public.get_tournament_match((select id from t_ids where k = 'm'))::text,
    (select string_agg(display_name, ' ') from public.get_division_scorers((select id from t_ids where k = 'd'))),
    (select string_agg(player_name, ' ') from public.get_division_sanctions((select id from t_ids where k = 'd'))));
$$;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select ok(pg_temp.todo() like '%Ramiro Quintana%', 'O1: el organizador ve el nombre completo de Alfa');
select ok(pg_temp.todo() like '%Sergio Zabala%', 'O2: y el de Beta');
select ok(pg_temp.todo() not like '%Ramiro Q.%', 'O3: en ninguna lectura lo ve recortado');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select ok(pg_temp.todo() not like '%Ramiro Q.%', 'C1: el capitán ve completo a los suyos en todas las lecturas');
select ok(pg_temp.todo() not like '%Zabala%', 'C2: el capitán no ve el apellido del rival');
select ok(pg_temp.todo() like '%Sergio Z.%', 'C3: al rival lo ve con la inicial');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select ok(pg_temp.todo() not like '%Quintana%', 'J1: un jugador no ve el apellido de un compañero sin cuenta');
select is((select display_name from public.get_division_scorers((select id from t_ids where k = 'd'))), 'Ramiro Q.', 'J2: goleadores con inicial');
select is((select player_name from public.get_division_sanctions((select id from t_ids where k = 'd'))), 'Ramiro Q.', 'J3: sanciones con inicial');
select is((select display_name from public.get_entry_players((select id from t_ids where k = 'ea')) where shirt_number = 77), 'Ramiro Q.', 'J4: plantel con inicial');
select tests.clear_auth();
select is((select count(*)::int from tournament_players where display_name in ('Ramiro Quintana', 'Sergio Zabala')), 2, 'J5: en la base el nombre queda entero');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000004');
select ok(not exists (
  select 1 from public.get_entry_players((select id from t_ids where k = 'ea')) p
   where p.profile_id is not null and p.display_name ~ ' \S\.$'), 'J6: los que tienen cuenta no se recortan');

select * from finish();
rollback;
