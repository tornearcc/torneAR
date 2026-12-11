-- ============================================================
-- 720-capitanes-no-responden — P3-37 (pgTAP)
-- ============================================================
-- Cubre 20261211150000. Fixtures de seed_testing:
--   · Alfa FC (…a0): capitán …0002.
--   · Beta United (…b0): capitán …0003.
--   · Gamma Nuevo (…c0): capitán …0008.
-- Al arrancar, los desafíos ENVIADA del seed pasan a «recién mandados» y los
-- avisos de equipo del seed se apagan, para que no entren en las corridas.
--
--   C-1  los desafíos vencen a los 3 días (app_settings).
--   C-2  dos desafíos al mismo equipo → UN recordatorio con los dos.
--   C-3  al vencer, uno por persona de cada lado, con los nombres.
--   C-4  lista_nombres arma «A, B, C y N más».
--   C-5  aviso con postulado de 4 días y sin respuestas → se oculta y avisa.
--   C-6  no se ocultan: el que respondió hace poco ni el de postulados nuevos.
--   C-7  reactivado, las postulaciones viejas ya no lo vuelven a ocultar.
--   C-8  permisos y cron.
-- Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(17);

update challenges set created_at = now() where status = 'ENVIADA';
update market_team_posts set is_active = false;

-- ── C-1 ─────────────────────────────────────────────────────────────────────
select is(
  (select value::int from app_settings where key = 'sweep_challenge_expiry_days'),
  3, 'C-1 los desafíos sin respuesta vencen a los 3 días');

-- ── C-2 ─────────────────────────────────────────────────────────────────────
insert into challenges (id, from_team_id, to_team_id, created_by, status, match_type, created_at) values
  ('0f720000-0000-0000-0000-000000000001', '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000c0',
   '0b000000-0000-0000-0000-000000000002', 'ENVIADA', 'RANKING', now() - interval '60 hours'),
  ('0f720000-0000-0000-0000-000000000002', '0c000000-0000-0000-0000-0000000000b0', '0c000000-0000-0000-0000-0000000000c0',
   '0b000000-0000-0000-0000-000000000003', 'ENVIADA', 'RANKING', now() - interval '60 hours');

select is(public.remind_pending_challenges(), 2, 'C-2 recuerda los dos desafíos');

select is(
  (select count(*)::int from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000008'
      and data->>'kind' = 'challenge_reminder'),
  1, 'C-2 el capitán de Gamma recibe un solo recordatorio');

select is(
  (select title from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000008' and data->>'kind' = 'challenge_reminder'),
  '⏳ Tenés 2 desafíos sin responder', 'C-2 el título cuenta los dos');

select ok(
  (select body like 'Alfa FC y Beta United los desafiaron%' from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000008' and data->>'kind' = 'challenge_reminder'),
  'C-2 el texto nombra a los dos equipos');

select is(
  (select (data->>'count')::int from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000008' and data->>'kind' = 'challenge_reminder'),
  2, 'C-2 data.count = 2');

-- ── C-3 ─────────────────────────────────────────────────────────────────────
update challenges set created_at = now() - interval '4 days'
 where id in ('0f720000-0000-0000-0000-000000000001', '0f720000-0000-0000-0000-000000000002');

select ok(
  (public.sweep_stale_matches()->>'challengesExpired')::int >= 2,
  'C-3 el barrido vence los dos desafíos de 4 días');

select is(
  (select count(*)::int from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000008'
      and type = 'DESAFIO_RECHAZADO' and data->>'reason' = 'SIN_RESPUESTA'),
  1, 'C-3 el desafiado recibe un solo aviso de vencimiento');

select is(
  (select title from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000008'
      and type = 'DESAFIO_RECHAZADO' and data->>'reason' = 'SIN_RESPUESTA'),
  '⌛ Vencieron 2 desafíos', 'C-3 el título del desafiado cuenta los dos');

select ok(
  (select body like 'Gamma Nuevo no respondió en 3 días%' from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000002'
      and type = 'DESAFIO_RECHAZADO' and data->>'reason' = 'SIN_RESPUESTA'),
  'C-3 el que desafió recibe el aviso con el nombre y los 3 días');

-- ── C-4 ─────────────────────────────────────────────────────────────────────
select is(public.lista_nombres(array['A', 'B', 'C', 'D']), 'A, B, C y 1 más',
  'C-4 más de tres nombres se resumen');

-- ── C-5 / C-6 ───────────────────────────────────────────────────────────────
insert into market_team_posts (id, team_id, created_by, position_wanted, description, is_active) values
  ('0f720000-0000-0000-0000-0000000000a1', '0c000000-0000-0000-0000-0000000000a0',
   '0b000000-0000-0000-0000-000000000002', 'ARQUERO', 'Alfa busca arquero', true),
  ('0f720000-0000-0000-0000-0000000000b1', '0c000000-0000-0000-0000-0000000000b0',
   '0b000000-0000-0000-0000-000000000003', 'DEFENSOR', 'Beta busca defensor', true),
  ('0f720000-0000-0000-0000-0000000000c1', '0c000000-0000-0000-0000-0000000000c0',
   '0b000000-0000-0000-0000-000000000008', 'DELANTERO', 'Gamma busca delantero', true);

insert into market_team_post_applications (post_id, profile_id, status, created_at, updated_at) values
  -- Alfa: un postulado de 4 días, nadie le respondió → se oculta.
  ('0f720000-0000-0000-0000-0000000000a1', '0b000000-0000-0000-0000-000000000005', 'PENDIENTE',
   now() - interval '4 days', now() - interval '4 days'),
  -- Beta: uno de 4 días, pero ayer rechazó a otro → responde, no se oculta.
  ('0f720000-0000-0000-0000-0000000000b1', '0b000000-0000-0000-0000-000000000005', 'PENDIENTE',
   now() - interval '4 days', now() - interval '4 days'),
  ('0f720000-0000-0000-0000-0000000000b1', '0b000000-0000-0000-0000-000000000010', 'RECHAZADA',
   now() - interval '5 days', now() - interval '1 day'),
  -- Gamma: un postulado de ayer → todavía está a tiempo.
  ('0f720000-0000-0000-0000-0000000000c1', '0b000000-0000-0000-0000-000000000005', 'PENDIENTE',
   now() - interval '1 day', now() - interval '1 day');

select is(public.hide_unanswered_team_posts(), 1, 'C-5 oculta un solo aviso');

select is(
  (select array_agg(id::text order by id) from market_team_posts
    where id::text like '0f720000-%' and is_active),
  array['0f720000-0000-0000-0000-0000000000b1', '0f720000-0000-0000-0000-0000000000c1'],
  'C-6 siguen activos el que respondió hace poco y el de postulados nuevos');

select is(
  (select data->>'url' from notifications
    where profile_id = '0b000000-0000-0000-0000-000000000002' and data->>'kind' = 'market_post_hidden'),
  'tornear://market-applications?postId=0f720000-0000-0000-0000-0000000000a1&postType=TEAM',
  'C-5 a quien lo publicó le llega el aviso con el link a sus postulados');

-- ── C-7 ─────────────────────────────────────────────────────────────────────
update market_team_posts set is_active = true where id = '0f720000-0000-0000-0000-0000000000a1';

select is(public.hide_unanswered_team_posts(), 0,
  'C-7 reactivado, las postulaciones viejas no lo vuelven a ocultar');

-- ── C-8 ─────────────────────────────────────────────────────────────────────
select ok(
  not has_function_privilege('authenticated', 'public.hide_unanswered_team_posts()', 'execute')
  and not has_function_privilege('anon', 'public.hide_unanswered_team_posts()', 'execute')
  and not has_function_privilege('authenticated', 'public.lista_nombres(text[])', 'execute'),
  'C-8 ni anon ni authenticated ejecutan las funciones nuevas');

select is(
  (select schedule from cron.job where jobname = 'hide-unanswered-team-posts'),
  '0 14 * * *', 'C-8 el cron corre a las 14 UTC');

select * from finish();
rollback;
