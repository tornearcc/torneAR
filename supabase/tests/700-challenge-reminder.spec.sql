-- ============================================================
-- 700-challenge-reminder — recordatorio de desafío sin responder (pgTAP)
-- ============================================================
-- Cubre 20261210170000. Fixtures de seed_testing:
--   · Beta United (…b0): capitán …0003.
--   · Gamma Nuevo (…c0): capitán …0008.
--   · Alfa FC (…a0): capitán …0002.
-- Un par de equipos solo puede tener un desafío ENVIADA (uq_challenges_active_pair).
-- Al arrancar, los desafíos ENVIADA del seed pasan a «recién mandados» para
-- que no entren en la corrida.
--
--   R-1  desafío de 3 días → recordatorio al capitán del desafiado, con url.
--   R-2  marca reminder_sent_at y otra corrida no repite.
--   R-3  uno de 1 día, uno de 9 días y uno ya aceptado no reciben nada.
--   R-4  ni anon ni authenticated ejecutan la función.
--   R-5  el cron corre a las 14 y 21 UTC.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(8);

update challenges set created_at = now() where status = 'ENVIADA';

insert into challenges (id, from_team_id, to_team_id, created_by, status, match_type, created_at) values
  ('0f700000-0000-0000-0000-000000000001', '0c000000-0000-0000-0000-0000000000b0', '0c000000-0000-0000-0000-0000000000c0',
   '0b000000-0000-0000-0000-000000000003', 'ENVIADA', 'RANKING', now() - interval '3 days'),
  ('0f700000-0000-0000-0000-000000000002', '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000c0',
   '0b000000-0000-0000-0000-000000000002', 'ENVIADA', 'RANKING', now() - interval '1 day'),
  ('0f700000-0000-0000-0000-000000000003', '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0',
   '0b000000-0000-0000-0000-000000000002', 'ENVIADA', 'AMISTOSO', now() - interval '9 days'),
  -- Mismo par que el primero: uq_challenges_active_pair solo mira los ENVIADA.
  ('0f700000-0000-0000-0000-000000000004', '0c000000-0000-0000-0000-0000000000c0', '0c000000-0000-0000-0000-0000000000b0',
   '0b000000-0000-0000-0000-000000000008', 'ACEPTADA', 'AMISTOSO', now() - interval '3 days');

select is(public.remind_pending_challenges(), 1, 'R-1 recuerda un solo desafío');

select is(
  (select count(*)::int from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000008'
      and type = 'DESAFIO_RECIBIDO' and data->>'kind' = 'challenge_reminder'
      and data->>'challengeId' = '0f700000-0000-0000-0000-000000000001'),
  1, 'R-1 el capitán de Gamma recibe el recordatorio');

select is(
  (select data->>'url' from notifications
    where data->>'challengeId' = '0f700000-0000-0000-0000-000000000001' and data->>'kind' = 'challenge_reminder'),
  'tornear://challenge-inbox', 'R-1 el tap lleva a la bandeja de desafíos');

select isnt(
  (select reminder_sent_at from challenges where id = '0f700000-0000-0000-0000-000000000001'),
  null, 'R-2 queda marcado');

select is(public.remind_pending_challenges(), 0, 'R-2 otra corrida no repite');

select is(
  (select count(*)::int from notifications
    where data->>'kind' = 'challenge_reminder'
      and data->>'challengeId' in ('0f700000-0000-0000-0000-000000000002',
                                   '0f700000-0000-0000-0000-000000000003',
                                   '0f700000-0000-0000-0000-000000000004')),
  0, 'R-3 el de 1 día, el de 9 días y el aceptado no reciben nada');

select ok(
  not has_function_privilege('authenticated', 'public.remind_pending_challenges()', 'execute')
  and not has_function_privilege('anon', 'public.remind_pending_challenges()', 'execute'),
  'R-4 ni anon ni authenticated la ejecutan');

select is(
  (select schedule from cron.job where jobname = 'remind-pending-challenges'),
  '0 14,21 * * *', 'R-5 el cron corre a las 14 y 21 UTC');

select * from finish();
rollback;
