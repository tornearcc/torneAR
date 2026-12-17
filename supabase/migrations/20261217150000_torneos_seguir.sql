-- ============================================================================
-- Torneos, tanda 4: seguir un torneo (aprobado por Agustín el 17/12).
--
-- · Cualquiera con cuenta sigue un torneo en inscripción o en curso. El que
--   organiza o juega no lo necesita: ya lo tiene en «Tus torneos» y recibe sus
--   avisos de siempre. Acá nunca se le manda uno de más.
-- · Al que sigue le llegan: arrancó, se canceló, terminó (una vez cada uno) y
--   «hay resultados nuevos», como mucho uno por día (11 o 21 h).
-- · El organizador ve cuántos lo siguen, no quiénes.
-- · Solo agrega: no cambia firmas, la app sin actualizar sigue andando.
-- ============================================================================

-- tournaments y profiles ya tienen una tabla puente igual (tournament_staff) y
-- la app no pide una desde la otra: no repite la falla de 20261215170000.
create table public.tournament_follows (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (tournament_id, profile_id)
);
create index idx_tournament_follows_profile on public.tournament_follows (profile_id);
comment on table public.tournament_follows is 'Quién sigue cada torneo. Solo la usan las funciones; nadie ve los nombres.';
alter table public.tournament_follows enable row level security;
revoke all on public.tournament_follows from anon, authenticated;

-- ── Ayudas ──────────────────────────────────────────────────────────────────
-- Los que siguen el torneo y no lo organizan ni lo juegan.
create or replace function public.tournament_follower_ids(p_tournament_id uuid)
returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(f.profile_id), '{}')
    from public.tournament_follows f
   where f.tournament_id = p_tournament_id
     and f.profile_id <> all (public.tournament_audience(p_tournament_id))
     and not exists (select 1 from public.tournament_staff s
                      where s.tournament_id = p_tournament_id and s.profile_id = f.profile_id);
$$;

-- Los torneos míos: STAFF (organizo), JUEGA (plantel o capitán) o SIGUE.
create or replace function public.get_my_tournament_links()
returns table (tournament_id uuid, link text)
language sql stable security definer
set search_path = ''
as $$
  with me as (select public.current_profile_id() id),
  links as (
    select s.tournament_id, 1 ord from public.tournament_staff s, me where s.profile_id = me.id
    union all
    select d.tournament_id, 2
      from me
      join public.tournament_players tp on tp.profile_id = me.id and tp.left_at is null
      join public.tournament_entries e on e.id = tp.entry_id and e.status = 'ACEPTADO'
      join public.tournament_divisions d on d.id = e.division_id
    union all
    select d.tournament_id, 2
      from me
      join public.team_members m on m.profile_id = me.id and m.role in ('CAPITAN','SUBCAPITAN')
      join public.tournament_entries e on e.team_id = m.team_id and e.status = 'ACEPTADO'
      join public.tournament_divisions d on d.id = e.division_id
    union all
    select f.tournament_id, 3 from public.tournament_follows f, me where f.profile_id = me.id)
  select l.tournament_id, case min(l.ord) when 1 then 'STAFF' when 2 then 'JUEGA' else 'SIGUE' end
    from links l
   group by l.tournament_id;
$$;

-- Para la ficha y el panel. followers: solo para el staff.
create or replace function public.get_tournament_follow(p_tournament_id uuid)
returns table (link text, followers int)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_view_tournament(p_tournament_id);
  return query
    select (select l.link from public.get_my_tournament_links() l where l.tournament_id = p_tournament_id),
           case when public.tournament_role(p_tournament_id) is not null
                then cardinality(public.tournament_follower_ids(p_tournament_id)) end;
end;
$$;

create or replace function public.set_tournament_follow(p_tournament_id uuid, p_follow boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_me uuid := public.current_profile_id();
begin
  if v_me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  -- Dejar de seguir se puede siempre, también con el torneo cancelado.
  if not coalesce(p_follow, false) then
    delete from public.tournament_follows where tournament_id = p_tournament_id and profile_id = v_me;
    return;
  end if;
  perform public.assert_view_tournament(p_tournament_id);
  if not exists (select 1 from public.tournaments t
                  where t.id = p_tournament_id and t.status in ('INSCRIPCION','EN_CURSO')) then
    raise exception 'FOLLOW_NOT_AVAILABLE';
  end if;
  insert into public.tournament_follows (tournament_id, profile_id)
  values (p_tournament_id, v_me)
  on conflict do nothing;
end;
$$;

-- ── Arranca, se cancela o termina ───────────────────────────────────────────
-- Aparte de notify_tournament_status, que les avisa a los que juegan.
create or replace function public.trg_notify_tournament_followers()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_ids   uuid[] := public.tournament_follower_ids(new.id);
  v_url   text := 'tornear://tournament/' || new.id;
  v_many  boolean;
  v_names text;
  d record;
  v_champ text;
begin
  if new.status = 'EN_CURSO' and old.status in ('BORRADOR','INSCRIPCION') then
    if public.claim_tournament_notice(new.id, 'SIGUEN_ARRANCA') then
      perform public.notify_tournament_profiles(v_ids, '🏆 Arrancó ' || new.name,
        case when exists (select 1 from public.matches m where m.tournament_id = new.id)
             then 'Ya podés ver el fixture.' else 'Pronto vas a poder ver el fixture.' end, v_url);
    end if;

  elsif new.status = 'CANCELADO' and old.status <> 'BORRADOR' then
    if public.claim_tournament_notice(new.id, 'SIGUEN_CANCELADO') then
      perform public.notify_tournament_profiles(v_ids, 'Se canceló ' || new.name,
        'El organizador canceló el torneo. Los partidos que faltaban no se juegan.', v_url);
    end if;

  elsif new.status = 'FINALIZADO' then
    if public.claim_tournament_notice(new.id, 'SIGUEN_TERMINA') then
      v_many := (select count(*) > 1 from public.tournament_divisions where tournament_id = new.id);
      for d in select id, name from public.tournament_divisions where tournament_id = new.id order by position loop
        begin
          select string_agg(t.name, ' y ' order by t.name) into v_champ
            from public.division_honors(d.id) h join public.teams t on t.id = h.team_id
           where h.kind = 'CAMPEON';
        exception when others then
          v_champ := null; -- sin campeón calculable, el torneo igual termina
        end;
        if v_champ is not null then
          v_names := concat_ws(', ', v_names, v_champ || case when v_many then ' (' || d.name || ')' else '' end);
        end if;
      end loop;
      perform public.notify_tournament_profiles(v_ids, '🏆 Terminó ' || new.name,
        coalesce(case when v_many or v_names like '% y %' then 'Campeones: ' else 'Campeón: ' end || v_names || '. ', '')
          || 'Entrá a ver cómo quedó.', v_url);
    end if;
  end if;
  return null;
end;
$$;
create trigger notify_tournament_followers
  after update of status on public.tournaments
  for each row when (new.status is distinct from old.status)
  execute function public.trg_notify_tournament_followers();

-- ── Resultados nuevos: uno por torneo y por día como mucho ───────────────────
-- Cuenta la primera carga de cada partido desde el último resumen (tope: 3
-- días). No cuentan las correcciones ni los partidos dados por perdidos por una
-- baja. El día es el de Argentina. Abre la fecha del último resultado cargado.
create or replace function public.notify_tournament_followers_results()
returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  t record;
  v_since  timestamptz;
  v_last   timestamptz;
  v_rounds text[];
  v_round  uuid;
  v_div    uuid;
  v_ids    uuid[];
  v_day    text := to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD');
  v_sent   int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('notify_tournament_followers_results'));
  for t in
    select tt.id, tt.name from public.tournaments tt
     where tt.status = 'EN_CURSO'
       and exists (select 1 from public.tournament_follows f where f.tournament_id = tt.id)
  loop
    select greatest(now() - interval '3 days', max(n.created_at)) into v_since
      from public.tournament_notices n where n.tournament_id = t.id and n.kind = 'SIGUEN_RESULTADOS';

    with nuevos as (
      select m.round_id, m.division_id, min(l.created_at) loaded_at
        from public.matches m
        join public.tournament_result_log l on l.match_id = m.id and l.action in ('CARGA','VALIDACION')
       where m.tournament_id = t.id and m.status in ('FINALIZADO','WO_A','WO_B')
         and l.payload->>'reason' is distinct from 'BAJA'
       group by m.id
      having min(l.created_at) > v_since),
    nombres as (
      select r.name, min(s.position) sp, min(r.number) rn
        from nuevos n join public.tournament_rounds r on r.id = n.round_id
        join public.tournament_stages s on s.id = r.stage_id
       group by r.name)
    select (select max(n.loaded_at) from nuevos n),
           (select array_agg(n.name order by n.sp, n.rn, n.name) from nombres n),
           u.division_id, u.round_id
      into v_last, v_rounds, v_div, v_round
      from (select 1) uno
      left join lateral (select n.division_id, n.round_id from nuevos n
                          order by n.loaded_at desc, n.round_id limit 1) u on true;
    continue when v_last is null;

    -- Al que empezó a seguirlo después de esos resultados no se le avisa.
    select coalesce(array_agg(f.profile_id), '{}') into v_ids
      from public.tournament_follows f
     where f.tournament_id = t.id and f.created_at < v_last
       and f.profile_id = any (public.tournament_follower_ids(t.id));
    continue when cardinality(v_ids) = 0;
    continue when not public.claim_tournament_notice(t.id, 'SIGUEN_RESULTADOS', v_day);

    v_sent := v_sent + public.notify_tournament_profiles(v_ids,
      'Hay resultados nuevos' || coalesce(': ' || nullif(public.lista_nombres(v_rounds), ''), ''),
      t.name || '. Entrá a ver cómo salieron.',
      'tornear://tournament/' || t.id || coalesce('?division=' || v_div || '&round=' || v_round, ''));
  end loop;
  return v_sent;
end;
$$;

revoke all on function
  public.tournament_follower_ids(uuid),
  public.trg_notify_tournament_followers(),
  public.notify_tournament_followers_results()
from public, anon, authenticated;
revoke all on function
  public.get_my_tournament_links(),
  public.get_tournament_follow(uuid),
  public.set_tournament_follow(uuid, boolean)
from public, anon;
grant execute on function
  public.get_my_tournament_links(),
  public.get_tournament_follow(uuid),
  public.set_tournament_follow(uuid, boolean)
to authenticated;

-- 11 y 21 h de Argentina, en :00 como los demás (20260929170000).
select cron.schedule(
  'notify-tournament-followers-results',
  '0 0,14 * * *',
  $$SELECT public.notify_tournament_followers_results()$$
);

-- ── Borrar la cuenta borra lo que seguía ────────────────────────────────────
-- Igual a 20261214160000, más el DELETE de tournament_follows.
CREATE OR REPLACE FUNCTION public.anonymize_account(p_auth_user_id uuid, p_profile_id uuid, p_scope text)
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
  DELETE FROM public.tournament_follows WHERE profile_id = p_profile_id;

  UPDATE auth.users SET
    banned_until       = '2999-12-31 23:59:59+00'::timestamptz,
    email              = 'eliminado+' || p_profile_id::text || '@deleted.tornear.app',
    raw_user_meta_data = '{}'::jsonb
  WHERE id = p_auth_user_id;
END;
$function$;

notify pgrst, 'reload schema';
