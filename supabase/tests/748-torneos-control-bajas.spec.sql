-- ============================================================
-- 748-torneos-control-bajas — bajas, reemplazos y expulsión (pgTAP)
-- ============================================================
-- Organizador: free_agent (…10). Equipos sin cuenta, una división por caso.
-- ============================================================

begin;
select plan(14);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
insert into t_ids values ('t', public.create_tournament('Copa Bajas', 'Palermo'));
do $$ declare d int; begin
  for d in 1..3 loop
    insert into t_ids values ('d' || d, public.upsert_tournament_division((select id from t_ids where k = 't'),
      jsonb_build_object('name', 'Div ' || d, 'category', 'HOMBRES', 'format', 'FUTBOL_5', 'counts_for_ranking', false), 'LIGA'));
    insert into t_ids values ('A' || d, public.create_tournament_team((select id from t_ids where k = 'd' || d), 'A' || d));
    insert into t_ids values ('B' || d, public.create_tournament_team((select id from t_ids where k = 'd' || d), 'B' || d));
    insert into t_ids values ('C' || d, public.create_tournament_team((select id from t_ids where k = 'd' || d), 'C' || d));
  end loop;
end $$;
insert into t_ids values ('d4', public.upsert_tournament_division((select id from t_ids where k = 't'),
  '{"name":"Llave","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ELIMINACION'));
do $$ begin
  for n in 1..4 loop
    insert into t_ids values ('E' || n, public.create_tournament_team((select id from t_ids where k = 'd4'), 'E' || n));
  end loop;
end $$;

select tests.clear_auth();
insert into t_ids select 'entry_' || t.name, e.id from tournament_entries e join teams t on t.id = e.team_id
  where e.division_id in (select id from t_ids where k like 'd_');
insert into t_ids select 'liga' || right(k, 1), s.id from tournament_stages s join t_ids on t_ids.id = s.division_id where k in ('d1','d2','d3');
insert into t_ids select 'llave', id from tournament_stages where division_id = (select id from t_ids where k = 'd4');
alter table tournament_bracket_slots disable row level security; -- solo dentro del test (rollback)
grant select on tournament_bracket_slots, matches, tournament_entries to authenticated;
alter table tournament_entries disable row level security;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
do $$ declare d int; r uuid; begin
  for d in 1..3 loop
    r := public.create_tournament_round((select id from t_ids where k = 'liga' || d), 'Fecha 1');
    insert into t_ids values ('jugado' || d, public.create_tournament_match(r, (select id from t_ids where k = 'A' || d), (select id from t_ids where k = 'B' || d), now() - interval '1 day'));
    insert into t_ids values ('pend' || d, public.create_tournament_match(r, (select id from t_ids where k = 'C' || d), (select id from t_ids where k = 'A' || d), now() + interval '1 day'));
    perform public.submit_tournament_result((select id from t_ids where k = 'jugado' || d), 1, 0);
  end loop;
end $$;

-- ── Anular ─────────────────────────────────────────────────────────────────
select public.withdraw_tournament_entry((select id from t_ids where k = 'entry_A1'), 'ANULAR', null, 'Se fueron');
select is((select status::text from matches where id = (select id from t_ids where k = 'pend1')), 'CANCELADO', 'B-1 anular: el pendiente se anula');
select is((select status::text from matches where id = (select id from t_ids where k = 'jugado1')), 'FINALIZADO', 'B-2 lo jugado queda');
select is((select status::text from tournament_entries where id = (select id from t_ids where k = 'entry_A1')), 'RETIRADO', 'B-3 el equipo queda retirado');

-- ── Perder ─────────────────────────────────────────────────────────────────
select public.withdraw_tournament_entry((select id from t_ids where k = 'entry_A2'), 'PERDER');
select is((select status::text from matches where id = (select id from t_ids where k = 'pend2')), 'WO_A', 'B-4 perder: WO para el rival (C2 es local)');
select is((select points from public.get_division_standings((select id from t_ids where k = 'd2')) where team_id = (select id from t_ids where k = 'C2')),
  3, 'B-5 y el rival suma los puntos');

-- ── Reemplazar ─────────────────────────────────────────────────────────────
select public.set_entry_group((select id from t_ids where k = 'entry_A3'), 'A');
insert into t_ids values ('R3', public.create_tournament_team((select id from t_ids where k = 'd3'), 'R3'));
select tests.clear_auth();
insert into t_ids select 'entry_R3', id from tournament_entries where team_id = (select id from t_ids where k = 'R3');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select throws_ok(format($$select public.withdraw_tournament_entry(%L, 'REEMPLAZAR', %L)$$,
  (select id from t_ids where k = 'entry_A3'), (select id from t_ids where k = 'entry_B3')),
  'P0001', 'REPLACEMENT_HAS_MATCHES', 'B-6 el reemplazo no puede tener partidos');
select throws_ok(format($$select public.withdraw_tournament_entry(%L, 'REEMPLAZAR')$$, (select id from t_ids where k = 'entry_A3')),
  'P0001', 'REPLACEMENT_REQUIRED', 'B-7 reemplazar pide el equipo nuevo');
select public.withdraw_tournament_entry((select id from t_ids where k = 'entry_A3'), 'REEMPLAZAR', (select id from t_ids where k = 'entry_R3'));
select is((select team_b_id from matches where id = (select id from t_ids where k = 'pend3')), (select id from t_ids where k = 'R3'),
  'B-8 el reemplazo hereda el partido pendiente');
select is((select team_a_id from matches where id = (select id from t_ids where k = 'jugado3')), (select id from t_ids where k = 'A3'),
  'B-9 lo jugado sigue siendo del equipo que se fue');
select is((select status || ':' || (replaced_by = (select id from t_ids where k = 'entry_R3')) from tournament_entries where id = (select id from t_ids where k = 'entry_A3')),
  'REEMPLAZADO:true', 'B-10 la entrada vieja queda reemplazada');
select is((select group_label from tournament_entries where id = (select id from t_ids where k = 'entry_R3')), 'A', 'B-11 y el reemplazo toma su zona');

-- ── Reemplazar en la llave ─────────────────────────────────────────────────
select public.create_bracket((select id from t_ids where k = 'llave'),
  array[(select id from t_ids where k = 'E1'), (select id from t_ids where k = 'E4'),
        (select id from t_ids where k = 'E2'), (select id from t_ids where k = 'E3')]);
insert into t_ids values ('E5', public.create_tournament_team((select id from t_ids where k = 'd4'), 'E5'));
select tests.clear_auth();
insert into t_ids select 'entry_E5', id from tournament_entries where team_id = (select id from t_ids where k = 'E5');
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select public.withdraw_tournament_entry((select id from t_ids where k = 'entry_E1'), 'REEMPLAZAR', (select id from t_ids where k = 'entry_E5'));
select is((select s.team_a_id || '/' || m.team_a_id from tournament_bracket_slots s join matches m on m.id = s.match_id
            where s.stage_id = (select id from t_ids where k = 'llave') and s.round_number = 1 and s.slot = 1),
  (select id from t_ids where k = 'E5') || '/' || (select id from t_ids where k = 'E5'), 'B-12 en la llave el reemplazo toma el cupo y el partido');

-- ── Expulsión ──────────────────────────────────────────────────────────────
select public.expel_tournament_team((select id from t_ids where k = 'entry_B1'), 'Agresión al árbitro');
select is((select kind || ':' || reason from public.get_division_sanctions((select id from t_ids where k = 'd1'))),
  'EXPULSION:Agresión al árbitro', 'B-13 la expulsión queda en sanciones');
select is((select status::text from tournament_entries where id = (select id from t_ids where k = 'entry_B1')), 'RETIRADO', 'B-14 y el equipo sale del torneo');

select * from finish();
rollback;
