-- ============================================================
-- Avisar las propuestas de partido y los mensajes del chat del partido
-- 2026-12-03
-- ------------------------------------------------------------
-- Con un desafío aceptado, los equipos arreglan fecha y cancha con propuestas y
-- por el chat del partido. Ninguna de las dos cosas avisaba: el rival se
-- enteraba sólo si abría el partido (notify_market_message ignora MATCH_CHAT y
-- match_proposals no tenía trigger de aviso). Los 5 partidos aceptados estaban
-- trabados en ese paso.
--
-- El equipo que recibe sale de la pertenencia de quien escribe, no del
-- `sender_team_id` / `from_team_id` que manda el cliente en el chat.
-- Si el aviso falla, la propuesta o el mensaje se guardan igual.
-- ============================================================

-- ── 1. Propuesta de fecha y cancha ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.notify_match_proposal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_team  text;
  v_local timestamp := NEW.scheduled_at AT TIME ZONE 'America/Argentina/Buenos_Aires';
BEGIN
  SELECT t.name INTO v_team FROM public.teams t WHERE t.id = NEW.from_team_id;

  INSERT INTO public.notifications (profile_id, type, title, body, data)
  SELECT tm.profile_id, 'PROPUESTA_PARTIDO',
         coalesce(v_team, 'Tu rival') || ' te propuso fecha y cancha',
         (ARRAY['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'])[extract(dow FROM v_local)::int + 1]
           || to_char(v_local, ' DD/MM "a las" HH24:MI')
           || coalesce(' en ' || nullif(split_part(NEW.location, ' — ', 1), ''), '')
           || '. Entrá y respondele.',
         jsonb_build_object('match_id', NEW.match_id,
                            'url', 'tornear://match-detail?matchId=' || NEW.match_id)
    FROM public.matches m
    JOIN public.team_members tm
      ON tm.team_id IN (m.team_a_id, m.team_b_id) AND tm.team_id <> NEW.from_team_id
   WHERE m.id = NEW.match_id
     AND tm.role IN ('CAPITAN', 'SUBCAPITAN')
     AND tm.profile_id <> NEW.proposed_by;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notify_match_proposal: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_match_proposal
  AFTER INSERT ON public.match_proposals
  FOR EACH ROW WHEN (NEW.status = 'PENDIENTE')
  EXECUTE FUNCTION public.notify_match_proposal();

-- ── 2. Mensaje en el chat del partido ───────────────────────────────────────
-- Como mucho un aviso por minuto, persona y partido: en un chat en vivo la
-- gente manda varios mensajes cortos seguidos.
CREATE OR REPLACE FUNCTION public.notify_match_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_match_id uuid;
  v_team_a   uuid;
  v_team_b   uuid;
  v_mine     uuid;
  v_team     text;
BEGIN
  SELECT m.id, m.team_a_id, m.team_b_id INTO v_match_id, v_team_a, v_team_b
    FROM public.conversations c
    JOIN public.matches m ON m.id = c.match_id
   WHERE c.id = NEW.conversation_id AND c.type = 'MATCH_CHAT';
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT t.id, t.name INTO v_mine, v_team
    FROM public.team_members tm
    JOIN public.teams t ON t.id = tm.team_id
   WHERE tm.profile_id = NEW.sender_profile_id AND tm.team_id IN (v_team_a, v_team_b)
   ORDER BY (tm.team_id = NEW.sender_team_id) DESC NULLS LAST
   LIMIT 1;
  IF v_mine IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications (profile_id, type, title, body, data)
  SELECT tm.profile_id, 'MENSAJE_PARTIDO', v_team || ' te escribió por el partido',
         CASE WHEN length(NEW.content) > 80 THEN left(NEW.content, 77) || '...' ELSE NEW.content END,
         jsonb_build_object('match_id', v_match_id,
                            'url', 'tornear://match-detail?matchId=' || v_match_id)
    FROM public.team_members tm
   WHERE tm.team_id IN (v_team_a, v_team_b) AND tm.team_id <> v_mine
     AND tm.role IN ('CAPITAN', 'SUBCAPITAN', 'DIRECTOR_TECNICO')
     AND tm.profile_id <> NEW.sender_profile_id
     AND NOT EXISTS (
       SELECT 1 FROM public.notifications n
        WHERE n.profile_id = tm.profile_id AND n.type = 'MENSAJE_PARTIDO'
          AND n.data->>'match_id' = v_match_id::text
          AND n.created_at > now() - interval '1 minute');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notify_match_message: %', SQLERRM;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_match_message
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_match_message();

REVOKE ALL ON FUNCTION public.notify_match_proposal() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_match_message() FROM PUBLIC, anon, authenticated;
