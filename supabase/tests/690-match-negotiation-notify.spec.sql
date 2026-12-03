-- ============================================================
-- 690-match-negotiation-notify — avisos de propuestas y chat del partido (pgTAP)
-- ============================================================
-- Cubre 20261203180100. Partido entre los equipos del seed …221 (capitán
-- perfil …001) y …222 (capitán perfil …004).
--
--   N-1..N-2  la propuesta avisa al capitán rival, con cancha y link.
--   N-3       no le avisa a quien propone.
--   N-4..N-5  el mensaje avisa al rival y no a quien escribe.
--   N-6       dos mensajes seguidos dan un solo aviso.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(6);

insert into matches (id, team_a_id, team_b_id, status, match_type) values
  ('69000000-0000-0000-0000-0000000000a1',
   '22222222-2222-2222-2222-222222222221', '22222222-2222-2222-2222-222222222222',
   'PENDIENTE', 'AMISTOSO');
insert into conversations (id, type, match_id) values
  ('69000000-0000-0000-0000-0000000000c1', 'MATCH_CHAT', '69000000-0000-0000-0000-0000000000a1');

insert into match_proposals (match_id, from_team_id, proposed_by, format, match_type, scheduled_at, duration_minutes, location)
values ('69000000-0000-0000-0000-0000000000a1', '22222222-2222-2222-2222-222222222221',
        '33333333-3333-3333-3333-000000000001', 'FUTBOL_5', 'AMISTOSO', now() + interval '3 days', 60,
        'Cancha Norte — Calle 1');

select is(
  (select count(*)::int from notifications where type = 'PROPUESTA_PARTIDO'
     and profile_id = '33333333-3333-3333-3333-000000000004'
     and data->>'match_id' = '69000000-0000-0000-0000-0000000000a1'),
  1, 'N-1: la propuesta avisa al capitán rival');
select ok(
  (select body like '% en Cancha Norte. Entrá y respondele.'
      and data->>'url' = 'tornear://match-detail?matchId=69000000-0000-0000-0000-0000000000a1'
     from notifications where type = 'PROPUESTA_PARTIDO'
      and profile_id = '33333333-3333-3333-3333-000000000004'),
  'N-2: dice la cancha y abre el partido');
select is(
  (select count(*)::int from notifications where type = 'PROPUESTA_PARTIDO'
     and profile_id = '33333333-3333-3333-3333-000000000001'),
  0, 'N-3: no le avisa a quien propone');

insert into messages (conversation_id, sender_profile_id, sender_team_id, content) values
  ('69000000-0000-0000-0000-0000000000c1', '33333333-3333-3333-3333-000000000001',
   '22222222-2222-2222-2222-222222222221', '¿Juegan?');
select is(
  (select body from notifications where type = 'MENSAJE_PARTIDO'
     and profile_id = '33333333-3333-3333-3333-000000000004'),
  '¿Juegan?', 'N-4: el mensaje avisa al capitán rival');
select is(
  (select count(*)::int from notifications where type = 'MENSAJE_PARTIDO'
     and profile_id = '33333333-3333-3333-3333-000000000001'),
  0, 'N-5: no le avisa a quien escribe');

insert into messages (conversation_id, sender_profile_id, sender_team_id, content) values
  ('69000000-0000-0000-0000-0000000000c1', '33333333-3333-3333-3333-000000000001',
   '22222222-2222-2222-2222-222222222221', 'Avisen');
select is(
  (select count(*)::int from notifications where type = 'MENSAJE_PARTIDO'
     and profile_id = '33333333-3333-3333-3333-000000000004'),
  1, 'N-6: dos mensajes seguidos dan un solo aviso');

select * from finish();
rollback;
