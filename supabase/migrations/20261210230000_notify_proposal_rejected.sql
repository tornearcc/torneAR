-- ============================================================
-- Avisar cuando el rival rechaza una propuesta de fecha y cancha
-- 2026-12-10
-- ------------------------------------------------------------
-- 20261203180100 avisa al rival cuando llega una propuesta, pero si la
-- rechazaba, el que propuso no se enteraba: seguía esperando una respuesta que
-- ya estaba dada.
--
-- RECHAZADA la ponen dos personas distintas (policy
-- match_proposals_update_by_involved_admin): el rival, que la rechaza, y el
-- equipo que la mandó, que la retira. Sólo se avisa en el primer caso. Quién
-- actúa sale del JWT (current_profile_id), no de la fila.
--
-- Usa el tipo PROPUESTA_PARTIDO, que la app ya abre en el partido, con
-- data.kind = 'proposal_rejected' para distinguirlo. Si el aviso falla, el
-- rechazo se guarda igual.
-- ============================================================

CREATE OR REPLACE FUNCTION public.notify_match_proposal_rejected()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := public.current_profile_id();
  v_team  text;
  v_local timestamp := NEW.scheduled_at AT TIME ZONE 'America/Argentina/Buenos_Aires';
BEGIN
  -- Sin usuario (tareas del servidor) o retirada por el propio equipo: nada.
  IF v_actor IS NULL OR EXISTS (
    SELECT 1 FROM public.team_members tm
     WHERE tm.team_id = NEW.from_team_id AND tm.profile_id = v_actor
  ) THEN
    RETURN NEW;
  END IF;

  SELECT t.name INTO v_team
    FROM public.matches m
    JOIN public.teams t
      ON t.id IN (m.team_a_id, m.team_b_id) AND t.id <> NEW.from_team_id
   WHERE m.id = NEW.match_id;

  INSERT INTO public.notifications (profile_id, type, title, body, data)
  SELECT tm.profile_id, 'PROPUESTA_PARTIDO',
         coalesce(v_team, 'Tu rival') || ' rechazó tu propuesta',
         'Era para el '
           || lower((ARRAY['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'])[extract(dow FROM v_local)::int + 1])
           || to_char(v_local, ' DD/MM "a las" HH24:MI')
           || '. Proponé otra fecha o escribiles por el chat.',
         jsonb_build_object('kind', 'proposal_rejected',
                            'match_id', NEW.match_id,
                            'url', 'tornear://match-detail?matchId=' || NEW.match_id)
    FROM public.team_members tm
   WHERE tm.team_id = NEW.from_team_id
     AND tm.role IN ('CAPITAN', 'SUBCAPITAN');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notify_match_proposal_rejected: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_match_proposal_rejected
  AFTER UPDATE OF status ON public.match_proposals
  FOR EACH ROW WHEN (OLD.status = 'PENDIENTE' AND NEW.status = 'RECHAZADA')
  EXECUTE FUNCTION public.notify_match_proposal_rejected();

REVOKE ALL ON FUNCTION public.notify_match_proposal_rejected() FROM PUBLIC, anon, authenticated;
