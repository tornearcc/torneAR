-- ============================================================
-- Si no tenés equipo y te aceptan, entrás directo (P3-52, mejora 7 · D-89)
-- 15/12/2026
-- ------------------------------------------------------------
-- El 15/12 había 64 personas aceptadas por un equipo que seguían sin equipo:
-- aceptar solo habilitaba al jugador, que después tenía que confirmar el
-- traspaso en «Mis solicitudes» (D-18). Ese paso existe para que nadie pierda
-- su club sin decidirlo. A quien no tiene club no le cuida nada.
--
-- 1. Pedido aceptado (team_join_requests pasa a ACEPTADA): si la persona no
--    está en ningún equipo, entra como JUGADOR. Cubre «Sumarme a un equipo» y
--    los avisos de equipo del Mercado. Con equipo, sigue D-18.
-- 2. Un jugador con aviso «busco equipo» acepta a un equipo que se postuló: si
--    no tiene equipo, entra directo. «Busco partido» no suma a nadie.
-- 3. El aviso que manda la app dice «confirmá tu traspaso»: si la persona ya
--    entró, la base lo cambia. Lleva `data.joined` para que la app nueva abra
--    el equipo en lugar de «Mis solicitudes».
--
-- Va todo en la base para que ande también con las versiones ya instaladas,
-- que escriben las mismas filas que antes.
--
-- Consentimiento. Como ahora aceptar suma a la persona, la base se asegura de
-- que ella lo haya pedido:
--   · un pedido vale si estaba PENDIENTE (y PENDIENTE solo lo pone su dueño);
--   · una postulación del Mercado vale si es posterior a la última vez que la
--     persona se fue o la sacaron de ese equipo;
--   · nadie puede cambiar de quién ni para qué equipo es un pedido.
-- Si nada de eso se cumple, la solicitud queda ACEPTADA como antes y la
-- persona decide en «Mis solicitudes».
-- ============================================================


-- ─── 1. De quién es y para qué equipo: no se cambia ──────────────────────────
-- Las políticas de UPDATE no limitan columnas: un capitán podía, por fuera de
-- la app, poner otro profile_id en un pedido. Antes no tenía efecto; ahora
-- sumaría a alguien que no pidió nada. La app manda los mismos valores en sus
-- upsert, así que no cambia nada para ella.
CREATE OR REPLACE FUNCTION public.protect_request_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_col text;
BEGIN
  -- SECURITY INVOKER a propósito: las funciones del servidor corren como postgres.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  FOREACH v_col IN ARRAY TG_ARGV LOOP
    IF (to_jsonb(NEW) -> v_col) IS DISTINCT FROM (to_jsonb(OLD) -> v_col) THEN
      RAISE EXCEPTION 'IMMUTABLE_FIELD: % no se puede cambiar', v_col USING ERRCODE = '42501';
    END IF;
  END LOOP;

  -- Reabrir un pedido es volver a pedirlo: solo lo hace su dueño.
  IF TG_TABLE_NAME = 'team_join_requests'
     AND to_jsonb(NEW) ->> 'status' = 'PENDIENTE'
     AND to_jsonb(OLD) ->> 'status' <> 'PENDIENTE'
     AND (to_jsonb(NEW) ->> 'profile_id')::uuid IS DISTINCT FROM public.current_profile_id() THEN
    RAISE EXCEPTION 'NOT_REQUEST_OWNER: solo quien lo mandó puede volver a pedir el ingreso' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.protect_request_identity() IS
  'P3-52 (7). Impide que un usuario cambie las columnas de TG_ARGV (de quién es, para qué equipo, cuándo) en pedidos y postulaciones, o que reabra un pedido ajeno. Hace falta porque aceptar ahora suma a la persona.';
REVOKE ALL ON FUNCTION public.protect_request_identity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_identity ON public.team_join_requests;
CREATE TRIGGER trg_protect_identity BEFORE UPDATE ON public.team_join_requests
  FOR EACH ROW EXECUTE FUNCTION public.protect_request_identity('id', 'team_id', 'profile_id', 'created_at');

DROP TRIGGER IF EXISTS trg_protect_identity ON public.market_team_post_applications;
CREATE TRIGGER trg_protect_identity BEFORE UPDATE ON public.market_team_post_applications
  FOR EACH ROW EXECUTE FUNCTION public.protect_request_identity('id', 'post_id', 'profile_id', 'created_at');

DROP TRIGGER IF EXISTS trg_protect_identity ON public.market_player_post_applications;
CREATE TRIGGER trg_protect_identity BEFORE UPDATE ON public.market_player_post_applications
  FOR EACH ROW EXECUTE FUNCTION public.protect_request_identity('id', 'post_id', 'team_id', 'applicant_profile_id', 'created_at');


-- ─── 2. Sumar a quien no tiene equipo ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.join_team_if_free(p_profile_id uuid, p_team_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  -- Dos equipos pueden aceptarla a la vez: la fila del perfil hace de turno.
  -- El segundo espera, la ve con equipo y la solicitud queda para confirmar.
  PERFORM 1 FROM public.profiles
   WHERE id = p_profile_id AND username NOT LIKE 'usuario\_eliminado\_%'
     FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  IF EXISTS (SELECT 1 FROM public.team_members WHERE profile_id = p_profile_id)
     OR NOT EXISTS (SELECT 1 FROM public.teams WHERE id = p_team_id AND is_active) THEN
    RETURN false;
  END IF;

  INSERT INTO public.team_members (team_id, profile_id, role)
  VALUES (p_team_id, p_profile_id, 'JUGADOR')
  ON CONFLICT (team_id, profile_id) DO NOTHING;
  RETURN FOUND;
END;
$function$;

COMMENT ON FUNCTION public.join_team_if_free(uuid, uuid) IS
  'P3-52 (7). Suma a la persona como JUGADOR solo si no está en ningún equipo y el equipo está activo. No valida el consentimiento: lo hace quien la llama. Solo para triggers y scripts del servidor.';
REVOKE ALL ON FUNCTION public.join_team_if_free(uuid, uuid) FROM PUBLIC, anon, authenticated;


-- ─── 3. Pedido aceptado ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.join_on_accepted_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_consent boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_consent := OLD.status = 'PENDIENTE';
  END IF;

  IF NOT v_consent THEN
    v_consent := EXISTS (
      SELECT 1
        FROM public.market_team_post_applications a
        JOIN public.market_team_posts mp ON mp.id = a.post_id
       WHERE a.profile_id = NEW.profile_id
         AND mp.team_id = NEW.team_id
         AND a.status = 'ACEPTADA'
         AND a.created_at > coalesce((
               SELECT max(s.ended_at) FROM public.team_stints s
                WHERE s.profile_id = NEW.profile_id AND s.team_id = NEW.team_id
             ), '-infinity'::timestamptz)
    );
  END IF;

  IF v_consent THEN
    PERFORM public.join_team_if_free(NEW.profile_id, NEW.team_id);
  END IF;
  RETURN NULL;
END;
$function$;

COMMENT ON FUNCTION public.join_on_accepted_request() IS
  'P3-52 (7). Al aceptar un pedido de ingreso suma a la persona si no tiene equipo y si lo pidió (pedido PENDIENTE, o postulación del Mercado posterior a su última salida de ese equipo). Con equipo no hace nada: confirma el traspaso (D-18).';
REVOKE ALL ON FUNCTION public.join_on_accepted_request() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_join_on_accepted ON public.team_join_requests;
CREATE TRIGGER trg_join_on_accepted AFTER INSERT OR UPDATE OF status ON public.team_join_requests
  FOR EACH ROW WHEN (NEW.status = 'ACEPTADA')
  EXECUTE FUNCTION public.join_on_accepted_request();


-- ─── 4. El jugador acepta a un equipo que se postuló a su «busco equipo» ─────
CREATE OR REPLACE FUNCTION public.join_on_accepted_team_application()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_player uuid;
BEGIN
  SELECT p.profile_id INTO v_player
    FROM public.market_player_posts p
   WHERE p.id = NEW.post_id AND p.post_type = 'BUSCA_EQUIPO';
  IF NOT FOUND THEN RETURN NULL; END IF;

  -- Quien lo invitó en nombre del equipo tiene que seguir a cargo.
  IF NOT EXISTS (
    SELECT 1 FROM public.team_members m
     WHERE m.team_id = NEW.team_id AND m.profile_id = NEW.applicant_profile_id
       AND m.role IN ('CAPITAN', 'SUBCAPITAN')
  ) THEN
    RETURN NULL;
  END IF;

  IF public.join_team_if_free(v_player, NEW.team_id) THEN
    -- Deja el registro en el historial del equipo y en «Mis solicitudes».
    INSERT INTO public.team_join_requests (team_id, profile_id, status)
    VALUES (NEW.team_id, v_player, 'ACEPTADA')
    ON CONFLICT (team_id, profile_id) DO UPDATE SET status = 'ACEPTADA';
  END IF;
  RETURN NULL;
END;
$function$;

COMMENT ON FUNCTION public.join_on_accepted_team_application() IS
  'P3-52 (7). Cuando un jugador sin equipo acepta a un equipo que se postuló a su aviso BUSCA_EQUIPO, entra directo. BUSCA_PARTIDO no suma a nadie.';
REVOKE ALL ON FUNCTION public.join_on_accepted_team_application() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_join_on_accepted ON public.market_player_post_applications;
CREATE TRIGGER trg_join_on_accepted AFTER UPDATE OF status ON public.market_player_post_applications
  FOR EACH ROW WHEN (NEW.status = 'ACEPTADA' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.join_on_accepted_team_application();


-- ─── 5. El aviso dice lo que pasó ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fix_accepted_notification_text()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  c_uuid    constant text := '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$';
  v_team    text;
  v_player  text;
BEGIN
  -- Al jugador: la app manda el equipo en `team_id`.
  IF NEW.data ->> 'team_id' ~ c_uuid THEN
    SELECT t.name INTO v_team
      FROM public.team_members m
      JOIN public.teams t ON t.id = m.team_id
     WHERE m.team_id = (NEW.data ->> 'team_id')::uuid AND m.profile_id = NEW.profile_id;
    IF FOUND THEN
      NEW.title := '¡Ya estás en ' || v_team || '!';
      NEW.body  := 'Te aceptaron y ya sos parte del plantel. Entrá a ver a tus compañeros.';
      NEW.data  := NEW.data || jsonb_build_object('joined', true);
    END IF;

  -- Al capitán que se postuló a un «busco equipo»: solo llega `applicationId`.
  ELSIF NEW.type = 'POSTULACION_RESPONDIDA' AND NEW.data ->> 'applicationId' ~ c_uuid THEN
    SELECT t.name, coalesce(nullif(btrim(pr.full_name), ''), pr.username) INTO v_team, v_player
      FROM public.market_player_post_applications a
      JOIN public.market_player_posts p ON p.id = a.post_id AND p.post_type = 'BUSCA_EQUIPO'
      JOIN public.team_members m ON m.team_id = a.team_id AND m.profile_id = p.profile_id
      JOIN public.teams t ON t.id = a.team_id
      JOIN public.profiles pr ON pr.id = p.profile_id
     WHERE a.id = (NEW.data ->> 'applicationId')::uuid
       AND a.status = 'ACEPTADA'
       AND a.applicant_profile_id = NEW.profile_id;
    IF FOUND THEN
      NEW.title := '¡' || v_player || ' se sumó a ' || v_team || '!';
      NEW.body  := 'Aceptó tu postulación en el Mercado y ya está en el plantel.';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.fix_accepted_notification_text() IS
  'P3-52 (7). La app escribe «confirmá tu traspaso» al aceptar; si la persona ya está en el plantel, cambia el texto y agrega data.joined. Corrige también a las versiones ya instaladas.';
REVOKE ALL ON FUNCTION public.fix_accepted_notification_text() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_fix_accepted_text ON public.notifications;
CREATE TRIGGER trg_fix_accepted_text BEFORE INSERT ON public.notifications
  FOR EACH ROW WHEN (NEW.type IN ('SOLICITUD_UNION_ACEPTADA', 'POSTULACION_RESPONDIDA'))
  EXECUTE FUNCTION public.fix_accepted_notification_text();
