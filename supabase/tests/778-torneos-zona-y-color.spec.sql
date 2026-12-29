-- ============================================================
-- 778-torneos-zona-y-color — equipos sin zona en el fixture y color del torneo (pgTAP)
-- ============================================================
-- Cubre 20261228210000 y 20261228211000. Organizador: free_agent (…10).
-- ============================================================

begin;
select plan(10);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Zonas', 'Palermo'));
insert into t_ids values ('z', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Zonas","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ZONAS_LLAVE'));
insert into t_ids values ('l', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Liga","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
select public.create_tournament_team((select id from t_ids where k = 'z'), 'Zona ' || i) from generate_series(1, 6) i;
select public.create_tournament_team((select id from t_ids where k = 'l'), 'Liga ' || i) from generate_series(1, 4) i;

-- Uno en la A a mano, tres en la B y dos sin tocar (se ven en la A).
select tests.clear_auth();
update tournament_entries e set group_label = case when t.name = 'Zona 1' then 'A' else 'B' end
  from teams t where t.id = e.team_id and e.division_id = (select id from t_ids where k = 'z')
   and t.name in ('Zona 1', 'Zona 4', 'Zona 5', 'Zona 6');
insert into t_ids select 'sz', id from tournament_stages where division_id = (select id from t_ids where k = 'z') and kind = 'LIGA';
insert into t_ids select 'sl', id from tournament_stages where division_id = (select id from t_ids where k = 'l');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is(public.generate_league_fixture((select id from t_ids where k = 'sz'), '{"legs":1}'::jsonb), 6,
  'Z-1 dos zonas de 3: 6 partidos, sin una tercera zona');
select is(public.generate_league_fixture((select id from t_ids where k = 'sl'), '{"legs":1}'::jsonb), 6,
  'Z-2 una liga de 4 sigue igual: 6 partidos');

select tests.clear_auth();
select is((select array_agg(distinct coalesce(group_label, '-') order by coalesce(group_label, '-')) from tournament_rounds where stage_id = (select id from t_ids where k = 'sz')),
  array['A', 'B'], 'Z-1 las fechas son solo de la A y la B');
select is((select count(*)::int from tournament_entries where division_id = (select id from t_ids where k = 'z') and group_label = 'A'), 3,
  'Z-1 los que no tenían zona quedan en la A');
select is((select count(*)::int from tournament_entries where division_id = (select id from t_ids where k = 'l') and group_label is not null), 0,
  'Z-2 en una liga sin zonas nadie recibe zona');

-- ── Color ───────────────────────────────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament((select id from t_ids where k = 't'), '{"accent_color":"#1d4ed8"}'::jsonb);
select is(public.get_tournament((select id from t_ids where k = 't'))->'tournament'->>'accent_color', '#1d4ed8', 'C-1 el organizador elige el color');
select throws_ok($$select public.update_tournament((select id from t_ids where k = 't'), '{"accent_color":"red;}"}'::jsonb)$$, 'P0001', 'INVALID_COLOR', 'C-2 solo #rrggbb');
select public.update_tournament((select id from t_ids where k = 't'), '{"name":"Copa Zonas 2"}'::jsonb);
select is(public.get_tournament((select id from t_ids where k = 't'))->'tournament'->>'accent_color', '#1d4ed8', 'C-3 guardar otro dato no lo borra');
select public.update_tournament((select id from t_ids where k = 't'), '{"accent_color":null}'::jsonb);
select is(public.get_tournament((select id from t_ids where k = 't'))->'tournament'->>'accent_color', null, 'C-4 se puede volver al verde');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000002');
select throws_ok($$select public.update_tournament((select id from t_ids where k = 't'), '{"accent_color":"#1d4ed8"}'::jsonb)$$, 'P0001', 'NOT_STAFF', 'C-5 otro no lo cambia');

select * from finish();
rollback;
