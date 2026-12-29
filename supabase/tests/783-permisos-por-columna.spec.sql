-- 783 — propuestas, resultados, presencia y roles: lo directo es lo mínimo (P3-71)
-- Equipos del seed: …221 (capitán …001) y …222 (capitán …004).
begin;
select plan(14);

create function pg_temp.filas(q text) returns int language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;

insert into matches (id, team_a_id, team_b_id, status, match_type) values
  ('78300000-0000-0000-0000-0000000000a1', '22222222-2222-2222-2222-222222222221', '22222222-2222-2222-2222-222222222222', 'PENDIENTE', 'AMISTOSO');

select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
select lives_ok($$insert into match_proposals (id, match_id, from_team_id, proposed_by, format, match_type, scheduled_at, duration_minutes, location)
  select ('78300000-0000-0000-0000-0000000000b' || n)::uuid, '78300000-0000-0000-0000-0000000000a1', '22222222-2222-2222-2222-222222222221', '33333333-3333-3333-3333-000000000001',
         'FUTBOL_5', 'AMISTOSO', now() + n * interval '1 day', 60, 'Cancha' from generate_series(1, 3) n$$, 'P-1 el capitán propone como siempre');
select throws_ok($$insert into match_proposals (match_id, from_team_id, proposed_by, format, match_type, scheduled_at, duration_minutes, location, status)
  values ('78300000-0000-0000-0000-0000000000a1', '22222222-2222-2222-2222-222222222221', '33333333-3333-3333-3333-000000000001', 'FUTBOL_5', 'AMISTOSO', now() + interval '1 day', 60, 'Cancha', 'ACEPTADA')$$,
  '42501', null, 'P-2 una propuesta nace pendiente');
select lives_ok($$update match_proposals set status = 'RECHAZADA' where id = '78300000-0000-0000-0000-0000000000b1'$$, 'P-3 y retira la suya');

select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000004');
select throws_ok($$update match_proposals set scheduled_at = now() + interval '9 days' where id = '78300000-0000-0000-0000-0000000000b2'$$, '42501', null, 'P-4 el rival no cambia el horario');
select throws_ok($$update match_proposals set status = 'ACEPTADA' where id = '78300000-0000-0000-0000-0000000000b2'$$, '42501', null, 'P-5 aceptar es por función');
select lives_ok($$update match_proposals set status = 'RECHAZADA' where id = '78300000-0000-0000-0000-0000000000b2'$$, 'P-6 rechazar sigue igual');
select lives_ok($$select public.confirm_match_proposal('78300000-0000-0000-0000-0000000000b3', '78300000-0000-0000-0000-0000000000a1')$$, 'P-7 aceptar por función anda');
select is(pg_temp.filas($$update match_proposals set status = 'RECHAZADA' where id = '78300000-0000-0000-0000-0000000000b3'$$), 0, 'P-8 una aceptada ya no se rechaza');
select tests.clear_auth();
select is((select string_agg(status::text, ',' order by id) from match_proposals where match_id = '78300000-0000-0000-0000-0000000000a1'), 'RECHAZADA,RECHAZADA,ACEPTADA', 'P-9 quedan como corresponde');

-- Resultado: se inserta, no se edita
update matches set status = 'EN_VIVO' where id = '78300000-0000-0000-0000-0000000000a1';
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
select lives_ok($$insert into match_results (match_id, team_id, submitted_by, goals_scored, goals_against, scorers)
  values ('78300000-0000-0000-0000-0000000000a1', '22222222-2222-2222-2222-222222222221', '33333333-3333-3333-3333-000000000001', 2, 1, '[]'::jsonb)$$, 'R-1 cargar el resultado sigue igual');
select throws_ok($$update match_results set goals_scored = 9 where match_id = '78300000-0000-0000-0000-0000000000a1'$$, '42501', null, 'R-2 editarlo directo, no');

-- Roles
select tests.clear_auth();
insert into team_members (team_id, profile_id, role) select '22222222-2222-2222-2222-222222222221', p.id, 'JUGADOR' from profiles p where not exists (select 1 from team_members tm where tm.team_id = '22222222-2222-2222-2222-222222222221' and tm.profile_id = p.id) limit 1;
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
select throws_ok($$update team_members set profile_id = '33333333-3333-3333-3333-000000000004' where team_id = '22222222-2222-2222-2222-222222222221' and role <> 'CAPITAN'$$, '42501', null, 'T-1 no cambia de quién es un lugar');
select ok(pg_temp.filas($$update team_members set role = 'SUBCAPITAN' where team_id = '22222222-2222-2222-2222-222222222221' and role = 'JUGADOR'$$) > 0, 'T-2 el capitán cambia roles como siempre');
select tests.clear_auth();
select ok(not has_any_column_privilege('authenticated', 'public.match_participants', 'INSERT') and not has_any_column_privilege('authenticated', 'public.match_participants', 'UPDATE'), 'T-3 la presencia va solo por función');

select * from finish();
rollback;
