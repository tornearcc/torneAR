-- ============================================================
-- 741-torneos-llaves-resultados — penales y avance en la llave (pgTAP)
-- ============================================================
-- Llave de 4 (E1..E4, sin fase anterior) con tercer puesto:
--   semi 1 = E1 vs E4, semi 2 = E2 vs E3.
-- Oro y Plata: llave de 8 (O1..O8 en orden de cuadro), parte después de cuartos.
-- Organizador: free_agent (…10).
-- ============================================================

begin;
select plan(18);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

-- ── Llave de 4 con tercer puesto ───────────────────────────────────────────
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Penales', 'Palermo'));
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
select public.update_bracket_options((select id from t_ids where k = 'llave'), true, null);
select public.create_bracket((select id from t_ids where k = 'llave'),
  array[(select id from t_ids where k = 'E1'), (select id from t_ids where k = 'E4'),
        (select id from t_ids where k = 'E2'), (select id from t_ids where k = 'E3')]);

select tests.clear_auth();
create temp view v_slots as
  select s.*, ta.name a, tb.name b from tournament_bracket_slots s
    left join teams ta on ta.id = s.team_a_id left join teams tb on tb.id = s.team_b_id;
grant select on v_slots to authenticated;
insert into t_ids select 'sf1', match_id from tournament_bracket_slots
  where stage_id = (select id from t_ids where k = 'llave') and round_number = 1 and slot = 1;
insert into t_ids select 'sf2', match_id from tournament_bracket_slots
  where stage_id = (select id from t_ids where k = 'llave') and round_number = 1 and slot = 2;
alter table tournament_bracket_slots disable row level security; -- solo dentro del test (rollback)
grant select on tournament_bracket_slots, matches to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_ok(format($$select public.submit_tournament_result(%L, 2, 2)$$, (select id from t_ids where k = 'sf1')),
  'P0001', 'PENALTIES_REQUIRED', 'R-1 empate en la llave sin penales no se acepta');
select throws_ok(format($$select public.submit_tournament_result(%L, 2, 2, '[]', null, 4, 4)$$, (select id from t_ids where k = 'sf1')),
  'P0001', 'PENALTIES_REQUIRED', 'R-2 penales empatados no se aceptan');

select public.submit_tournament_result((select id from t_ids where k = 'sf1'), 2, 2, '[]', null, 4, 3);
select is((select a from v_slots where stage_id = (select id from t_ids where k = 'llave') and round_number = 2 and not is_third_place),
  'E1', 'R-3 gana por penales y pasa a la final como local');
select is((select penalties_a::int from matches where id = (select id from t_ids where k = 'sf1')), 4, 'R-4 se guardan los penales');

select public.submit_tournament_result((select id from t_ids where k = 'sf2'), 1, 0);
select is((select a || ' vs ' || b || ' ' || (match_id is not null) from v_slots
            where stage_id = (select id from t_ids where k = 'llave') and round_number = 2 and not is_third_place),
  'E1 vs E2 true', 'R-5 la final ya tiene partido');
select is((select a || ' vs ' || b || ' ' || (match_id is not null) from v_slots
            where stage_id = (select id from t_ids where k = 'llave') and is_third_place),
  'E4 vs E3 true', 'R-6 los que pierden van al tercer puesto');

-- ── Corregir una semifinal antes de la final ──────────────────────────────
select public.correct_tournament_result((select id from t_ids where k = 'sf1'), 0, 1);
select is((select a || ' vs ' || b || ' ' || (match_id is not null) from v_slots
            where stage_id = (select id from t_ids where k = 'llave') and round_number = 2 and not is_third_place),
  'E4 vs E2 true', 'C-1 al corregir pasa el otro a la final');
select is((select a from v_slots where stage_id = (select id from t_ids where k = 'llave') and is_third_place),
  'E1', 'C-2 y el tercer puesto se actualiza');
select is((select penalties_a from matches where id = (select id from t_ids where k = 'sf1')), null::smallint,
  'C-3 sin empate no quedan penales');
select is((select count(*)::int from matches m where m.division_id = (select id from t_ids where k = 'd')), 4,
  'C-4 no quedan partidos sueltos de la llave vieja');

-- ── Corregir sin cambiar quién pasa no toca la final (ni su horario) ──────
select tests.clear_auth();
insert into t_ids select 'final', match_id from tournament_bracket_slots
  where stage_id = (select id from t_ids where k = 'llave') and round_number = 2 and not is_third_place;
update matches set scheduled_at = '2030-01-05 15:00+00' where id = (select id from t_ids where k = 'final');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.correct_tournament_result((select id from t_ids where k = 'sf1'), 1, 3);
select is((select match_id from tournament_bracket_slots where stage_id = (select id from t_ids where k = 'llave') and round_number = 2 and not is_third_place),
  (select id from t_ids where k = 'final'), 'C-6 la final es el mismo partido');
select is((select scheduled_at from matches where id = (select id from t_ids where k = 'final')), '2030-01-05 15:00+00'::timestamptz,
  'C-7 y conserva su horario');

-- ── Con la final jugada, la semi ya no se corrige ─────────────────────────
select public.submit_tournament_result(
  (select match_id from tournament_bracket_slots where stage_id = (select id from t_ids where k = 'llave') and round_number = 2 and not is_third_place),
  1, 0);
select throws_ok(format($$select public.correct_tournament_result(%L, 3, 0)$$, (select id from t_ids where k = 'sf1')),
  'P0001', 'BRACKET_LOCKED', 'C-5 con la final jugada la semifinal no se corrige');

-- ── Oro y Plata ────────────────────────────────────────────────────────────
insert into t_ids values ('d2', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Oro y Plata","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ORO_PLATA'));
do $$ begin
  for n in 1..8 loop
    insert into t_ids values ('O' || n, public.create_tournament_team((select id from t_ids where k = 'd2'), 'O' || n));
  end loop;
end $$;
select tests.clear_auth();
insert into t_ids select 'llave2', id from tournament_stages where division_id = (select id from t_ids where k = 'd2') and kind = 'LLAVE';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.create_bracket((select id from t_ids where k = 'llave2'),
  array(select id from t_ids where k like 'O_' order by k));
do $$
declare m uuid;
begin
  for m in select match_id from tournament_bracket_slots
            where stage_id = (select id from t_ids where k = 'llave2') and bracket = 'ORO' and round_number = 1 loop
    perform public.submit_tournament_result(m, 1, 0);
  end loop;
end $$;

select is((select count(*)::int from tournament_bracket_slots where stage_id = (select id from t_ids where k = 'llave2')
            and bracket = 'ORO' and round_number = 2 and match_id is not null), 2, 'O-1 la Copa de Oro sigue con los ganadores');
select is((select string_agg(a || ' vs ' || b, ', ' order by slot) from v_slots
            where stage_id = (select id from t_ids where k = 'llave2') and bracket = 'PLATA' and round_number = 1),
  'O2 vs O4, O6 vs O8', 'O-2 los que pierden en cuartos arman la Copa de Plata');
select is((select count(*)::int from tournament_bracket_slots where stage_id = (select id from t_ids where k = 'llave2')
            and bracket = 'PLATA' and round_number = 1 and match_id is not null), 2, 'O-3 los partidos de Plata ya existen');

-- ── WO en la llave ────────────────────────────────────────────────────────
select public.submit_tournament_result(
  (select match_id from tournament_bracket_slots where stage_id = (select id from t_ids where k = 'llave2') and bracket = 'ORO' and round_number = 2 and slot = 1),
  0, 3, '[]', 'B');
select is((select a from v_slots where stage_id = (select id from t_ids where k = 'llave2') and bracket = 'ORO' and round_number = 3),
  'O3', 'W-1 el que gana por WO avanza');
select is((select status::text from matches where id = (select match_id from tournament_bracket_slots
            where stage_id = (select id from t_ids where k = 'llave2') and bracket = 'ORO' and round_number = 2 and slot = 1)),
  'WO_B', 'W-2 el partido queda como WO');

select * from finish();
rollback;
