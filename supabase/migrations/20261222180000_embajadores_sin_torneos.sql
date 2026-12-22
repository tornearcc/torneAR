-- Embajadores: los torneos no cuentan (22/12/2026).
--
-- Aclaración de las bases v2 (arts. 5 y 7), sin versión nueva ni reaceptación:
-- hasta hoy no hubo premios ni equipos traídos, así que nadie pierde nada.
--   · Art. 7: un partido de torneo no genera premios. Se guarda como RANKING y
--     sólo quedaba afuera porque nunca tiene check-in de los dos equipos.
--   · Art. 5: no es «equipo referido» el que cargó un organizador para su
--     torneo, aunque después lo reclame su capitán; y el organizador no cobra
--     por los equipos inscriptos en su torneo.
-- Un equipo creado por su capitán que además juega un torneo ajeno sigue
-- pudiendo ser referido: lo que cuenta son sus partidos fuera del torneo.
--
-- sweep_ambassador_rewards y set_team_ambassador son las vigentes
-- (20261029120000 y 20261021120000) más esos controles.

-- ─── 1. ¿Queda afuera por ser de torneo? ───────────────────
-- create_tournament_team crea el equipo y su inscripción en la misma
-- transacción: created_at idénticos. Reclamar el equipo no cambia esas fechas.

CREATE OR REPLACE FUNCTION public.ambassador_tournament_blocked(p_team_id uuid, p_ambassador_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.teams t
      LEFT JOIN public.tournament_entries e ON e.team_id = t.id
      LEFT JOIN public.tournament_divisions d ON d.id = e.division_id
      LEFT JOIN public.tournaments tr ON tr.id = d.tournament_id
     WHERE t.id = p_team_id
       AND (t.tournament_only
            OR e.created_at = t.created_at
            OR (e.status = 'ACEPTADO'
                AND (tr.owner_id = p_ambassador_id
                     OR EXISTS (SELECT 1 FROM public.tournament_staff s
                                 WHERE s.tournament_id = tr.id
                                   AND s.profile_id = p_ambassador_id
                                   AND s.role = 'ORGANIZADOR'))))
  );
$function$;

REVOKE ALL ON FUNCTION public.ambassador_tournament_blocked(uuid, uuid) FROM PUBLIC, anon, authenticated;


-- ─── 2. set_team_ambassador ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_team_ambassador(p_team_id uuid, p_username text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_caller     uuid;
  v_amb        uuid;
  v_team       public.teams%ROWTYPE;
  v_username   text := btrim(ltrim(lower(btrim(coalesce(p_username, ''))), '@'));
BEGIN
  SELECT id INTO v_caller FROM public.profiles WHERE auth_user_id = auth.uid();
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND: perfil no encontrado para el usuario actual';
  END IF;

  IF NOT public.ambassador_program_enabled() THEN
    RETURN 'noop_disabled';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.team_members
                  WHERE team_id = p_team_id AND profile_id = v_caller AND role = 'CAPITAN') THEN
    RETURN 'noop_not_captain';
  END IF;

  SELECT p.id INTO v_amb
    FROM public.profiles p
    JOIN public.ambassadors a ON a.profile_id = p.id AND a.status = 'ACTIVO'
   WHERE lower(p.username) = v_username;
  IF v_amb IS NULL THEN
    RETURN 'noop_invalid';
  END IF;

  IF v_amb = v_caller THEN
    RETURN 'noop_self';
  END IF;

  SELECT * INTO v_team FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF v_team.ambassador_profile_id IS NOT NULL THEN
    RETURN 'noop_already_set';
  END IF;

  IF EXISTS (SELECT 1 FROM public.team_members WHERE team_id = p_team_id AND profile_id = v_amb)
     OR EXISTS (SELECT 1 FROM public.team_stints WHERE team_id = p_team_id AND profile_id = v_amb) THEN
    RETURN 'noop_ambassador_member';
  END IF;

  IF EXISTS (SELECT 1 FROM public.ambassador_exclusions WHERE team_id = p_team_id) THEN
    RETURN 'noop_excluded';
  END IF;

  -- Art. 5: equipos de torneo (mismo resultado que un equipo excluido).
  IF public.ambassador_tournament_blocked(p_team_id, v_amb) THEN
    RETURN 'noop_excluded';
  END IF;

  IF EXISTS (SELECT 1 FROM public.ambassadors WHERE own_team_id = p_team_id) THEN
    RETURN 'noop_is_own_team';
  END IF;

  IF v_team.created_at < now() - interval '24 hours'
     OR EXISTS (SELECT 1 FROM public.matches
                 WHERE status = 'FINALIZADO' AND (team_a_id = p_team_id OR team_b_id = p_team_id)) THEN
    RETURN 'noop_too_late';
  END IF;

  UPDATE public.teams SET ambassador_profile_id = v_amb WHERE id = p_team_id;
  RETURN 'applied';
END;
$function$;

REVOKE ALL ON FUNCTION public.set_team_ambassador(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_team_ambassador(uuid, text) TO authenticated;


-- ─── 3. sweep_ambassador_rewards ────────────────────────────

CREATE OR REPLACE FUNCTION public.sweep_ambassador_rewards()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_epoch     numeric;
  v_start     timestamptz;
  v_amount    numeric;
  v_bonus5    numeric;
  v_bonus10   numeric;
  v_max       integer;
  v_terms     integer;
  v_used      integer;
  v_created   integer := 0;
  v_cap_hit   boolean := false;
  v_filled_amb uuid;
  v_req       integer;
  v_m         record;
  v_side      record;
  v_own       record;
  v_n         record;
  v_counted   uuid[];
  v_new_ids   uuid[];
  v_id        uuid;
  v_total     integer;
  v_rival     uuid;
  v_body      text;
BEGIN
  IF NOT public.ambassador_program_enabled() THEN
    RETURN 0;
  END IF;

  SELECT value INTO v_epoch FROM public.app_settings WHERE key = 'ambassador_program_start_epoch';
  IF coalesce(v_epoch, 0) <= 0 THEN
    RETURN 0;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('sweep_ambassador_rewards'));

  v_start   := to_timestamp(v_epoch);
  v_amount  := coalesce((SELECT value FROM public.app_settings WHERE key = 'ambassador_reward_amount'), 5000);
  v_bonus5  := coalesce((SELECT value FROM public.app_settings WHERE key = 'ambassador_bonus_5_amount'), 5000);
  v_bonus10 := coalesce((SELECT value FROM public.app_settings WHERE key = 'ambassador_bonus_10_amount'), 5000);
  v_max     := coalesce((SELECT value FROM public.app_settings WHERE key = 'ambassador_max_paid_teams'), 100)::integer;
  v_terms   := coalesce((SELECT value FROM public.app_settings WHERE key = 'ambassador_terms_version'), 1)::integer;

  SELECT count(*) INTO v_used
    FROM public.ambassador_rewards
   WHERE kind = 'TEAM_BROUGHT' AND status <> 'RECHAZADO';

  FOR v_m IN
    SELECT m.id, m.team_a_id, m.team_b_id, m.finished_at, m.format
      FROM public.matches m
     WHERE m.status = 'FINALIZADO'
       AND m.checkin_team_a_at IS NOT NULL
       AND m.checkin_team_b_at IS NOT NULL
       AND m.format IS NOT NULL
       AND m.match_type = 'RANKING'   -- bases v2: los amistosos no cuentan
       AND m.tournament_id IS NULL    -- art. 7: los partidos de torneo tampoco
       AND m.finished_at >= v_start
       AND NOT EXISTS (SELECT 1 FROM public.ambassador_exclusions x
                        WHERE x.team_id IN (m.team_a_id, m.team_b_id))
       AND (
         EXISTS (SELECT 1
                   FROM public.teams t
                   JOIN public.ambassadors a ON a.profile_id = t.ambassador_profile_id AND a.status = 'ACTIVO'
                  WHERE t.id IN (m.team_a_id, m.team_b_id)
                    AND m.finished_at >= coalesce(a.reactivated_at, '-infinity'::timestamptz)
                    AND NOT EXISTS (SELECT 1 FROM public.ambassador_rewards r
                                     WHERE r.team_id = t.id AND r.kind = 'TEAM_BROUGHT'))
         OR EXISTS (SELECT 1 FROM public.ambassadors a
                     WHERE a.status = 'ACTIVO'
                       AND a.own_team_id IN (m.team_a_id, m.team_b_id)
                       AND a.own_team_first_match_id IS NULL
                       AND m.finished_at >= a.own_team_set_at
                       AND m.finished_at >= coalesce(a.reactivated_at, '-infinity'::timestamptz))
       )
     ORDER BY m.finished_at, m.id
  LOOP
    v_req := public.ambassador_required_members(v_m.format);
    CONTINUE WHEN v_req IS NULL;
    CONTINUE WHEN (SELECT count(*) FROM public.ambassador_team_members_at(v_m.team_a_id, v_m.finished_at)) < v_req
               OR (SELECT count(*) FROM public.ambassador_team_members_at(v_m.team_b_id, v_m.finished_at)) < v_req;

    v_new_ids    := '{}';
    v_filled_amb := NULL;

    -- 1. Equipos traídos que juegan su primer partido válido (que paga).
    FOR v_side IN
      SELECT t.id AS team_id, t.ambassador_profile_id AS amb, a.own_team_id
        FROM public.teams t
        JOIN public.ambassadors a ON a.profile_id = t.ambassador_profile_id AND a.status = 'ACTIVO'
       WHERE t.id IN (v_m.team_a_id, v_m.team_b_id)
         AND a.terms_version >= v_terms   -- aceptó las bases vigentes
         AND v_m.finished_at >= coalesce(a.reactivated_at, '-infinity'::timestamptz)
         AND NOT EXISTS (SELECT 1 FROM public.ambassador_rewards r
                          WHERE r.team_id = t.id AND r.kind = 'TEAM_BROUGHT')
       ORDER BY (t.id = v_m.team_a_id) DESC
    LOOP
      -- R8: si el embajador es integrante del traído, ese partido no paga.
      CONTINUE WHEN v_side.amb IN (SELECT public.ambassador_team_members_at(v_side.team_id, v_m.finished_at));

      -- Art. 5: ni los equipos que cargó un organizador ni los inscriptos en
      -- un torneo que organiza el propio embajador.
      CONTINUE WHEN public.ambassador_tournament_blocked(v_side.team_id, v_side.amb);

      -- Bases v2 (art. 5): el traído es «nuevo» sólo si ninguno de sus
      -- integrantes jugó antes un partido FINALIZADO con otro equipo. Sus
      -- propios amistosos previos no cuentan. Si no califica, no paga.
      CONTINUE WHEN EXISTS (
        SELECT 1 FROM public.ambassador_team_members_at(v_side.team_id, v_m.finished_at) AS pid
         WHERE public.ambassador_played_with_other_team(pid, v_side.team_id, v_m.finished_at));

      -- Bases v2 (art. 7): un jugador suma una sola vez en todo el programa.
      -- Afuera el propio embajador, los de su equipo propio y los ya contados
      -- en cualquier traído (de cualquier embajador).
      SELECT coalesce(array_agg(pid ORDER BY pid), '{}') INTO v_counted
        FROM public.ambassador_team_members_at(v_side.team_id, v_m.finished_at) AS pid
       WHERE pid <> v_side.amb
         AND (v_side.own_team_id IS NULL
              OR pid NOT IN (SELECT public.ambassador_team_members_at(v_side.own_team_id, v_m.finished_at)))
         AND NOT EXISTS (SELECT 1 FROM public.ambassador_rewards r
                          WHERE r.kind = 'TEAM_BROUGHT'
                            AND r.status <> 'RECHAZADO'
                            AND pid = ANY (r.counted_profile_ids));

      -- Si no llega, saltear: un partido posterior del mismo equipo puede pagar.
      CONTINUE WHEN coalesce(array_length(v_counted, 1), 0) < v_req;

      IF v_used >= v_max THEN
        v_cap_hit := true;
        CONTINUE;
      END IF;

      INSERT INTO public.ambassador_rewards (ambassador_profile_id, kind, team_id, match_id, amount, counted_profile_ids)
      VALUES (v_side.amb, 'TEAM_BROUGHT', v_side.team_id, v_m.id, v_amount, v_counted)
      RETURNING id INTO v_id;
      v_new_ids := v_new_ids || v_id;
      v_used    := v_used + 1;
      v_created := v_created + 1;
      IF v_used >= v_max THEN
        v_cap_hit    := true;
        v_filled_amb := v_side.amb;   -- R9: éste llenó el último lugar
      END IF;

      -- 3. Bonos: los dispara un TEAM_BROUGHT nuevo (aun el último del tope).
      SELECT count(*) INTO v_total
        FROM public.ambassador_rewards
       WHERE ambassador_profile_id = v_side.amb AND kind = 'TEAM_BROUGHT' AND status <> 'RECHAZADO';

      IF v_total >= 5 AND public.ambassador_bonus_allowed(v_side.amb, 'BONUS_5') THEN
        INSERT INTO public.ambassador_rewards (ambassador_profile_id, kind, team_id, match_id, amount)
        VALUES (v_side.amb, 'BONUS_5', v_side.team_id, v_m.id, v_bonus5)
        RETURNING id INTO v_id;
        v_new_ids := v_new_ids || v_id;
        v_created := v_created + 1;
      END IF;
      IF v_total >= 10 AND public.ambassador_bonus_allowed(v_side.amb, 'BONUS_10') THEN
        INSERT INTO public.ambassador_rewards (ambassador_profile_id, kind, team_id, match_id, amount)
        VALUES (v_side.amb, 'BONUS_10', v_side.team_id, v_m.id, v_bonus10)
        RETURNING id INTO v_id;
        v_new_ids := v_new_ids || v_id;
        v_created := v_created + 1;
      END IF;
    END LOOP;

    -- 2. Debut: primer partido válido del equipo propio; queda fijo, gane o no.
    FOR v_own IN
      SELECT a.profile_id, a.own_team_id
        FROM public.ambassadors a
       WHERE a.status = 'ACTIVO'
         AND a.own_team_id IN (v_m.team_a_id, v_m.team_b_id)
         AND a.terms_version >= v_terms
         AND a.own_team_first_match_id IS NULL
         AND v_m.finished_at >= a.own_team_set_at
         AND v_m.finished_at >= coalesce(a.reactivated_at, '-infinity'::timestamptz)
       FOR UPDATE
    LOOP
      CONTINUE WHEN v_own.profile_id NOT IN
        (SELECT public.ambassador_team_members_at(v_own.own_team_id, v_m.finished_at));

      UPDATE public.ambassadors SET own_team_first_match_id = v_m.id WHERE profile_id = v_own.profile_id;

      v_rival := CASE WHEN v_own.own_team_id = v_m.team_a_id THEN v_m.team_b_id ELSE v_m.team_a_id END;
      -- R13: el rival tiene que ser un traído de este embajador que ya generó
      -- su TEAM_BROUGHT (no rechazado) en este partido o en uno anterior. Un
      -- «traído» que no califica (sus jugadores son los del propio, el
      -- embajador está adentro, …) no da debut: se pierde.
      IF EXISTS (SELECT 1 FROM public.teams WHERE id = v_rival AND ambassador_profile_id = v_own.profile_id)
         AND EXISTS (SELECT 1
                       FROM public.ambassador_rewards tb
                       JOIN public.matches tm ON tm.id = tb.match_id
                      WHERE tb.ambassador_profile_id = v_own.profile_id
                        AND tb.kind = 'TEAM_BROUGHT'
                        AND tb.team_id = v_rival
                        AND tb.status <> 'RECHAZADO'
                        AND (tm.finished_at, tm.id) <= (v_m.finished_at, v_m.id))
         AND NOT EXISTS (SELECT 1 FROM public.ambassador_rewards
                          WHERE ambassador_profile_id = v_own.profile_id AND kind = 'DEBUT' AND status <> 'RECHAZADO') THEN
        -- R9: con el tope alcanzado el debut se pierde, salvo que este mismo
        -- partido haya generado el TEAM_BROUGHT que llenó el último lugar.
        IF v_used >= v_max AND v_filled_amb IS DISTINCT FROM v_own.profile_id THEN
          v_cap_hit := true;
        ELSE
          INSERT INTO public.ambassador_rewards (ambassador_profile_id, kind, team_id, match_id, amount)
          VALUES (v_own.profile_id, 'DEBUT', v_rival, v_m.id, v_amount)
          RETURNING id INTO v_id;
          v_new_ids := v_new_ids || v_id;
          v_created := v_created + 1;
        END IF;
      END IF;
    END LOOP;

    -- 4. Una notificación por embajador y partido con lo que sumó.
    FOR v_n IN
      SELECT r.ambassador_profile_id AS amb,
             sum(r.amount) AS total,
             max(t.name) FILTER (WHERE r.kind = 'DEBUT') AS debut_team,
             string_agg(t.name, ' y ' ORDER BY t.name) FILTER (WHERE r.kind = 'TEAM_BROUGHT') AS brought_teams,
             count(*) FILTER (WHERE r.kind = 'TEAM_BROUGHT') AS n_brought,
             string_agg(CASE r.kind WHEN 'BONUS_5' THEN '5' ELSE '10' END, ' y ' ORDER BY r.kind DESC)
               FILTER (WHERE r.kind IN ('BONUS_5', 'BONUS_10')) AS bonuses,
             bool_or(a.payout_alias IS NULL) AS no_alias,
             bool_or(a.follow_verified_at IS NULL) AS no_follow
        FROM public.ambassador_rewards r
        JOIN public.teams t ON t.id = r.team_id
        JOIN public.ambassadors a ON a.profile_id = r.ambassador_profile_id
       WHERE r.id = ANY (v_new_ids)
       GROUP BY r.ambassador_profile_id
    LOOP
      IF v_n.debut_team IS NOT NULL THEN
        v_body := 'Tu equipo debutó contra ' || v_n.debut_team || ', el equipo que trajiste';
      ELSIF v_n.n_brought > 1 THEN
        v_body := v_n.brought_teams || ' jugaron su primer partido en TorneAR';
      ELSE
        v_body := v_n.brought_teams || ' jugó su primer partido en TorneAR';
      END IF;
      IF v_n.bonuses IS NOT NULL THEN
        v_body := v_body || ' (+ bono por ' || v_n.bonuses || ' equipos)';
      END IF;
      v_body := v_body || '.';
      IF v_n.no_alias THEN
        v_body := v_body || ' Cargá tu alias para cobrar.';
      END IF;
      IF v_n.no_follow THEN
        v_body := v_body || ' Recordá seguir a @tornear.app.';
      END IF;

      INSERT INTO public.notifications (profile_id, type, title, body, data)
      VALUES (
        v_n.amb,
        'ANUNCIO',
        '¡Sumaste $' || replace(to_char(v_n.total, 'FM999,999,990'), ',', '.') || '!',
        v_body,
        jsonb_build_object(
          'kind', 'ambassador_reward',
          'match_id', v_m.id,
          'amount', v_n.total,
          'url', 'tornear://ambassador'
        )
      );
    END LOOP;
  END LOOP;

  -- 5. Tope alcanzado: un solo aviso por valor del tope.
  IF v_cap_hit AND NOT EXISTS (
       SELECT 1 FROM public.app_logs
        WHERE level = 'warn'
          AND details->>'event' = 'ambassador.slots_exhausted'
          AND details->>'max_paid_teams' = v_max::text) THEN
    INSERT INTO public.app_logs (level, message, details)
    VALUES ('warn',
            'Programa de embajadores: se alcanzó el tope de equipos pagos',
            jsonb_build_object('event', 'ambassador.slots_exhausted',
                               'max_paid_teams', v_max::text,
                               'used', v_used));
  END IF;

  RETURN v_created;
END;
$function$;

REVOKE ALL ON FUNCTION public.sweep_ambassador_rewards() FROM PUBLIC, anon, authenticated;
