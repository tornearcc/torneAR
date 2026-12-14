-- ============================================================
-- Torneos — fallas de la revisión del 12/12 y pedidos de Sergio
-- ============================================================
-- 1. Un partido de torneo lo maneja el organizador: los capitanes no pueden
--    cancelarlo, reclamar WO, hacer el check-in común, proponer fecha, sumar
--    invitados ni cargar match_results directo. Se frena en las tablas y no en
--    cada RPC, así vale también para las versiones viejas de la app y para las
--    RPC que se agreguen después.
-- 2. La baja de cuenta borra el nombre y el número del plantel (Privacidad §8).
-- 3. Cancelar un torneo cancela sus partidos pendientes, y no se pueden revivir.
-- 4. Reprogramar un partido avisa una sola vez.
-- 5. Un torneo terminado se puede reabrir.
-- ============================================================

-- ── 1. Flujo común cerrado para los partidos de torneo ──────────────────────
create or replace function public.trg_guard_tournament_match()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.matches m where m.id = new.match_id and m.tournament_id is not null) then
    raise exception 'TOURNAMENT_MATCH: este partido lo maneja el organizador del torneo';
  end if;
  return new;
end;
$$;
revoke all on function public.trg_guard_tournament_match() from public, anon, authenticated;

create trigger guard_tournament_match before insert or update on public.cancellation_requests
  for each row execute function public.trg_guard_tournament_match();
create trigger guard_tournament_match before insert or update on public.wo_claims
  for each row execute function public.trg_guard_tournament_match();
create trigger guard_tournament_match before insert or update on public.match_proposals
  for each row execute function public.trg_guard_tournament_match();
-- apply_tournament_result sí agrega participantes (los goleadores con cuenta),
-- siempre con los valores por defecto: solo se frenan el check-in y los invitados.
create trigger guard_tournament_match before insert or update on public.match_participants
  for each row when (new.did_checkin or new.is_guest or new.is_result_loader)
  execute function public.trg_guard_tournament_match();

-- match_results se carga directo desde la app. Las RPC de torneos son SECURITY
-- DEFINER y no pasan por RLS, así que siguen cargando.
create policy match_results_insert_no_tournament on public.match_results
  as restrictive for insert to authenticated
  with check (not exists (select 1 from public.matches m where m.id = match_id and m.tournament_id is not null));
create policy match_results_update_no_tournament on public.match_results
  as restrictive for update to authenticated
  using (not exists (select 1 from public.matches m where m.id = match_id and m.tournament_id is not null))
  with check (not exists (select 1 from public.matches m where m.id = match_id and m.tournament_id is not null));

-- ── 2. Baja de cuenta ───────────────────────────────────────────────────────
-- Mismo cuerpo que 20261212126000 más el nombre y el número del plantel.
CREATE OR REPLACE FUNCTION public.anonymize_account(
  p_auth_user_id uuid,
  p_profile_id   uuid,
  p_scope        text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_placeholder text := 'usuario_eliminado_' || replace(p_profile_id::text, '-', '');
BEGIN
  -- La foto se borra con el resto de la carpeta, más abajo: el trigger de
  -- cambio de foto no tiene que pedirlo otra vez (20260929200000).
  PERFORM set_config('tornear.account_deletion', 'on', true);

  UPDATE public.profiles SET
    username        = v_placeholder,
    full_name       = 'Usuario eliminado',
    avatar_url      = NULL,
    zone            = NULL,
    date_of_birth   = NULL,
    gender          = NULL,
    favorite_team   = NULL,
    strong_foot     = NULL,
    expo_push_token = NULL,
    is_admin        = false,
    updated_at      = now()
  WHERE id = p_profile_id;

  PERFORM set_config('tornear.account_deletion', '', true);

  -- Todos los archivos de la persona en avatars, también las fotos viejas y
  -- las que son evidencia de una denuncia: la baja manda (Privacidad §8). Se
  -- listan acá, dentro de la transacción, y se borran por la Storage API
  -- después del COMMIT. request_avatar_file_deletion nunca levanta.
  PERFORM public.request_avatar_file_deletion(
    ARRAY(
      SELECT o.name FROM storage.objects o
      WHERE o.bucket_id = 'avatars'
        AND (storage.foldername(o.name))[1] = p_auth_user_id::text
    ),
    jsonb_build_object('scope', p_scope, 'profile_id', p_profile_id)
  );

  -- Credencial de Apple. Va DESPUÉS del punto de no retorno del perfil y
  -- antes del baneo, y no es best-effort: si quedara la fila, tendríamos
  -- guardado un refresh token de una cuenta dada de baja.
  DELETE FROM public.apple_credentials WHERE auth_user_id = p_auth_user_id;

  -- DNI que un organizador de torneos haya cargado de esta persona (20261212126000).
  DELETE FROM public.tournament_player_documents d
   USING public.tournament_players p
   WHERE p.id = d.player_id AND p.profile_id = p_profile_id;

  -- Planteles de torneos: la fila queda (goles, tarjetas y tabla dependen de
  -- ella), sin nada que identifique a la persona.
  UPDATE public.tournament_players
     SET display_name = 'Jugador eliminado', shirt_number = NULL
   WHERE profile_id = p_profile_id;
  DELETE FROM public.tournament_player_claims
   WHERE profile_id = p_profile_id AND status = 'PENDIENTE';

  UPDATE auth.users SET
    banned_until       = '2999-12-31 23:59:59+00'::timestamptz,
    email              = 'eliminado+' || p_profile_id::text || '@deleted.tornear.app',
    raw_user_meta_data = '{}'::jsonb
  WHERE id = p_auth_user_id;
END;
$function$;

-- Cuentas que se dieron de baja antes de este arreglo.
update public.tournament_players tp
   set display_name = 'Jugador eliminado', shirt_number = null
  from public.profiles p
 where p.id = tp.profile_id and p.username = 'usuario_eliminado_' || replace(p.id::text, '-', '');

-- ── 3 y 5. Estados del torneo ───────────────────────────────────────────────
create or replace function public.set_tournament_status(p_tournament_id uuid, p_status public.tournament_status)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_current public.tournament_status;
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');
  select status into v_current from public.tournaments where id = p_tournament_id for update;

  if not (
       (p_status = 'CANCELADO' and v_current <> 'CANCELADO')
    or (v_current = 'BORRADOR' and p_status in ('INSCRIPCION','EN_CURSO'))
    or (v_current = 'INSCRIPCION' and p_status = 'EN_CURSO')
    or (v_current = 'EN_CURSO' and p_status = 'FINALIZADO')
    -- Reabrir: se terminó por error o faltaba cargar algo.
    or (v_current = 'FINALIZADO' and p_status = 'EN_CURSO')
  ) then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.tournaments set status = p_status where id = p_tournament_id;

  if p_status = 'CANCELADO' then
    with cancelled as (
      update public.matches
         set status = 'CANCELADO', live_goals_a = null, live_goals_b = null
       where tournament_id = p_tournament_id and status in ('PENDIENTE','CONFIRMADO','EN_VIVO')
      returning id)
    insert into public.tournament_result_log (match_id, action, payload, actor)
    select id, 'ANULACION', jsonb_build_object('reason', 'TORNEO_CANCELADO'), public.current_profile_id()
      from cancelled;
  end if;
end;
$$;

-- Torneos cancelados antes de este arreglo: sus partidos seguían en pie.
update public.matches m set status = 'CANCELADO'
  from public.tournaments t
 where t.id = m.tournament_id and t.status = 'CANCELADO' and m.status in ('PENDIENTE','CONFIRMADO','EN_VIVO');

-- En un torneo cancelado no se arman ni se reviven partidos.
create or replace function public.trg_guard_cancelled_tournament()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.tournaments t where t.id = new.tournament_id and t.status = 'CANCELADO') then
    raise exception 'TOURNAMENT_CANCELLED';
  end if;
  return new;
end;
$$;
revoke all on function public.trg_guard_cancelled_tournament() from public, anon, authenticated;
create trigger guard_cancelled_tournament before insert or update of status on public.matches
  for each row when (new.tournament_id is not null and new.status in ('PENDIENTE','CONFIRMADO','EN_VIVO'))
  execute function public.trg_guard_cancelled_tournament();

-- ── 4. Un solo aviso al reprogramar ─────────────────────────────────────────
-- Queda el del trigger, que dice el día, la hora y la cancha.
create or replace function public.update_tournament_match(
  p_match_id uuid, p_scheduled_at timestamptz, p_venue_id uuid, p_match_type public.match_type)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_m.tournament_id, 'ADMINISTRADOR');
  if public.match_has_result(p_match_id) then raise exception 'MATCH_HAS_RESULT'; end if;
  if p_match_type = 'RANKING' and p_scheduled_at is not null and p_venue_id is null then
    raise exception 'VENUE_REQUIRED';
  end if;

  update public.matches m set
    scheduled_at = p_scheduled_at,
    venue_id     = p_venue_id,
    location     = (select v.name from public.venues v where v.id = p_venue_id),
    location_lat = (select v.lat from public.venues v where v.id = p_venue_id),
    location_lng = (select v.lng from public.venues v where v.id = p_venue_id),
    match_type   = p_match_type,
    status       = case when p_scheduled_at is null then 'PENDIENTE'::public.match_status else 'CONFIRMADO' end,
    reminder_24h_sent_at = case when p_scheduled_at is distinct from v_m.scheduled_at then null else m.reminder_24h_sent_at end
  where m.id = p_match_id;
end;
$$;

-- Si además cambia el estado, ya avisa notify_match_status_change.
create or replace function public.trg_tournament_match_rescheduled()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_when text;
begin
  if new.tournament_id is null or old.scheduled_at is null or new.scheduled_at is null
     or new.status not in ('PENDIENTE','CONFIRMADO')
     or new.status is distinct from old.status
     or new.team_a_id is null or new.team_b_id is null
     or (new.scheduled_at is not distinct from old.scheduled_at and new.venue_id is not distinct from old.venue_id) then
    return new;
  end if;
  v_when := to_char(new.scheduled_at at time zone 'America/Argentina/Buenos_Aires', 'DD/MM') || ' a las '
         || to_char(new.scheduled_at at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI');
  perform public.notify_tournament_profiles(
    array(select m.profile_id from public.team_members m where m.team_id in (new.team_a_id, new.team_b_id)),
    '📅 Cambió tu partido del torneo',
    'Ahora es el ' || v_when || coalesce(' en ' || (select v.name from public.venues v where v.id = new.venue_id), '') || '.',
    'tornear://tournament/match/' || new.id);
  return new;
end;
$$;
