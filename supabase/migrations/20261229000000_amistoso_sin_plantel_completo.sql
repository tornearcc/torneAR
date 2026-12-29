-- ============================================================
-- P3-64 — Un amistoso se juega sin plantel completo
-- ============================================================
-- · confirm_match_proposal: un amistoso se confirma con una persona por equipo y
--   sin composición mixta. Una propuesta AMISTOSO sobre un partido de RANKING lo
--   pasa a amistoso al aceptarla; al revés nunca.
-- · checkin_team / submit_team_checkin: en un amistoso alcanza con el capitán, el
--   subcapitán o el DT, o con una lista de un titular.
-- · sweep_stale_matches: el 3-0 automático en un amistoso sigue pidiendo el mínimo
--   de presentes; sin él, el partido se cancela.
-- · notify_match_proposal: avisa cuando la propuesta cambia el tipo.
-- Ranking y torneos no cambian. Vuelta atrás: las definiciones anteriores de estas
-- cinco funciones (create or replace, mismas firmas).
-- ============================================================

CREATE OR REPLACE FUNCTION public.confirm_match_proposal(p_proposal_id uuid, p_match_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_proposal    match_proposals%rowtype;
  v_match       matches%rowtype;
  v_rules       format_rules%rowtype;
  v_count_a     integer;
  v_count_b     integer;
  v_name_a      text;
  v_name_b      text;
  v_conflict    text;
  v_slots       integer;
  v_needed      integer;
  v_type        match_type;
BEGIN
  -- FOR UPDATE: bloquea la fila durante la transacción para serializar
  -- llamadas concurrentes sobre la misma propuesta.
  SELECT * INTO v_proposal
    FROM match_proposals
    WHERE id = p_proposal_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Propuesta no encontrada: %', p_proposal_id;
  END IF;

  IF v_proposal.status <> 'PENDIENTE' THEN
    RAISE EXCEPTION 'La propuesta ya no está pendiente (estado: %)', v_proposal.status;
  END IF;

  -- D7: la propuesta tiene que ser DE ESTE partido. `p_match_id` viene del
  -- cliente y gobierna tanto la autorización como el UPDATE de abajo.
  IF v_proposal.match_id <> p_match_id THEN
    RAISE EXCEPTION 'PROPOSAL_MATCH_MISMATCH: la propuesta no pertenece a este partido';
  END IF;

  SELECT * INTO v_match FROM matches WHERE id = p_match_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'MATCH_NOT_FOUND: partido % inexistente', p_match_id;
  END IF;

  -- D8: sólo se confirma lo que todavía está por jugarse. Sin esto, una
  -- propuesta que quedó PENDIENTE revivía un partido CANCELADO.
  IF v_match.status <> 'PENDIENTE' THEN
    RAISE EXCEPTION 'INVALID_MATCH_STATUS: el partido ya no está pendiente (estado: %)', v_match.status;
  END IF;

  -- Autorización: solo el equipo que NO propuso puede confirmar.
  -- ⚠️ El literal 'No autorizado' lo verifica 100-rls-security.spec.sql (P1-3).
  IF NOT EXISTS (
    SELECT 1 FROM team_members tm
    JOIN profiles p ON p.id = tm.profile_id
    WHERE tm.team_id IN (
      SELECT team_a_id FROM matches WHERE id = p_match_id
      UNION
      SELECT team_b_id FROM matches WHERE id = p_match_id
    )
    AND tm.team_id <> v_proposal.from_team_id
    AND p.auth_user_id = auth.uid()
    AND tm.role IN ('CAPITAN', 'SUBCAPITAN')
  ) THEN
    RAISE EXCEPTION 'No autorizado: solo el equipo receptor puede confirmar esta propuesta';
  END IF;

  -- ── P3-64: con qué reglas se juega ────────────────────────────────────────
  -- La propuesta puede pasar un partido de RANKING a AMISTOSO, y al aceptarla
  -- los dos capitanes quedan de acuerdo. Al revés no: `match_type` lo manda el
  -- cliente, y las reglas del ranking se controlan al desafiar.
  v_type := CASE WHEN v_match.match_type = 'AMISTOSO' THEN 'AMISTOSO'::match_type
                 ELSE coalesce(v_proposal.match_type, v_match.match_type) END;

  -- ── E1: cupo mínimo del formato acordado, para los DOS planteles ──────────
  SELECT * INTO v_rules FROM format_rules WHERE format = v_proposal.format;

  -- Sin reglas cargadas no se inventa un mínimo: se deja pasar, igual que hace
  -- apply_match_outcome cuando le falta un dato. El catálogo lo administra el
  -- equipo de torneAR, no el usuario, y bloquear acá por un hueco del catálogo
  -- sería castigar al capitán por algo que no puede resolver.
  IF FOUND THEN
    SELECT count(*) INTO v_count_a FROM team_members WHERE team_id = v_match.team_a_id;
    SELECT count(*) INTO v_count_b FROM team_members WHERE team_id = v_match.team_b_id;

    SELECT name INTO v_name_a FROM teams WHERE id = v_match.team_a_id;
    SELECT name INTO v_name_b FROM teams WHERE id = v_match.team_b_id;

    -- D-60: a cada plantel se le deja lugar para completar con invitados, que
    -- recién pueden sumarse con el partido confirmado (ver el encabezado).
    v_slots  := greatest(coalesce(
      (SELECT value FROM app_settings WHERE key = 'confirm_guest_slots'), 1)::integer, 0);
    -- P3-64: un amistoso se confirma con una persona por equipo.
    v_needed := CASE WHEN v_type = 'AMISTOSO' THEN 1
                     ELSE greatest(v_rules.min_players_to_start - v_slots, 1) END;

    IF v_count_a < v_needed THEN
      RAISE EXCEPTION
        'SQUAD_TOO_SMALL: % tiene % jugador(es) y para % necesita al menos % en el plantel (más % invitado(s) el día del partido)',
        v_name_a, v_count_a, v_proposal.format, v_needed, v_rules.min_players_to_start - v_needed;
    END IF;

    IF v_count_b < v_needed THEN
      RAISE EXCEPTION
        'SQUAD_TOO_SMALL: % tiene % jugador(es) y para % necesita al menos % en el plantel (más % invitado(s) el día del partido)',
        v_name_b, v_count_b, v_proposal.format, v_needed, v_rules.min_players_to_start - v_needed;
    END IF;
  END IF;

  -- ── F3: composición de los equipos MIXTO, con el formato acordado ─────────
  -- El propio es el equipo que confirma: el que NO hizo la propuesta.
  -- P3-64: en un amistoso no se exige.
  IF v_type = 'RANKING' THEN
  PERFORM public.assert_mixed_roster(
    CASE WHEN v_match.team_a_id = v_proposal.from_team_id
         THEN v_match.team_b_id ELSE v_match.team_a_id END,
    v_proposal.format, true);
  PERFORM public.assert_mixed_roster(v_proposal.from_team_id, v_proposal.format, false);
  END IF;

  -- ── D13: la fecha sigue siendo futura y la franja sigue libre ─────────────
  -- Entre el INSERT de la propuesta y este confirm pueden haber pasado días.
  -- La propuesta pudo nacer válida y estar vencida ahora, o el equipo pudo
  -- confirmar otro partido para esa misma hora en el medio.
  IF v_proposal.scheduled_at <= now() THEN
    RAISE EXCEPTION 'PROPOSAL_DATE_IN_PAST: la fecha de esta propuesta (%) ya pasó', v_proposal.scheduled_at;
  END IF;

  v_conflict := public.match_schedule_conflict(
    p_match_id,
    ARRAY[v_match.team_a_id, v_match.team_b_id],
    v_proposal.scheduled_at,
    v_proposal.duration_minutes
  );

  IF v_conflict IS NOT NULL THEN
    RAISE EXCEPTION 'TEAM_SCHEDULE_CONFLICT: % ya tiene un partido confirmado en ese horario', v_conflict;
  END IF;

  UPDATE match_proposals SET status = 'ACEPTADA' WHERE id = p_proposal_id;

  UPDATE matches SET
    status           = 'CONFIRMADO',
    match_type       = v_type,
    scheduled_at     = v_proposal.scheduled_at,
    format           = v_proposal.format,
    duration_minutes = v_proposal.duration_minutes,
    location         = v_proposal.location,
    venue_id         = v_proposal.venue_id,
    signal_amount    = v_proposal.signal_amount,
    total_cost       = v_proposal.total_cost
  WHERE id = p_match_id;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.checkin_team(p_match_id uuid, p_team_id uuid, p_lat numeric DEFAULT NULL::numeric, p_lng numeric DEFAULT NULL::numeric)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_match       matches%rowtype;
  v_profile_id  uuid;
  v_venue       venues%rowtype;
  v_distance_m  numeric;
  v_radius_m    numeric;
  v_checked_in  integer;
  v_min_players integer;
  v_sealed_at   timestamptz;
  v_just_sealed boolean := false;
  v_comp        jsonb;
  v_comp_ok     boolean := true;
  v_staff_seals boolean := false;
BEGIN
  SELECT * INTO v_match FROM matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'MATCH_NOT_FOUND: partido % inexistente', p_match_id;
  END IF;

  SELECT id INTO v_profile_id FROM profiles WHERE auth_user_id = auth.uid();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND: perfil no encontrado para el usuario actual';
  END IF;

  -- ÍTEM 4 (heredado de 20260328150331): el caller tiene que ser miembro del
  -- equipo por el que hace check-in — o invitado ya registrado en este partido
  -- para ese equipo (join_match_as_guest). El literal 'No autorizado' lo
  -- verifica 100-rls-security.spec.sql (P1-4): no cambiar el texto ni adelantar
  -- esta guarda sin tocar el test.
  IF NOT EXISTS (
    SELECT 1 FROM team_members
    WHERE team_id = p_team_id AND profile_id = v_profile_id
  ) AND NOT EXISTS (
    SELECT 1 FROM match_participants
    WHERE match_id = p_match_id AND team_id = p_team_id
      AND profile_id = v_profile_id AND is_guest
  ) THEN
    RAISE EXCEPTION 'No autorizado: no sos miembro del equipo que intentás hacer check-in';
  END IF;

  IF v_match.team_a_id <> p_team_id AND v_match.team_b_id <> p_team_id THEN
    RAISE EXCEPTION 'TEAM_NOT_IN_MATCH: el equipo no participa en este partido';
  END IF;

  -- D9: sin esta guarda, un check-in sobre un partido PENDIENTE dejaba el sello
  -- puesto y lo pre-confirmaba; y sobre un FINALIZADO/CANCELADO era ruido puro.
  IF v_match.status NOT IN ('CONFIRMADO', 'EN_VIVO') THEN
    RAISE EXCEPTION 'INVALID_MATCH_STATUS: el check-in sólo corre con el partido CONFIRMADO o EN_VIVO (estado: %)', v_match.status;
  END IF;

  -- P1-3: fuera de la ventana horaria no hay check-in (ver el encabezado).
  PERFORM public.assert_checkin_window(v_match.scheduled_at);

  -- Geofence. Radio configurable desde app_settings; error con prefijo estable.
  --
  -- `p_lat`/`p_lng` viven sólo dentro de este bloque: se usan para medir y se
  -- descartan al terminar la llamada. Lo único que sobrevive es la distancia
  -- redondeada que registra log_checkin_distance.
  IF v_match.venue_id IS NOT NULL THEN
    SELECT * INTO v_venue FROM venues WHERE id = v_match.venue_id;

    IF FOUND AND v_venue.lat IS NOT NULL AND v_venue.lng IS NOT NULL THEN
      IF p_lat IS NULL OR p_lng IS NULL THEN
        RAISE EXCEPTION 'LOCATION_REQUIRED: el check-in de este partido requiere tu ubicación';
      END IF;

      v_radius_m := public.checkin_geofence_radius_m();

      v_distance_m := 2 * 6371000 * asin(sqrt(
        pow(sin(radians((p_lat - v_venue.lat) / 2)), 2) +
        cos(radians(v_venue.lat)) * cos(radians(p_lat)) *
        pow(sin(radians((p_lng - v_venue.lng) / 2)), 2)
      ));

      IF v_distance_m > v_radius_m THEN
        RAISE EXCEPTION 'GEOFENCE_FAILED: estás a %m de la cancha, el máximo es %m',
          round(v_distance_m), round(v_radius_m);
      END IF;

      -- D2: pasó el geofence. Se registra la distancia real medida.
      PERFORM public.log_checkin_distance(
        p_match_id, p_team_id, v_profile_id, v_venue.id,
        v_distance_m, v_radius_m, 'checkin_team'
      );
    END IF;
  END IF;

  -- ── Hecho 1: MI llegada ───────────────────────────────────────────────────
  -- Esto siempre pasa, para cualquier miembro. Es el registro individual, y es
  -- lo que la evidencia de un WO necesita: quién estuvo y a qué hora.
  --
  -- Riesgo 01: la evidencia del WO es «quién y cuándo». El «dónde» ya lo
  -- garantiza el geofence de arriba —si la fila existe, el jugador pasó la
  -- validación— así que guardar además la coordenada no agregaba prueba, sólo
  -- un dato personal de más.
  INSERT INTO match_participants
    (match_id, profile_id, team_id, is_result_loader, did_checkin, checkin_at)
  VALUES
    (p_match_id, v_profile_id, p_team_id, true, true, now())
  ON CONFLICT (match_id, profile_id)
  DO UPDATE SET
    did_checkin      = true,
    checkin_at       = now(),
    is_result_loader = true;

  -- ── Hecho 2: ¿se presentó el EQUIPO? ─────────────────────────────────────
  SELECT count(*) INTO v_checked_in
  FROM match_participants
  WHERE match_id = p_match_id AND team_id = p_team_id AND did_checkin;

  v_min_players := public.checkin_min_players(v_match.format);

  -- F3: en un equipo MIXTO, los presentes además tienen que cumplir la
  -- composición para sellar. El check-in individual se registra igual (Hecho
  -- 1): sin sello, el equipo no está presentado y el WO automático lo trata
  -- como a cualquier equipo que no llegó.
  IF v_match.match_type <> 'AMISTOSO' AND public.mixed_composition_applies(p_team_id) THEN
    v_comp := public.mixed_composition_eval(
      ARRAY(SELECT profile_id FROM match_participants
             WHERE match_id = p_match_id AND team_id = p_team_id AND did_checkin),
      v_match.format);
    v_comp_ok := (v_comp->>'ok')::boolean;
  END IF;

  -- P3-64: en un amistoso alcanza con que llegue el capitán, el subcapitán o el
  -- DT. Si el que llega es un jugador, sigue contando el mínimo.
  v_staff_seals := v_match.match_type = 'AMISTOSO' AND EXISTS (
    SELECT 1 FROM team_members
    WHERE team_id = p_team_id AND profile_id = v_profile_id
      AND role IN ('CAPITAN', 'SUBCAPITAN', 'DIRECTOR_TECNICO'));

  v_sealed_at := CASE WHEN v_match.team_a_id = p_team_id
                      THEN v_match.checkin_team_a_at
                      ELSE v_match.checkin_team_b_at END;

  -- Sólo se sella una vez: si el capitán ya presentó la lista por
  -- submit_team_checkin, el timestamp original manda. Re-sellar movería la hora
  -- de llegada del equipo hacia adelante y falsearía la evidencia del WO.
  IF v_sealed_at IS NULL AND v_comp_ok AND (v_checked_in >= v_min_players OR v_staff_seals) THEN
    IF v_match.team_a_id = p_team_id THEN
      UPDATE matches SET checkin_team_a_at = now() WHERE id = p_match_id;
    ELSE
      UPDATE matches SET checkin_team_b_at = now() WHERE id = p_match_id;
    END IF;
    v_just_sealed := true;
  END IF;

  -- Ambos equipos presentes → EN_VIVO.
  SELECT * INTO v_match FROM matches WHERE id = p_match_id;
  IF v_match.checkin_team_a_at IS NOT NULL
     AND v_match.checkin_team_b_at IS NOT NULL
     AND v_match.status = 'CONFIRMADO'
  THEN
    UPDATE matches SET status = 'EN_VIVO', started_at = now() WHERE id = p_match_id;
    v_match.status := 'EN_VIVO';
  END IF;

  RETURN json_build_object(
    'matchId',          p_match_id,
    'teamId',           p_team_id,
    'checkedInPlayers', v_checked_in,
    'minPlayers',       v_min_players,
    'teamSealed',       (v_sealed_at IS NOT NULL OR v_just_sealed),
    'justSealed',       v_just_sealed,
    'matchStatus',      v_match.status,
    -- F3. compositionMissing es NULL cuando la regla no aplica al equipo.
    'compositionOk',      v_comp_ok,
    'compositionMissing', CASE WHEN v_comp IS NULL THEN NULL ELSE jsonb_build_object(
                            'male',   (v_comp->>'missingMale')::int,
                            'female', (v_comp->>'missingFemale')::int,
                            'total',  (v_comp->>'missingTotal')::int) END
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.submit_team_checkin(p_match_id uuid, p_team_id uuid, p_players jsonb, p_lat numeric DEFAULT NULL::numeric, p_lng numeric DEFAULT NULL::numeric)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_match       matches%rowtype;
  v_rules       format_rules%rowtype;
  v_caller_id   uuid;
  v_venue       venues%rowtype;
  v_distance_m  numeric;
  v_radius_m    numeric;
  v_total       integer;
  v_starters    integer;
  v_distinct    integer;
  v_invalid     integer;
  v_outsiders   text;
  v_comp        jsonb;
BEGIN
  -- 1. Lock del match
  SELECT * INTO v_match FROM matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'MATCH_NOT_FOUND: partido % inexistente', p_match_id;
  END IF;

  IF p_team_id <> v_match.team_a_id AND p_team_id <> v_match.team_b_id THEN
    RAISE EXCEPTION 'TEAM_NOT_IN_MATCH: el equipo no juega este partido';
  END IF;

  -- 2. Estado y formato
  IF v_match.status <> 'CONFIRMADO' THEN
    RAISE EXCEPTION 'INVALID_MATCH_STATUS: la lista sólo se presenta con el partido CONFIRMADO (estado: %)', v_match.status;
  END IF;
  IF v_match.format IS NULL THEN
    RAISE EXCEPTION 'FORMAT_NOT_SET: el partido no tiene formato definido';
  END IF;

  -- 3. Autorización: CUERPO TÉCNICO del equipo (R6).
  -- Presentar la lista es un acto del banco de suplentes, no de la conducción
  -- del club: el DT arma el equipo que juega. El código de error se mantiene
  -- (`NOT_TEAM_ADMIN`) porque el cliente lo mapea por prefijo.
  SELECT id INTO v_caller_id FROM profiles WHERE auth_user_id = auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND: perfil no encontrado para el usuario actual';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM team_members
    WHERE team_id = p_team_id AND profile_id = v_caller_id
      AND role IN ('CAPITAN', 'SUBCAPITAN', 'DIRECTOR_TECNICO')
  ) THEN
    RAISE EXCEPTION 'NOT_TEAM_ADMIN: sólo el capitán, el subcapitán o el DT puede presentar la lista';
  END IF;

  -- 4. Payload bien formado
  IF p_players IS NULL OR jsonb_typeof(p_players) <> 'array' OR jsonb_array_length(p_players) = 0 THEN
    RAISE EXCEPTION 'INVALID_PAYLOAD: p_players debe ser un array JSON no vacío';
  END IF;

  SELECT count(*),
         count(*) FILTER (WHERE e->>'lineup_role' = 'TITULAR'),
         count(DISTINCT e->>'profile_id'),
         count(*) FILTER (
           WHERE (e->>'profile_id') IS NULL
              OR NOT (e->>'profile_id' ~ '^[0-9a-fA-F-]{36}$')
              OR (e->>'lineup_role') IS NULL
              OR (e->>'lineup_role') NOT IN ('TITULAR', 'SUPLENTE')
         )
    INTO v_total, v_starters, v_distinct, v_invalid
  FROM jsonb_array_elements(p_players) e;

  IF v_invalid > 0 THEN
    RAISE EXCEPTION 'INVALID_PAYLOAD: cada entrada necesita profile_id (uuid) y lineup_role TITULAR|SUPLENTE';
  END IF;
  IF v_distinct <> v_total THEN
    RAISE EXCEPTION 'DUPLICATE_PLAYER: hay jugadores repetidos en la lista';
  END IF;

  -- 5. Cupos contra el catálogo
  SELECT * INTO v_rules FROM format_rules WHERE format = v_match.format;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'FORMAT_RULES_MISSING: no hay reglas cargadas para %', v_match.format;
  END IF;

  -- P3-64: en un amistoso alcanza con un titular.
  IF v_match.match_type = 'AMISTOSO' THEN
    v_rules.min_players_to_start := 1;
  END IF;

  IF v_starters < v_rules.min_players_to_start THEN
    RAISE EXCEPTION 'MIN_STARTERS_NOT_MET: % necesita al menos % titulares (recibidos: %)',
      v_match.format, v_rules.min_players_to_start, v_starters;
  END IF;
  IF v_starters > v_rules.players_on_field THEN
    RAISE EXCEPTION 'TOO_MANY_STARTERS: % admite % titulares en cancha (recibidos: %)',
      v_match.format, v_rules.players_on_field, v_starters;
  END IF;
  IF v_total > v_rules.max_squad_size THEN
    RAISE EXCEPTION 'SQUAD_LIMIT_EXCEEDED: % admite % convocados como máximo (recibidos: %)',
      v_match.format, v_rules.max_squad_size, v_total;
  END IF;

  -- 6. Pertenencia: miembro del equipo o invitado ya registrado en el match
  SELECT string_agg(e->>'profile_id', ', ') INTO v_outsiders
  FROM jsonb_array_elements(p_players) e
  WHERE NOT EXISTS (
          SELECT 1 FROM team_members tm
          WHERE tm.team_id = p_team_id AND tm.profile_id = (e->>'profile_id')::uuid
        )
    AND NOT EXISTS (
          SELECT 1 FROM match_participants mp
          WHERE mp.match_id = p_match_id AND mp.team_id = p_team_id
            AND mp.profile_id = (e->>'profile_id')::uuid AND mp.is_guest
        );
  IF v_outsiders IS NOT NULL THEN
    RAISE EXCEPTION 'PLAYER_NOT_IN_TEAM: no son miembros ni invitados del equipo: %', v_outsiders;
  END IF;

  -- 6b. F3: en un equipo MIXTO, los TITULARES cumplen la composición.
  -- Los suplentes no cuentan: la regla es sobre quién está en la cancha.
  IF v_match.match_type <> 'AMISTOSO' AND public.mixed_composition_applies(p_team_id) THEN
    v_comp := public.mixed_composition_eval(
      ARRAY(SELECT (e->>'profile_id')::uuid
              FROM jsonb_array_elements(p_players) e
             WHERE e->>'lineup_role' = 'TITULAR'),
      v_match.format);

    IF NOT (v_comp->>'ok')::boolean THEN
      RAISE EXCEPTION 'MIXED_COMPOSITION: los titulares no cumplen la composición mínima de un equipo mixto: %',
        public.mixed_composition_missing_text(v_comp);
    END IF;
  END IF;

  -- 6c. P1-3: fuera de la ventana horaria no se presenta la lista.
  PERFORM public.assert_checkin_window(v_match.scheduled_at);

  -- 7. Geofence — la ubicación es obligatoria si hay cancha del catálogo.
  -- Igual que en checkin_team: se mide y se descarta.
  IF v_match.venue_id IS NOT NULL THEN
    SELECT * INTO v_venue FROM venues WHERE id = v_match.venue_id;

    IF FOUND AND v_venue.lat IS NOT NULL AND v_venue.lng IS NOT NULL THEN
      IF p_lat IS NULL OR p_lng IS NULL THEN
        RAISE EXCEPTION 'LOCATION_REQUIRED: presentar la lista en este partido requiere tu ubicación';
      END IF;

      v_radius_m := public.checkin_geofence_radius_m();

      v_distance_m := 2 * 6371000 * asin(sqrt(
        pow(sin(radians((p_lat - v_venue.lat) / 2)), 2) +
        cos(radians(v_venue.lat)) * cos(radians(p_lat)) *
        pow(sin(radians((p_lng - v_venue.lng) / 2)), 2)
      ));

      IF v_distance_m > v_radius_m THEN
        RAISE EXCEPTION 'GEOFENCE_FAILED: estás a %m de la cancha, el máximo es %m',
          round(v_distance_m), round(v_radius_m);
      END IF;

      -- D2: pasó el geofence. Se registra la distancia real medida.
      PERFORM public.log_checkin_distance(
        p_match_id, p_team_id, v_caller_id, v_venue.id,
        v_distance_m, v_radius_m, 'submit_team_checkin'
      );
    END IF;
  END IF;

  -- Reemplazo atómico de la lista del equipo
  DELETE FROM match_participants
  WHERE match_id = p_match_id AND team_id = p_team_id
    AND profile_id NOT IN (
      SELECT (e->>'profile_id')::uuid FROM jsonb_array_elements(p_players) e
    );

  INSERT INTO match_participants (match_id, profile_id, team_id, lineup_role)
  SELECT p_match_id, (e->>'profile_id')::uuid, p_team_id, (e->>'lineup_role')::lineup_role
  FROM jsonb_array_elements(p_players) e
  ON CONFLICT (match_id, profile_id) DO UPDATE SET
    team_id     = EXCLUDED.team_id,
    lineup_role = EXCLUDED.lineup_role;

  -- El caller que presenta la lista jugando queda con presencia marcada y
  -- habilitado a cargar el resultado. Un DT que no se convoca a sí mismo no
  -- matchea este UPDATE (no tiene fila en match_participants) — y no lo
  -- necesita: la policy de match_results ahora lo habilita por rol.
  UPDATE match_participants SET
    did_checkin      = true,
    checkin_at       = now(),
    is_result_loader = true
  WHERE match_id = p_match_id AND profile_id = v_caller_id AND team_id = p_team_id;

  IF v_match.team_a_id = p_team_id THEN
    UPDATE matches SET checkin_team_a_at = now() WHERE id = p_match_id;
  ELSE
    UPDATE matches SET checkin_team_b_at = now() WHERE id = p_match_id;
  END IF;

  SELECT * INTO v_match FROM matches WHERE id = p_match_id;
  IF v_match.checkin_team_a_at IS NOT NULL
     AND v_match.checkin_team_b_at IS NOT NULL
     AND v_match.status = 'CONFIRMADO'
  THEN
    UPDATE matches SET status = 'EN_VIVO', started_at = now() WHERE id = p_match_id;
    v_match.status := 'EN_VIVO';
  END IF;

  RETURN json_build_object(
    'matchId',     p_match_id,
    'teamId',      p_team_id,
    'format',      v_match.format,
    'starters',    v_starters,
    'substitutes', v_total - v_starters,
    'total',       v_total,
    'matchStatus', v_match.status
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.sweep_stale_matches()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pending_days    numeric := coalesce((select value from app_settings where key = 'sweep_pending_no_date_days'), 14);
  v_untouched_days  numeric := coalesce((select value from app_settings where key = 'sweep_pending_untouched_days'), 7);
  v_confirmed_hours numeric := coalesce((select value from app_settings where key = 'sweep_confirmed_grace_hours'), 4);
  v_live_hours      numeric := coalesce((select value from app_settings where key = 'sweep_live_timeout_hours'), 24);
  v_challenge_days  numeric := coalesce((select value from app_settings where key = 'sweep_challenge_expiry_days'), 14);

  v_pending_cancelled int := 0;
  v_noshow_cancelled  int := 0;
  v_auto_wo           int := 0;
  v_live_cancelled    int := 0;
  v_live_disputed     int := 0;
  v_challenges_expired int := 0;

  r record;
  v_winner_team_id uuid;
  v_loser_team_id  uuid;
  v_submitter      uuid;
  v_winner_name    text;
  v_loser_name     text;
  v_present        int;
begin
  -- ═══════════════════════════════════════════════════════════
  -- 1. PENDIENTE que nunca se coordinó → CANCELADO
  -- ═══════════════════════════════════════════════════════════
  -- `coalesce(scheduled_at, created_at)` cubre las dos formas del zombi: el
  -- partido creado por accept_challenge que nunca recibió propuesta (fecha
  -- NULL) y el que tuvo una propuesta cuya fecha ya pasó sin confirmarse.
  -- P3-62: si además nadie propuso ni escribió nada, alcanza con
  -- `sweep_pending_untouched_days`.
  -- Una propuesta sin responder con fecha futura frena el cierre: el rival
  -- todavía puede aceptarla.
  for r in
    select m.id, m.team_a_id, m.team_b_id,
           coalesce(m.scheduled_at, m.created_at) >= now() - (v_pending_days || ' days')::interval as sin_tocar
    from matches m
    where m.status = 'PENDIENTE' and m.tournament_id is null
      and not exists (select 1 from match_proposals mp
                       where mp.match_id = m.id and mp.status = 'PENDIENTE' and mp.scheduled_at > now())
      and (
        coalesce(m.scheduled_at, m.created_at) < now() - (v_pending_days || ' days')::interval
        or (
          m.scheduled_at is null
          and m.created_at < now() - (v_untouched_days || ' days')::interval
          and not exists (select 1 from match_proposals mp where mp.match_id = m.id)
          and not exists (select 1 from conversations c join messages g on g.conversation_id = c.id
                           where c.match_id = m.id)
        )
      )
  loop
    update matches set status = 'CANCELADO' where id = r.id;

    -- CANCELADO no dispara notify_match_status_change (ese trigger sólo cubre
    -- CONFIRMADO/FINALIZADO/EN_DISPUTA), así que el aviso se inserta acá.
    insert into notifications (profile_id, type, title, body, data, is_read)
    select tm.profile_id,
           'PARTIDO_CANCELADO',
           'Partido cancelado automáticamente',
           case when r.sin_tocar
                then 'Pasaron ' || v_untouched_days::int || ' días y nadie propuso fecha ni escribió, así que el partido se canceló solo. '
                     || 'En el Mercado, «Buscan rival» muestra equipos que quieren jugar.'
                else 'Un partido quedó sin coordinar durante ' || v_pending_days::int
                     || ' días y se canceló solo. Podés volver a desafiar cuando quieras.' end,
           jsonb_build_object('match_id', r.id, 'reason', 'PENDIENTE_SIN_COORDINAR'),
           false
    from team_members tm
    where tm.team_id in (r.team_a_id, r.team_b_id);

    v_pending_cancelled := v_pending_cancelled + 1;
  end loop;

  -- ═══════════════════════════════════════════════════════════
  -- 2. CONFIRMADO con la gracia vencida
  -- ═══════════════════════════════════════════════════════════
  for r in
    select m.id, m.team_a_id, m.team_b_id, m.checkin_team_a_at, m.checkin_team_b_at,
           m.match_type, m.format
    from matches m
    where m.status = 'CONFIRMADO' and m.tournament_id is null
      and m.scheduled_at is not null
      and m.scheduled_at < now() - (v_confirmed_hours || ' hours')::interval
      -- Nunca pisar un reclamo que un admin todavía está evaluando.
      and not exists (
        select 1 from wo_claims wc
        where wc.match_id = m.id and wc.status = 'PENDIENTE_REVISION'
      )
  loop
    if r.checkin_team_a_at is null and r.checkin_team_b_at is null then
      -- ── Nadie se presentó ────────────────────────────────────────────────
      -- Sin check-in de ninguno de los dos, claim_wo era inalcanzable para
      -- ambos: éste era el agujero exacto de D4. No se penaliza Fair Play (no
      -- hay cancellation_request tardía de por medio): el objetivo es cerrar
      -- el ciclo y liberar a los convocados, no repartir culpas sin evidencia.
      update matches set status = 'CANCELADO' where id = r.id;

      insert into notifications (profile_id, type, title, body, data, is_read)
      select tm.profile_id,
             'PARTIDO_CANCELADO',
             'Partido cancelado por ausencia',
             'Ningún equipo registró check-in y el partido se cerró automáticamente.',
             jsonb_build_object('match_id', r.id, 'reason', 'SIN_CHECKIN_DE_NINGUNO'),
             false
      from team_members tm
      where tm.team_id in (r.team_a_id, r.team_b_id);

      v_noshow_cancelled := v_noshow_cancelled + 1;

    elsif r.checkin_team_a_at is not null and r.checkin_team_b_at is null then
      v_winner_team_id := r.team_a_id;
      v_loser_team_id  := r.team_b_id;
    elsif r.checkin_team_b_at is not null and r.checkin_team_a_at is null then
      v_winner_team_id := r.team_b_id;
      v_loser_team_id  := r.team_a_id;
    else
      -- Los dos con check-in: el partido debería haber pasado a EN_VIVO solo.
      -- Estado inconsistente; se deja para inspección manual antes que
      -- inventar un ganador.
      v_winner_team_id := null;
      v_loser_team_id  := null;
    end if;

    -- P3-64: a un amistoso lo presenta una sola persona. Para dar un 3-0 en
    -- automático se sigue pidiendo el mínimo de siempre; sin él, se cancela y
    -- ninguno de los dos pierde.
    if v_winner_team_id is not null and r.match_type = 'AMISTOSO' then
      select count(*) into v_present
        from match_participants mp
       where mp.match_id = r.id and mp.team_id = v_winner_team_id
         and (mp.did_checkin or mp.lineup_role = 'TITULAR');

      if v_present < public.checkin_min_players(r.format) then
        update matches set status = 'CANCELADO' where id = r.id;

        insert into notifications (profile_id, type, title, body, data, is_read)
        select tm.profile_id,
               'PARTIDO_CANCELADO',
               'Amistoso cancelado',
               'Uno de los dos equipos no marcó su llegada, así que el amistoso se cerró solo. No cuenta para ninguno.',
               jsonb_build_object('match_id', r.id, 'reason', 'AMISTOSO_SIN_RIVAL'),
               false
        from team_members tm
        where tm.team_id in (r.team_a_id, r.team_b_id);

        v_noshow_cancelled := v_noshow_cancelled + 1;
        v_winner_team_id := null;
        v_loser_team_id  := null;
      end if;
    end if;

    if v_winner_team_id is not null then
      -- ── WO automático por no presentación ────────────────────────────────
      -- `submitted_by` es NOT NULL: se usa el perfil que efectivamente hizo el
      -- check-in del equipo presente. Es el equivalente automático de lo que
      -- resolve_wo_claim guarda como `claimed_by`.
      select mp.profile_id into v_submitter
      from match_participants mp
      where mp.match_id = r.id
        and mp.team_id = v_winner_team_id
        and mp.did_checkin = true
      order by mp.is_result_loader desc, mp.checkin_at asc
      limit 1;

      if v_submitter is not null then
        -- El 3-0 no lo necesita apply_match_outcome (para WO_* lo hardcodea),
        -- pero sí la pantalla de detalle y el historial: sin esta fila el
        -- partido se ve sin marcador. Mismo criterio que resolve_wo_claim.
        insert into match_results (match_id, team_id, submitted_by, goals_scored, goals_against)
        values (r.id, v_winner_team_id, v_submitter, 3, 0)
        on conflict (match_id, team_id) do nothing;
      end if;

      -- ⚠️ El `::match_status` NO es decorativo. Un literal suelto
      -- (`set status = 'WO_A'`) se castea implícitamente al tipo de la columna,
      -- pero dentro de un CASE las dos ramas se resuelven a `text` y Postgres
      -- deja de coercionar: sin el cast, esto aborta con 42804 y —al cortar la
      -- función entera— el barrido deja de procesar TAMBIÉN las ramas de
      -- PENDIENTE y EN_VIVO. Venía así desde 20260728181000 (D3/D4) y lo
      -- destapó la primera corrida real de 300-sweep-stale-matches.spec.sql.
      update matches
        set status = (case when v_winner_team_id = r.team_a_id then 'WO_A' else 'WO_B' end)::match_status
        where id = r.id;

      select name into v_winner_name from teams where id = v_winner_team_id;
      select name into v_loser_name  from teams where id = v_loser_team_id;

      insert into notifications (profile_id, type, title, body, data, is_read)
      select tm.profile_id,
             'WO_AUTOMATICO',
             '🏆 Ganaste por no presentación',
             coalesce(v_loser_name, 'El rival') || ' no registró check-in y el partido se te dio 3-0.',
             jsonb_build_object('match_id', r.id, 'reason', 'NO_PRESENTACION'),
             false
      from team_members tm
      where tm.team_id = v_winner_team_id;

      insert into notifications (profile_id, type, title, body, data, is_read)
      select tm.profile_id,
             'WO_AUTOMATICO',
             '⚠️ Partido perdido por no presentación',
             'Tu equipo no registró check-in y ' || coalesce(v_winner_name, 'el rival')
               || ' ganó 3-0. Esto impacta en tu Fair Play.',
             jsonb_build_object('match_id', r.id, 'reason', 'NO_PRESENTACION'),
             false
      from team_members tm
      where tm.team_id = v_loser_team_id;

      v_auto_wo := v_auto_wo + 1;
      v_winner_team_id := null;
      v_loser_team_id  := null;
    end if;
  end loop;

  -- ═══════════════════════════════════════════════════════════
  -- 3. EN_VIVO que nunca se cerró
  -- ═══════════════════════════════════════════════════════════
  for r in
    select m.id, m.team_a_id, m.team_b_id,
           (select count(*) from match_results mr where mr.match_id = m.id) as result_count
    from matches m
    where m.status = 'EN_VIVO' and m.tournament_id is null
      and coalesce(m.started_at, m.scheduled_at) is not null
      and coalesce(m.started_at, m.scheduled_at) < now() - (v_live_hours || ' hours')::interval
  loop
    if r.result_count = 0 then
      -- Ver decisión (a) del encabezado: sin resultados, EN_DISPUTA sería
      -- irresoluble por construcción.
      update matches set status = 'CANCELADO' where id = r.id;

      insert into notifications (profile_id, type, title, body, data, is_read)
      select tm.profile_id,
             'PARTIDO_CANCELADO',
             'Partido cerrado sin resultado',
             'Pasaron ' || v_live_hours::int || ' horas y ningún equipo cargó el resultado, '
               || 'así que el partido se cerró sin computar.',
             jsonb_build_object('match_id', r.id, 'reason', 'EN_VIVO_SIN_RESULTADO'),
             false
      from team_members tm
      where tm.team_id in (r.team_a_id, r.team_b_id);

      v_live_cancelled := v_live_cancelled + 1;
    else
      -- Un solo resultado cargado: se fuerza la instancia de disputa para que
      -- voten los que hicieron check-in. El trigger notify_match_status_change
      -- ya avisa el paso a EN_DISPUTA, así que acá no se inserta nada.
      update matches set status = 'EN_DISPUTA' where id = r.id;
      v_live_disputed := v_live_disputed + 1;
    end if;
  end loop;

  -- ═══════════════════════════════════════════════════════════
  -- 4. Desafíos ENVIADA sin respuesta (E8; P3-37 del 11/12/2026)
  -- ═══════════════════════════════════════════════════════════
  -- Idempotente por la misma razón que las ramas de arriba: la fila sale de
  -- 'ENVIADA' y deja de matchear este WHERE. Al salir, también libera el índice
  -- único parcial `uq_challenges_active_pair` y los dos equipos vuelven a
  -- poder desafiarse.
  --
  -- P3-37: el plazo bajó de 14 a 3 días (app_settings) y los avisos van UNO
  -- POR PERSONA con todos sus desafíos vencidos en esa corrida. Antes salía uno
  -- por desafío: el 10/12 un capitán recibió 5 «Tu desafío venció» seguidos.
  -- `challenge_id` sigue siendo el primero (compatibilidad); `challenge_ids`
  -- trae todos.
  with exp as (
    update challenges c
       set status = 'RECHAZADA', updated_at = now()
     where c.status = 'ENVIADA'
       and c.created_at < now() - (v_challenge_days || ' days')::interval
    returning c.id, c.from_team_id, c.to_team_id
  ),
  -- Al que desafió: sus desafíos se cayeron y puede probar con otros.
  aviso_desafiante as (
    insert into notifications (profile_id, type, title, body, data, is_read)
    select g.profile_id,
           'DESAFIO_RECHAZADO',
           case when g.n = 1 then '⌛ Tu desafío venció'
                else '⌛ Vencieron ' || g.n || ' desafíos tuyos' end,
           case when g.n = 1
                then g.nombres[1] || ' no respondió en ' || v_challenge_days::int
                     || ' días, así que el desafío se cerró solo. Ya podés desafiar a otro equipo.'
                else public.lista_nombres(g.nombres) || ' no respondieron en ' || v_challenge_days::int
                     || ' días, así que los desafíos se cerraron solos. Probá con otros equipos de tu zona.'
           end,
           jsonb_build_object('challenge_id', g.ids[1], 'challenge_ids', to_jsonb(g.ids),
                              'reason', 'SIN_RESPUESTA'),
           false
      from (
        select tm.profile_id,
               count(*)::int                                                  as n,
               array_agg(e.id order by e.id)                                  as ids,
               array_agg(coalesce(tt.name, 'El equipo rival') order by e.id)  as nombres
          from exp e
          join team_members tm on tm.team_id = e.from_team_id
                              and tm.role in ('CAPITAN', 'SUBCAPITAN')
          left join teams tt on tt.id = e.to_team_id
         group by tm.profile_id
      ) g
    returning 1
  ),
  -- Al que no respondió: que se entere de que dejó vencer lo suyo.
  aviso_desafiado as (
    insert into notifications (profile_id, type, title, body, data, is_read)
    select g.profile_id,
           'DESAFIO_RECHAZADO',
           case when g.n = 1 then '⌛ Desafío vencido'
                else '⌛ Vencieron ' || g.n || ' desafíos' end,
           case when g.n = 1
                then 'El desafío de ' || g.nombres[1] || ' venció sin respuesta.'
                else 'Los desafíos de ' || public.lista_nombres(g.nombres) || ' vencieron sin respuesta.'
           end,
           jsonb_build_object('challenge_id', g.ids[1], 'challenge_ids', to_jsonb(g.ids),
                              'reason', 'SIN_RESPUESTA'),
           false
      from (
        select tm.profile_id,
               count(*)::int                                                as n,
               array_agg(e.id order by e.id)                                as ids,
               array_agg(coalesce(ft.name, 'otro equipo') order by e.id)    as nombres
          from exp e
          join team_members tm on tm.team_id = e.to_team_id
                              and tm.role in ('CAPITAN', 'SUBCAPITAN')
          left join teams ft on ft.id = e.from_team_id
         group by tm.profile_id
      ) g
    returning 1
  )
  select count(*) into v_challenges_expired from exp;

  return jsonb_build_object(
    'pendingCancelled',  v_pending_cancelled,
    'noShowCancelled',   v_noshow_cancelled,
    'autoWo',            v_auto_wo,
    'liveCancelled',     v_live_cancelled,
    'liveDisputed',      v_live_disputed,
    'challengesExpired', v_challenges_expired,
    'ranAt',             now()
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_match_proposal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_team  text;
  v_local timestamp := NEW.scheduled_at AT TIME ZONE 'America/Argentina/Buenos_Aires';
BEGIN
  SELECT t.name INTO v_team FROM public.teams t WHERE t.id = NEW.from_team_id;

  INSERT INTO public.notifications (profile_id, type, title, body, data)
  SELECT tm.profile_id, 'PROPUESTA_PARTIDO',
         -- P3-64: aceptar esta propuesta cambia el tipo de partido; se avisa acá
         -- porque las versiones viejas de la app no lo muestran.
         coalesce(v_team, 'Tu rival') || CASE
           WHEN NEW.match_type = 'AMISTOSO' AND m.match_type = 'RANKING'
             THEN ' te propuso jugarlo como amistoso'
           ELSE ' te propuso fecha y cancha' END,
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
$function$
;
