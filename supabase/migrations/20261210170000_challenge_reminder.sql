-- ============================================================
-- Recordatorio de desafío sin responder · 10/12/2026 (embudo de partidos)
-- ------------------------------------------------------------
-- Al 10/12 había 103 desafíos ENVIADA: 89 con más de 2 días y 19 con más de 7.
-- El capitán que lo recibe tiene el aviso de ese momento y después nada.
--
-- remind_pending_challenges() manda UN recordatorio (DESAFIO_RECIBIDO + push)
-- al capitán y al subcapitán del equipo desafiado cuando el desafío cumple 48 h
-- sin respuesta. Solo desafíos de hasta 7 días: los más viejos ya no se
-- reviven (en la primera corrida no le cae un aviso a cada desafío olvidado).
-- `challenges.reminder_sent_at` lo marca: nunca se manda dos veces.
--
-- DESAFIO_RECIBIDO ya abre la bandeja de desafíos en las apps de la calle
-- (app/notifications.tsx) y `data.url` lleva el tap del push al mismo lugar.
--
-- Cron: 14:00 y 21:00 UTC (11 y 18 h en Argentina), en :00 como pide
-- 20260929170000 (Disk IO), igual que los otros avisos.
-- ============================================================

ALTER TABLE public.challenges
  ADD COLUMN IF NOT EXISTS reminder_sent_at timestamptz;

COMMENT ON COLUMN public.challenges.reminder_sent_at IS
  'Embudo 10/12. Cuándo se mandó el recordatorio de desafío sin responder (remind_pending_challenges). NULL = todavía no.';

CREATE OR REPLACE FUNCTION public.remind_pending_challenges()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_row  record;
  v_sent integer := 0;
BEGIN
  FOR v_row IN
    SELECT c.id, c.from_team_id, c.to_team_id, c.match_type, ft.name AS from_name
      FROM public.challenges c
      JOIN public.teams ft ON ft.id = c.from_team_id
      JOIN public.teams tt ON tt.id = c.to_team_id
     WHERE c.status = 'ENVIADA'
       AND c.reminder_sent_at IS NULL
       AND c.created_at <= now() - interval '48 hours'
       AND c.created_at >  now() - interval '7 days'
       AND ft.is_active
       AND tt.is_active
     FOR UPDATE OF c SKIP LOCKED
  LOOP
    UPDATE public.challenges SET reminder_sent_at = now() WHERE id = v_row.id;

    INSERT INTO public.notifications (profile_id, type, title, body, data)
    SELECT m.profile_id,
           'DESAFIO_RECIBIDO',
           '⏳ Tenés un desafío sin responder',
           v_row.from_name || ' los desafió hace un par de días y espera tu respuesta. Aceptalo para arreglar día y cancha, o rechazalo.',
           jsonb_build_object(
             'kind', 'challenge_reminder',
             'challengeId', v_row.id,
             'fromTeamId', v_row.from_team_id,
             'matchType', v_row.match_type,
             'url', 'tornear://challenge-inbox'
           )
      FROM public.team_members m
      JOIN public.profiles p ON p.id = m.profile_id
     WHERE m.team_id = v_row.to_team_id
       AND m.role IN ('CAPITAN', 'SUBCAPITAN')
       AND p.username NOT LIKE 'usuario\_eliminado\_%';

    v_sent := v_sent + 1;
  END LOOP;

  RETURN v_sent;
END;
$function$;

COMMENT ON FUNCTION public.remind_pending_challenges() IS
  'Embudo 10/12. Un recordatorio (DESAFIO_RECIBIDO + push) al capitán y subcapitán del equipo desafiado cuando un desafío ENVIADA cumple 48 h (hasta 7 días). Marca challenges.reminder_sent_at. Lo corre el cron remind-pending-challenges; devuelve cuántos desafíos recordó.';

REVOKE ALL ON FUNCTION public.remind_pending_challenges() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'remind-pending-challenges',
  '0 14,21 * * *',
  $$SELECT public.remind_pending_challenges()$$
);
