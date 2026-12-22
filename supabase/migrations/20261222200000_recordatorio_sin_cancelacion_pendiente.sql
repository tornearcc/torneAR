-- El recordatorio de 24 h no sale mientras haya un pedido de cancelación sin responder.
-- Caso real (22/12/2026, Resler FC vs. Zuviria Fc): un equipo pidió cancelar, el rival no
-- contestó y el partido siguió CONFIRMADO, así que a los 12 les tocaba «¡Preparate!».
--
-- `reminder_24h_sent_at` queda en NULL en esos partidos: si el rival rechaza la cancelación
-- antes de la hora del partido, el recordatorio sale en la corrida siguiente (cada 15 min).
-- Lo demás es igual a 20260711034627_g3_b1_pgcron_jobs.sql.
create or replace function public.enqueue_match_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  with due as (
    select m.id, m.team_a_id, m.team_b_id
    from matches m
    where m.status = 'CONFIRMADO'
      and m.scheduled_at is not null
      and m.scheduled_at > now()
      and m.scheduled_at <= now() + interval '24 hours'
      and m.reminder_24h_sent_at is null
      and not exists (
        select 1 from cancellation_requests cr
        where cr.match_id = m.id and cr.status = 'PENDIENTE'
      )
  ),
  inserted as (
    insert into notifications (profile_id, type, title, body, data, is_read)
    select tm.profile_id,
           'RECORDATORIO_PARTIDO_24H',
           'Recordatorio de partido',
           'Tenés un partido en las próximas 24hs. ¡Preparate!',
           jsonb_build_object('match_id', d.id),
           false
    from due d
    join team_members tm on tm.team_id in (d.team_a_id, d.team_b_id)
    returning 1
  )
  update matches
    set reminder_24h_sent_at = now()
  where id in (select id from due);
end;
$$;

revoke execute on function public.enqueue_match_reminders() from public, anon, authenticated;
