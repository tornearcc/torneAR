-- ============================================================================
-- Torneos, tanda 2: denunciar un torneo o un jugador del plantel (Apple 1.2).
--
-- Dos tipos nuevos en content_reports, por la misma RPC y la misma cola de
-- moderación que el resto. Solo se denuncia lo que uno puede ver.
-- ============================================================================

alter type public.report_entity_type add value if not exists 'TOURNAMENT';
alter type public.report_entity_type add value if not exists 'TOURNAMENT_PLAYER';

CREATE OR REPLACE FUNCTION public.submit_content_report(p_entity_type report_entity_type, p_entity_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_me       uuid := public.current_profile_id();
  v_author   uuid;
  v_snapshot text;
  v_reason   text := btrim(coalesce(p_reason, ''));
  v_id       uuid;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHENTICATED: no hay sesión activa';
  END IF;

  IF char_length(v_reason) < 1 OR char_length(v_reason) > 500 THEN
    RAISE EXCEPTION 'INVALID_REASON: el motivo es obligatorio';
  END IF;

  -- Autor y texto se leen de la fila real. Si la entidad no existe, la
  -- denuncia se rechaza en vez de guardarse apuntando a la nada.
  CASE p_entity_type
    WHEN 'USER' THEN
      SELECT p.id, coalesce(p.full_name, '') || ' (@' || coalesce(p.username, '') || ')'
        INTO v_author, v_snapshot
      FROM public.profiles p WHERE p.id = p_entity_id;

    WHEN 'MESSAGE' THEN
      -- Además de existir, el denunciante tiene que ser parte de la
      -- conversación. Sin esto se podría llenar la cola con mensajes que
      -- nunca se vieron, probando uuid al azar.
      SELECT m.sender_profile_id, m.content INTO v_author, v_snapshot
      FROM public.messages m
      JOIN public.conversations c ON c.id = m.conversation_id
      WHERE m.id = p_entity_id
        AND (
          c.player_id = v_me
          OR EXISTS (
            SELECT 1 FROM public.team_members tm
            WHERE tm.team_id = c.team_id AND tm.profile_id = v_me
          )
        );

    WHEN 'MARKET_TEAM_POST' THEN
      SELECT tp.created_by, coalesce(tp.description, '(publicación sin descripción)')
        INTO v_author, v_snapshot
      FROM public.market_team_posts tp WHERE tp.id = p_entity_id;

    WHEN 'MARKET_PLAYER_POST' THEN
      SELECT pp.profile_id, coalesce(pp.description, '(publicación sin descripción)')
        INTO v_author, v_snapshot
      FROM public.market_player_posts pp WHERE pp.id = p_entity_id;

    WHEN 'TEAM' THEN
      -- Un equipo no tiene un autor único: el nombre y el escudo los puede
      -- haber puesto cualquiera de sus capitanes. Se deja el autor en NULL y
      -- moderación decide sobre el equipo, no sobre una persona.
      SELECT NULL::uuid, t.name INTO v_author, v_snapshot
      FROM public.teams t WHERE t.id = p_entity_id;

    WHEN 'MATCH' THEN
      SELECT NULL::uuid, 'Partido ' || coalesce(m.unique_code, p_entity_id::text)
        INTO v_author, v_snapshot
      FROM public.matches m WHERE m.id = p_entity_id;

    WHEN 'TOURNAMENT' THEN
      -- Autor: el dueño del torneo (cargó el nombre, la descripción, los
      -- sponsors). Solo torneos que el denunciante puede ver.
      SELECT t.owner_id, t.name || coalesce(' — ' || t.description, '')
        INTO v_author, v_snapshot
      FROM public.tournaments t
      WHERE t.id = p_entity_id AND public.can_view_tournament(t.id);

    WHEN 'TOURNAMENT_PLAYER' THEN
      -- Un nombre del plantel. Moderación ve el nombre entero (la app lo
      -- muestra con la inicial). Si no tiene cuenta, el autor es el torneo:
      -- queda en NULL y se decide sobre el nombre.
      SELECT p.profile_id, p.display_name || ' (' || tm.name || ', ' || t.name || ')'
        INTO v_author, v_snapshot
      FROM public.tournament_players p
      JOIN public.tournament_entries e ON e.id = p.entry_id
      JOIN public.teams tm ON tm.id = e.team_id
      JOIN public.tournaments t ON t.id = public.entry_tournament(p.entry_id)
      WHERE p.id = p_entity_id AND public.can_view_tournament(t.id);

    ELSE
      RAISE EXCEPTION 'UNSUPPORTED_ENTITY: tipo de entidad no soportado';
  END CASE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ENTITY_NOT_FOUND: el contenido denunciado no existe o no es visible para vos';
  END IF;

  IF v_author = v_me THEN
    RAISE EXCEPTION 'INVALID_TARGET: no podés denunciar tu propio contenido';
  END IF;

  INSERT INTO public.content_reports (
    reporter_id, reported_entity_type, reported_entity_id, reason,
    content_snapshot, reported_profile_id
  )
  VALUES (
    v_me, p_entity_type, p_entity_id, v_reason,
    -- Se recorta porque el texto de un mensaje no tiene el techo de 500 del
    -- motivo y la cola no necesita el mensaje entero para decidir.
    left(coalesce(v_snapshot, ''), 2000), v_author
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;
