-- ============================================================
-- 785-torneos-copas-desde-la-tabla — la Plata se llena con los que siguen en la tabla (pgTAP)
-- ============================================================
-- Dos zonas de 8 sin partidos: el orden es por nombre (A1..A8 y B1..B8).
begin;
select plan(16);

update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create function pg_temp.i(p text) returns uuid language sql as $$ select id from t_ids where k = p $$;
create function pg_temp.cruces(p text) returns text language sql as
  $$ select string_agg(s ->> 'team_name', ' ' order by o) from jsonb_array_elements(public.propose_bracket(pg_temp.i('llave')) -> p) with ordinality x(s, o) $$;
create function pg_temp.ids(p text) returns uuid[] language sql as
  $$ select array_agg((s ->> 'team_id')::uuid order by o) from jsonb_array_elements(public.propose_bracket(pg_temp.i('llave')) -> p) with ordinality x(s, o) $$;
create function pg_temp.plata() returns text language sql as
  $$ select string_agg(coalesce(s ->> 'plata_per_group', '-'), '' order by (s ->> 'position')::int)
       from jsonb_array_elements(public.get_tournament(pg_temp.i('t')) -> 'divisions' -> 0 -> 'stages') s $$;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Dos Copas', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false,"tiebreakers":["DG"]}'::jsonb, 'ORO_PLATA'));
insert into t_ids select z || n, public.create_tournament_team(pg_temp.i('d'), z || n) from unnest(array['A','B']) z, generate_series(1, 8) n;
select tests.clear_auth();
insert into t_ids select lower(kind::text), id from tournament_stages where division_id = pg_temp.i('d');
update tournament_entries e set group_label = left(k, 1) from t_ids where t_ids.id = e.team_id and e.division_id = pg_temp.i('d');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.update_tournament_stage(pg_temp.i('liga'), 1::smallint, 2::smallint, 4::smallint);
select is(pg_temp.cruces('plata'), null, 'C-1 por defecto la Plata sigue siendo de los que pierden en la Oro');
select is(pg_temp.plata(), '--', 'C-2 y la tabla no marca puestos de Plata');

select public.update_bracket_options(pg_temp.i('llave'), false, 0::smallint);
select is(pg_temp.cruces('slots'), 'A1 B4 B2 A3 B1 A4 A2 B3', 'C-3 cruces de la Oro');
select is(pg_temp.cruces('plata'), 'A5 B8 B6 A7 B5 A8 A6 B7', 'C-4 cruces de la Plata, con el mismo orden');
select is(pg_temp.plata(), '4-', 'C-5 la tabla sabe que 4 por zona van a la Plata');
select public.update_tournament_stage(pg_temp.i('liga'), 1::smallint, 2::smallint, 2::smallint);
select is(pg_temp.plata(), '4-', 'C-6 con 2 a la Oro quedan 6: entran 4, los que completan el cuadro');
select public.update_tournament_stage(pg_temp.i('liga'), 1::smallint, 2::smallint, 8::smallint);
select is(pg_temp.plata(), '--', 'C-7 si clasifican todos, no queda nadie para la Plata');
select throws_ok(format('select public.create_bracket(%L, %L)', pg_temp.i('llave'), pg_temp.ids('slots')), 'P0001', 'PLATA_REQUIRED', 'C-8 y no se puede armar así');
select public.update_tournament_stage(pg_temp.i('liga'), 1::smallint, 2::smallint, 4::smallint);

select is(public.create_bracket(pg_temp.i('llave'), pg_temp.ids('slots'), pg_temp.ids('plata')), 8, 'C-9 se crean los 4 cuartos de cada copa');
select is((select string_agg((b ->> 'bracket') || ':' || (b -> 'rounds' -> 0 ->> 'name') || ':' || jsonb_array_length(b -> 'rounds'), ' ')
             from jsonb_array_elements(public.get_division_bracket(pg_temp.i('d')) -> 'brackets') b), 'ORO:Cuartos:3 PLATA:Cuartos:3', 'C-10 cuartos, semis y final en las dos');
select is(public.get_division_bracket(pg_temp.i('d')) ->> 'table_changed', 'false', 'C-11 recién armada coincide con la tabla');

-- Se juegan los cuartos y las semis de las dos copas: siempre gana el primero.
do $$ declare m uuid; begin
  for r in 1..3 loop
    for m in select f.match_id from public.get_division_fixture(pg_temp.i('d')) f where f.stage_kind = 'LLAVE' and f.status not in ('FINALIZADO') loop
      perform public.submit_tournament_result(m, 1, 0, '[]'::jsonb);
    end loop;
  end loop; end $$;
select is((select string_agg(b -> 'champion' ->> 'name', ' ') from jsonb_array_elements(public.get_division_bracket(pg_temp.i('d')) -> 'brackets') b),
  'A1 A5', 'C-12 un campeón por copa');
select is((select string_agg((s -> 'team_a' ->> 'name') || (s -> 'team_b' ->> 'name'), ' ' order by (s ->> 'slot')::int)
             from jsonb_array_elements(public.get_division_bracket(pg_temp.i('d')) -> 'brackets' -> 1 -> 'rounds' -> 1 -> 'slots') s),
  'A5B6 B5A6', 'C-13 los que pierden en la Oro no bajan a la Plata');
select is((select count(*)::int from public.get_division_fixture(pg_temp.i('d'))), 14, 'C-14 7 partidos por copa, sin sueltos');

select throws_ok(format('select public.bracket_plata_per_group(%L)', pg_temp.i('llave')), '42501', null, 'C-15 la cuenta interna no se llama directo');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select throws_ok(format('select public.update_bracket_options(%L, false, 0::smallint)', pg_temp.i('llave')), 'P0001', 'NOT_STAFF', 'C-16 solo quien administra lo elige');
select * from finish();
rollback;
