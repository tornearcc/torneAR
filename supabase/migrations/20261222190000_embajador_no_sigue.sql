-- Embajadores: estado «No sigue» (22/12/2026).
--
-- La pestaña sólo distinguía «Sigue» de «Verificar»: no se sabía a quién ya se
-- había revisado y no seguía a @tornear.app. follow_missing_at es la fecha de
-- esa revisión. Los tres estados: follow_verified_at (sigue),
-- follow_missing_at (se revisó y no sigue) o los dos nulos (sin revisar).
-- No cambia los pagos: siguen exigiendo follow_verified_at.

ALTER TABLE public.ambassadors ADD COLUMN IF NOT EXISTS follow_missing_at timestamptz;
COMMENT ON COLUMN public.ambassadors.follow_missing_at IS
  'Cuándo se revisó que NO sigue a @tornear.app. Se borra al verificarlo o si cambia su Instagram.';

-- ─── 1. Los estados no se pisan ─────────────────────────────
-- Cubre admin_verify_ambassador_follow y upsert_ambassador sin reescribirlas.

CREATE OR REPLACE FUNCTION public.ambassadors_reset_follow_missing()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.follow_verified_at IS NOT NULL OR NEW.instagram IS DISTINCT FROM OLD.instagram THEN
    NEW.follow_missing_at := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.ambassadors_reset_follow_missing() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_ambassadors_reset_follow_missing ON public.ambassadors;
CREATE TRIGGER trg_ambassadors_reset_follow_missing
  BEFORE UPDATE ON public.ambassadors
  FOR EACH ROW EXECUTE FUNCTION public.ambassadors_reset_follow_missing();

-- ─── 2. Marcar que no sigue ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.admin_mark_ambassador_not_following(p_profile_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.ambassador_require_admin();

  UPDATE public.ambassadors
     SET follow_verified_at = NULL, follow_verified_by = NULL, follow_missing_at = now()
   WHERE profile_id = p_profile_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'AMBASSADOR_NOT_FOUND: embajador inexistente';
  END IF;
END;
$function$;

COMMENT ON FUNCTION public.admin_mark_ambassador_not_following(uuid) IS
  'Marca que se revisó y el embajador no sigue a @tornear.app (saca la verificación si la tenía). Exige is_admin.';
REVOKE ALL ON FUNCTION public.admin_mark_ambassador_not_following(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_mark_ambassador_not_following(uuid) TO authenticated;

-- ─── 3. Lecturas del dashboard ──────────────────────────────
-- dashboard_ambassadors suma una columna: hay que recrearla.

DROP FUNCTION public.dashboard_ambassadors();

CREATE OR REPLACE FUNCTION public.dashboard_ambassadors()
RETURNS TABLE(
  profile_id uuid, username text, full_name text, email text, instagram text,
  follow_verified_at timestamptz, payout_alias text, own_team_name text, debut_state text,
  show_in_ranking boolean, status text, accepted_at timestamptz,
  teams_brought integer, earned numeric, paid numeric,
  follow_missing_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
BEGIN
  PERFORM public.ambassador_require_admin();

  RETURN QUERY
  SELECT a.profile_id, p.username, p.full_name, u.email::text, a.instagram,
         a.follow_verified_at, a.payout_alias, t.name,
         CASE
           WHEN EXISTS (SELECT 1 FROM public.ambassador_rewards d
                         WHERE d.ambassador_profile_id = a.profile_id AND d.kind = 'DEBUT' AND d.status <> 'RECHAZADO') THEN 'GANADO'
           WHEN a.own_team_first_match_id IS NOT NULL THEN 'PERDIDO'
           WHEN a.own_team_id IS NOT NULL THEN 'DISPONIBLE'
           ELSE 'SIN_EQUIPO'
         END,
         a.show_in_ranking, a.status, a.accepted_at,
         coalesce(s.teams_brought, 0)::integer, coalesce(s.earned, 0), coalesce(s.paid, 0),
         a.follow_missing_at
    FROM public.ambassadors a
    JOIN public.profiles p ON p.id = a.profile_id
    LEFT JOIN auth.users u ON u.id = p.auth_user_id
    LEFT JOIN public.teams t ON t.id = a.own_team_id
    LEFT JOIN LATERAL (
      SELECT count(*) FILTER (WHERE r.kind = 'TEAM_BROUGHT' AND r.status <> 'RECHAZADO') AS teams_brought,
             sum(r.amount) FILTER (WHERE r.status IN ('PENDIENTE', 'PAGADO'))            AS earned,
             sum(r.amount) FILTER (WHERE r.status = 'PAGADO')                           AS paid
        FROM public.ambassador_rewards r
       WHERE r.ambassador_profile_id = a.profile_id
    ) s ON true
   ORDER BY a.accepted_at DESC, a.profile_id;
END;
$function$;

COMMENT ON FUNCTION public.dashboard_ambassadors() IS
  'Programa de embajadores v2 (P3-14). Un renglón por embajador para el dashboard (mail desde auth.users). Exige is_admin.';
REVOKE ALL ON FUNCTION public.dashboard_ambassadors() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dashboard_ambassadors() TO authenticated;

-- «Follows por verificar» = los que nadie revisó todavía.
CREATE OR REPLACE FUNCTION public.dashboard_ambassador_summary()
RETURNS TABLE(
  enabled boolean, slots_total integer, slots_used integer, committed numeric, paid numeric,
  ambassadors integer, pending_follow_checks integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
BEGIN
  PERFORM public.ambassador_require_admin();

  RETURN QUERY
  SELECT public.ambassador_program_enabled(),
         coalesce((SELECT value FROM public.app_settings WHERE key = 'ambassador_max_paid_teams'), 100)::integer,
         (SELECT count(*)::integer FROM public.ambassador_rewards WHERE kind = 'TEAM_BROUGHT' AND status <> 'RECHAZADO'),
         (SELECT coalesce(sum(amount), 0) FROM public.ambassador_rewards WHERE status IN ('PENDIENTE', 'PAGADO')),
         (SELECT coalesce(sum(amount), 0) FROM public.ambassador_rewards WHERE status = 'PAGADO'),
         (SELECT count(*)::integer FROM public.ambassadors),
         (SELECT count(*)::integer FROM public.ambassadors WHERE status = 'ACTIVO'
             AND follow_verified_at IS NULL AND follow_missing_at IS NULL);
END;
$function$;

REVOKE ALL ON FUNCTION public.dashboard_ambassador_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dashboard_ambassador_summary() TO authenticated;
