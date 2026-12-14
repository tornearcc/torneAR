-- ============================================================
-- 743-torneos-llaves-borrar — un partido de la llave no se borra suelto (pgTAP)
-- ============================================================
begin;
select plan(2);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Borrar', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ELIMINACION'));
do $$ begin
  for n in 1..4 loop
    insert into t_ids values ('E' || n, public.create_tournament_team((select id from t_ids where k = 'd'), 'E' || n));
  end loop;
end $$;
select tests.clear_auth();
insert into t_ids select 'llave', id from tournament_stages where division_id = (select id from t_ids where k = 'd');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.create_bracket((select id from t_ids where k = 'llave'),
  array(select id from t_ids where k like 'E_' order by k));
select tests.clear_auth();
insert into t_ids select 'sf1', match_id from tournament_bracket_slots
  where stage_id = (select id from t_ids where k = 'llave') and round_number = 1 and slot = 1;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_ok(format($$select public.delete_tournament_match(%L)$$, (select id from t_ids where k = 'sf1')),
  'P0001', 'BRACKET_MATCH', 'D-1 un partido de la llave no se borra desde el fixture');
select lives_ok(format($$select public.update_tournament_match(%L, now() + interval '1 day', null, 'AMISTOSO')$$, (select id from t_ids where k = 'sf1')),
  'D-2 pero sí se le pone horario');

select * from finish();
rollback;
