-- ============================================================
-- 759-torneos-filtro-palabras — campos de torneos con filtro (pgTAP)
-- ============================================================
begin;
select plan(9);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Limpia', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));
select tests.clear_auth();
insert into t_ids select 's', id from tournament_stages where division_id = (select id from t_ids where k = 'd');

select throws_like($$update tournaments set contact = 'pelotudo el que no venga' where name = 'Copa Limpia'$$, 'CONTENT_BLOCKED%', 'contacto');
select throws_like($$update tournaments set instagram = '@hijodeputa' where name = 'Copa Limpia'$$, 'CONTENT_BLOCKED%', 'instagram');
select throws_like($$update tournaments set sponsors = '[{"name":"Pelotudo SRL"}]' where name = 'Copa Limpia'$$, 'CONTENT_BLOCKED%', 'sponsors');
select lives_ok($$update tournaments set contact = 'Escribinos por Instagram', instagram = '@copa', sponsors = '[{"name":"Kiosco Pepe","url":"https://x.com/a"}]' where name = 'Copa Limpia'$$, 'texto normal pasa');
select throws_like(format($$update tournament_divisions set name = 'Los pelotudos' where id = %L$$, (select id from t_ids where k = 'd')), 'CONTENT_BLOCKED%', 'división');
select throws_like(format($$update tournament_stages set name = 'Fase pelotuda' where id = %L$$, (select id from t_ids where k = 's')), 'CONTENT_BLOCKED%', 'fase');
select throws_like(format($$insert into tournament_rounds (stage_id, number, name) values (%L, 1, 'Fecha pelotuda')$$, (select id from t_ids where k = 's')), 'CONTENT_BLOCKED%', 'fecha');
select throws_like(format($$insert into tournament_sanctions (division_id, team_id, kind, reason) values (%L, '0c000000-0000-0000-0000-0000000000a0', 'PUNTOS', 'por pelotudo')$$, (select id from t_ids where k = 'd')), 'CONTENT_BLOCKED%', 'motivo de sanción');
select lives_ok(format($$update tournament_divisions set name = 'Libre +30' where id = %L$$, (select id from t_ids where k = 'd')), 'nombre normal pasa');

select * from finish();
rollback;
