-- ============================================================
-- 691-proposal-rejected-notify — aviso de propuesta rechazada (pgTAP)
-- ============================================================
-- Cubre 20261210230000. Partido entre los equipos del seed …221 (capitán
-- perfil …001, auth aaaa…001) y …222 (capitán perfil …004, auth aaaa…004).
--
--   R-1..R-2  el rival rechaza: avisa al capitán que propuso, con fecha y link.
--   R-3       no le avisa a quien rechaza.
--   R-4       si el que propuso la retira, no avisa a nadie.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(5);

insert into matches (id, team_a_id, team_b_id, status, match_type) values
  ('69100000-0000-0000-0000-0000000000a1',
   '22222222-2222-2222-2222-222222222221', '22222222-2222-2222-2222-222222222222',
   'PENDIENTE', 'AMISTOSO');

insert into match_proposals (id, match_id, from_team_id, proposed_by, format, match_type, scheduled_at, duration_minutes, location)
values
  ('69100000-0000-0000-0000-0000000000b1', '69100000-0000-0000-0000-0000000000a1',
   '22222222-2222-2222-2222-222222222221', '33333333-3333-3333-3333-000000000001',
   'FUTBOL_5', 'AMISTOSO', now() + interval '3 days', 60, 'Cancha Norte — Calle 1'),
  ('69100000-0000-0000-0000-0000000000b2', '69100000-0000-0000-0000-0000000000a1',
   '22222222-2222-2222-2222-222222222221', '33333333-3333-3333-3333-000000000001',
   'FUTBOL_5', 'AMISTOSO', now() + interval '4 days', 60, 'Cancha Sur — Calle 2');

-- El capitán rival (…004) rechaza la primera.
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000004');
update match_proposals set status = 'RECHAZADA' where id = '69100000-0000-0000-0000-0000000000b1';
select tests.clear_auth();

select is(
  (select count(*)::int from notifications
    where profile_id = '33333333-3333-3333-3333-000000000001'
      and data->>'kind' = 'proposal_rejected'
      and data->>'match_id' = '69100000-0000-0000-0000-0000000000a1'),
  1, 'R-1: el rechazo avisa al capitán que propuso');
select ok(
  (select title like '% rechazó tu propuesta'
      and body like '%. Proponé otra fecha o escribiles por el chat.'
      and data->>'url' = 'tornear://match-detail?matchId=69100000-0000-0000-0000-0000000000a1'
     from notifications
    where profile_id = '33333333-3333-3333-3333-000000000001'
      and data->>'kind' = 'proposal_rejected'),
  'R-2: dice quién la rechazó, la fecha y abre el partido');
select is(
  (select count(*)::int from notifications
    where profile_id = '33333333-3333-3333-3333-000000000004'
      and data->>'kind' = 'proposal_rejected'),
  0, 'R-3: no le avisa a quien rechaza');

-- El que propuso (…001) retira la segunda.
select tests.authenticate_as_profile('aaaaaaaa-0000-0000-0000-000000000001');
update match_proposals set status = 'RECHAZADA' where id = '69100000-0000-0000-0000-0000000000b2';
select tests.clear_auth();

select is(
  (select status from match_proposals where id = '69100000-0000-0000-0000-0000000000b2'),
  'RECHAZADA', 'R-4a: el que propuso pudo retirarla');
select is(
  (select count(*)::int from notifications where data->>'kind' = 'proposal_rejected'),
  1, 'R-4b: retirarla no genera otro aviso');

select * from finish();
rollback;
