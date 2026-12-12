-- ============================================================
-- Torneos — planilla de partido para imprimir y DNI de los jugadores
-- ============================================================
-- Lo pidió Sergio (La Mano de D10S): imprimir la planilla de cada partido desde
-- la app con los planteles ya cargados y el DNI de cada jugador.
--
-- El DNI es un dato personal y lo ve solo el staff del torneo:
--   · va en una tabla aparte, no en tournament_players, así ninguna lectura
--     pública (get_entry_players, get_tournament_entry, get_tournament_match)
--     lo puede devolver por descuido;
--   · la tabla no se lee directo: se carga y se lee por RPC;
--   · se borra al quitar al jugador del plantel y al dar de baja la cuenta.
-- Está declarado en la Política de Privacidad (§3 y §8).
-- ============================================================

create table public.tournament_player_documents (
  player_id  uuid primary key references public.tournament_players(id) on delete cascade,
  document   text not null check (document ~ '^[0-9]{6,9}$'),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
comment on table public.tournament_player_documents is
  'DNI de los jugadores de un torneo. Privado: solo el staff, por RPC. Nunca sumarlo a una lectura pública.';
create index tournament_player_documents_updated_by_idx on public.tournament_player_documents (updated_by);
alter table public.tournament_player_documents enable row level security;
revoke all on public.tournament_player_documents from public, anon, authenticated;

-- Carga, corrige o borra (vacío) el DNI. Guarda solo los números.
create or replace function public.set_tournament_player_document(p_player_id uuid, p_document text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_entry  uuid;
  v_digits text := regexp_replace(coalesce(p_document, ''), '[^0-9]', '', 'g');
begin
  select entry_id into v_entry from public.tournament_players where id = p_player_id;
  if v_entry is null then raise exception 'PLAYER_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(public.entry_tournament(v_entry), 'ADMINISTRADOR');
  if btrim(coalesce(p_document, '')) = '' then
    delete from public.tournament_player_documents where player_id = p_player_id;
    return;
  end if;
  if length(v_digits) not between 6 and 9 then raise exception 'INVALID_DOCUMENT'; end if;
  insert into public.tournament_player_documents (player_id, document, updated_by)
  values (p_player_id, v_digits, public.current_profile_id())
  on conflict (player_id) do update
     set document = excluded.document, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

-- Los DNI de un plantel, para la pantalla de carga del organizador.
create or replace function public.get_entry_documents(p_entry_id uuid)
returns table (player_id uuid, document text)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  return query
    select d.player_id, d.document
      from public.tournament_player_documents d
      join public.tournament_players p on p.id = d.player_id
     where p.entry_id = p_entry_id;
end;
$$;

-- Datos de las planillas, en el orden pedido. También para el árbitro: es quien
-- controla la identidad en la cancha.
create or replace function public.get_match_sheets(p_match_ids uuid[])
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_tournament uuid;
  v_found      int;
begin
  for v_tournament in
    select distinct m.tournament_id from public.matches m
     where m.id = any(p_match_ids) and m.tournament_id is not null
  loop
    perform public.assert_tournament_staff(v_tournament, 'ARBITRO');
  end loop;
  select count(*) into v_found from public.matches m where m.id = any(p_match_ids) and m.tournament_id is not null;
  if v_found = 0 or v_found <> cardinality(p_match_ids) then raise exception 'MATCH_NOT_FOUND'; end if;

  return (
    select jsonb_agg(jsonb_build_object(
             'match_id', m.id,
             'tournament_name', t.name,
             'division_name', d.name,
             'round_number', r.number,
             'round_name', r.name,
             'stage_kind', s.kind,
             'group_a', ea.group_label,
             'group_b', eb.group_label,
             'scheduled_at', m.scheduled_at,
             'venue_name', m.location,
             'teams', jsonb_build_array(
               jsonb_build_object('side', 'A', 'name', ta.name, 'players', public.entry_sheet_players(ea.id, m.id)),
               jsonb_build_object('side', 'B', 'name', tb.name, 'players', public.entry_sheet_players(eb.id, m.id)))
           ) order by q.pos)
      from unnest(p_match_ids) with ordinality as q(id, pos)
      join public.matches m on m.id = q.id
      join public.tournaments t on t.id = m.tournament_id
      join public.tournament_divisions d on d.id = m.division_id
      join public.tournament_rounds r on r.id = m.round_id
      join public.tournament_stages s on s.id = r.stage_id
      join public.teams ta on ta.id = m.team_a_id
      join public.teams tb on tb.id = m.team_b_id
      left join public.tournament_entries ea on ea.division_id = d.id and ea.team_id = ta.id
      left join public.tournament_entries eb on eb.division_id = d.id and eb.team_id = tb.id);
end;
$$;

-- Interna: un plantel con DNI y suspendidos. No controla permisos: no se expone.
create or replace function public.entry_sheet_players(p_entry_id uuid, p_match_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', p.display_name, 'shirt_number', p.shirt_number, 'document', doc.document,
           'suspended', sus.player_id is not null)
           order by p.shirt_number nulls last, p.display_name), '[]'::jsonb)
    from public.tournament_players p
    left join public.tournament_player_documents doc on doc.player_id = p.id
    left join public.get_match_suspended_players(p_match_id) sus on sus.player_id = p.id
   where p.entry_id = p_entry_id;
$$;

revoke all on function public.set_tournament_player_document(uuid, text), public.get_entry_documents(uuid),
  public.get_match_sheets(uuid[]), public.entry_sheet_players(uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_tournament_player_document(uuid, text), public.get_entry_documents(uuid),
  public.get_match_sheets(uuid[]) to authenticated;

-- ── Baja de cuenta ──────────────────────────────────────────────────────────
-- Mismo cuerpo que 20260929200000 más el borrado del DNI.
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

  UPDATE auth.users SET
    banned_until       = '2999-12-31 23:59:59+00'::timestamptz,
    email              = 'eliminado+' || p_profile_id::text || '@deleted.tornear.app',
    raw_user_meta_data = '{}'::jsonb
  WHERE id = p_auth_user_id;
END;
$function$;
