-- ============================================================
-- 777-no-cancelar-con-propuesta-vigente (pgTAP)
-- ============================================================
-- Cubre 20261224170000 (P3-62): el barrido respeta la propuesta sin responder
-- con fecha futura. Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(6);

update matches set status = 'CANCELADO' where status = 'PENDIENTE';

insert into teams (id, name, category, zone, preferred_format) values
  ('77700000-0000-0000-0000-00000000000a', 'Vigente A', 'HOMBRES', 'Z777', 'FUTBOL_5'),
  ('77700000-0000-0000-0000-00000000000b', 'Vigente B', 'HOMBRES', 'Z777', 'FUTBOL_5');
insert into team_members (team_id, profile_id, role) values
  ('77700000-0000-0000-0000-00000000000a', '0b000000-0000-0000-0000-000000000002', 'CAPITAN'),
  ('77700000-0000-0000-0000-00000000000b', '0b000000-0000-0000-0000-000000000003', 'CAPITAN');

-- 1: propuesta futura · 2: propuesta vencida · 3: futura pero rechazada · 4: sin propuesta
insert into matches (id, team_a_id, team_b_id, status, match_type, created_at)
select ('77710000-0000-0000-0000-00000000000' || n)::uuid, '77700000-0000-0000-0000-00000000000a',
       '77700000-0000-0000-0000-00000000000b', 'PENDIENTE', 'AMISTOSO', now() - interval '15 days'
  from generate_series(1, 4) n;

alter table match_proposals disable trigger user;
insert into match_proposals (match_id, proposed_by, from_team_id, format, match_type, scheduled_at, duration_minutes, status, created_at)
select ('77710000-0000-0000-0000-00000000000' || v.n)::uuid, '0b000000-0000-0000-0000-000000000002',
       '77700000-0000-0000-0000-00000000000a', 'FUTBOL_5', 'AMISTOSO', now() + v.cuando, 60,
       v.estado::proposal_status, now() - interval '14 days'
  from (values (1, interval '3 days', 'PENDIENTE'), (2, interval '-1 hour', 'PENDIENTE'),
               (3, interval '3 days', 'RECHAZADA')) v(n, cuando, estado);

create function pg_temp.estado(n int) returns text language sql as $$
  select status::text from public.matches where id = ('77710000-0000-0000-0000-00000000000' || n)::uuid $$;

select sweep_stale_matches();
select is(pg_temp.estado(1), 'PENDIENTE', 'V-1 con una propuesta vigente no se cancela a los 14 días');
select is(pg_temp.estado(2), 'CANCELADO', 'V-2 si la fecha propuesta pasó, se cancela');
select is(pg_temp.estado(3), 'CANCELADO', 'V-3 una propuesta rechazada no lo frena');
select is(pg_temp.estado(4), 'CANCELADO', 'V-4 sin propuesta, se cancela');
select is((select count(*)::int from notifications where type = 'PARTIDO_CANCELADO'
            and data->>'match_id' = '77710000-0000-0000-0000-000000000001'), 0, 'V-5 tampoco avisa');

update match_proposals set scheduled_at = now() - interval '1 minute' where match_id = '77710000-0000-0000-0000-000000000001';
select sweep_stale_matches();
select is(pg_temp.estado(1), 'CANCELADO', 'V-6 al pasar la fecha vuelve a regir el plazo');

select * from finish();
rollback;
