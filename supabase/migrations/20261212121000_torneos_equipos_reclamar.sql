-- Torneos · etapa 4 (comunidad): logos propios, ficha del equipo en el torneo,
-- reclamar equipos «solo torneo» con un código y reclamar jugadores del plantel.
--
-- * Logos: el organizador sube la foto (bucket `shields`, carpeta tournaments/)
--   o elige un escudo prediseñado, para el torneo y para los equipos sin cuenta.
-- * Reclamar equipo: cada equipo «solo torneo» tiene un código. Quien lo usa
--   pasa a ser su capitán, el equipo deja de ser «solo torneo» y aparece en el
--   ranking con el puntaje que juntó (D-85). Puede decir cuál del plantel es él.
-- * Reclamar jugador: «Soy yo» sobre un nombre del plantel; lo aprueba el staff
--   (organizador o administrador) o el capitán/subcapitán del equipo si ya está
--   en la app. Al aprobarse, el nombre queda unido al perfil con sus goles.
-- * Avisos: ANUNCIO con data {kind:'tournament', url} (la app abre la url).

alter table public.teams add column claim_code text unique;
comment on column public.teams.claim_code is
  'Código para reclamar un equipo «solo torneo» (etapa 4). Se genera al verlo el staff; se borra al reclamarlo.';

create table public.tournament_player_claims (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null references public.tournament_players(id) on delete cascade,
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  status      text not null default 'PENDIENTE' check (status in ('PENDIENTE','APROBADA','RECHAZADA')),
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (player_id, profile_id)
);
create index tournament_player_claims_profile_idx on public.tournament_player_claims (profile_id);
create index tournament_player_claims_pending_idx on public.tournament_player_claims (player_id) where status = 'PENDIENTE';
alter table public.tournament_player_claims enable row level security;
revoke all on public.tournament_player_claims from anon, authenticated;

-- ── Ayudas ───────────────────────────────────────────────────────────────────
create or replace function public.tournament_claim_code()
returns text
language plpgsql volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.teams t where t.claim_code = v_code);
  end loop;
  return v_code;
end;
$$;

create or replace function public.valid_tournament_shield(p_path text)
returns boolean
language sql immutable
set search_path = ''
as $$
  select p_path is null or p_path like 'presets/%' or p_path like 'tournaments/%';
$$;

-- Organizador y administradores del torneo (quienes validan y aprueban).
create or replace function public.tournament_manager_ids(p_tournament_id uuid)
returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(s.profile_id), '{}')
    from public.tournament_staff s
   where s.tournament_id = p_tournament_id and s.role in ('ORGANIZADOR','ADMINISTRADOR');
$$;

-- Capitanes y subcapitanes de un equipo.
create or replace function public.team_captain_ids(p_team_id uuid)
returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(m.profile_id), '{}')
    from public.team_members m
   where m.team_id = p_team_id and m.role in ('CAPITAN','SUBCAPITAN');
$$;

-- Aviso de torneo: ANUNCIO con la url que abre la app. No se avisa a quien
-- hizo la acción. Respeta el modo silencioso (cargas de fechas viejas).
create or replace function public.notify_tournament_profiles(
  p_profiles uuid[], p_title text, p_body text, p_url text)
returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  if coalesce(current_setting('tornear.silent_match_notifications', true), '') = 'on' then
    return 0;
  end if;
  insert into public.notifications (profile_id, type, title, body, data, is_read)
  select distinct x, 'ANUNCIO'::public.notification_type, p_title, p_body,
         jsonb_build_object('kind', 'tournament', 'url', p_url), false
    from unnest(p_profiles) x
   where x is not null and x is distinct from public.current_profile_id();
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.tournament_claim_code() from public, anon, authenticated;
revoke all on function public.tournament_manager_ids(uuid) from public, anon, authenticated;
revoke all on function public.team_captain_ids(uuid) from public, anon, authenticated;
revoke all on function public.notify_tournament_profiles(uuid[], text, text, text) from public, anon, authenticated;

-- ── Logos ────────────────────────────────────────────────────────────────────
-- Nombre y escudo de un equipo «solo torneo» (ADMINISTRADOR+). Los equipos que
-- ya están en la app los edita su capitán desde la app.
create or replace function public.update_tournament_team(p_entry_id uuid, p_name text, p_shield_url text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_team public.teams%rowtype;
begin
  perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  select t.* into v_team from public.tournament_entries e join public.teams t on t.id = e.team_id where e.id = p_entry_id;
  if v_team.id is null then raise exception 'ENTRY_NOT_FOUND'; end if;
  if not v_team.tournament_only then raise exception 'TEAM_HAS_OWNER'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'INVALID_NAME'; end if;
  if not public.valid_tournament_shield(p_shield_url) then raise exception 'INVALID_SHIELD'; end if;
  update public.teams set name = btrim(p_name), shield_url = p_shield_url, updated_at = now() where id = v_team.id;
end;
$$;

-- ── Ficha del equipo dentro del torneo ───────────────────────────────────────
-- Plantel con goles, quién es el usuario, los pedidos «Soy yo» que puede
-- resolver y, para el staff, el código para reclamar el equipo.
create or replace function public.get_tournament_entry(p_entry_id uuid)
returns jsonb
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  v_me     uuid := public.current_profile_id();
  v_tid    uuid := public.entry_tournament(p_entry_id);
  v_role   public.tournament_staff_role;
  v_team   public.teams%rowtype;
  v_entry  public.tournament_entries%rowtype;
  v_manage boolean;
begin
  if v_tid is null then raise exception 'ENTRY_NOT_FOUND'; end if;
  perform public.assert_view_tournament(v_tid);
  v_role := public.tournament_role(v_tid);
  select * into v_entry from public.tournament_entries where id = p_entry_id;
  select * into v_team from public.teams where id = v_entry.team_id;

  if v_team.tournament_only and v_team.claim_code is null and v_role in ('ORGANIZADOR','ADMINISTRADOR') then
    update public.teams set claim_code = public.tournament_claim_code() where id = v_team.id
    returning * into v_team;
  end if;

  v_manage := coalesce(v_role in ('ORGANIZADOR','ADMINISTRADOR'), false)
              or coalesce(v_me = any (public.team_captain_ids(v_team.id)), false);

  return jsonb_build_object(
    'entry_id', v_entry.id, 'tournament_id', v_tid, 'division_id', v_entry.division_id,
    'group_label', v_entry.group_label, 'status', v_entry.status,
    'team', jsonb_build_object('id', v_team.id, 'name', v_team.name, 'shield_url', v_team.shield_url,
                               'tournament_only', v_team.tournament_only),
    'claim_code', case when v_role in ('ORGANIZADOR','ADMINISTRADOR') then v_team.claim_code end,
    'can_manage', v_manage,
    'is_member', exists (select 1 from public.team_members m where m.team_id = v_team.id and m.profile_id = v_me),
    'my_player_id', (select p.id from public.tournament_players p where p.entry_id = v_entry.id and p.profile_id = v_me limit 1),
    'my_pending_player_id', (select c.player_id from public.tournament_player_claims c
                               join public.tournament_players p on p.id = c.player_id
                              where p.entry_id = v_entry.id and c.profile_id = v_me and c.status = 'PENDIENTE' limit 1),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'player_id', p.id, 'display_name', p.display_name, 'shirt_number', p.shirt_number,
               'linked', p.profile_id is not null,
               'username', (select pr.username from public.profiles pr where pr.id = p.profile_id),
               'goals', coalesce((select sum(ev.quantity) from public.tournament_match_events ev
                                   where ev.player_id = p.id and ev.kind = 'GOL'), 0),
               'mvps', coalesce((select sum(ev.quantity) from public.tournament_match_events ev
                                  where ev.player_id = p.id and ev.kind = 'MVP'), 0))
             order by p.shirt_number nulls last, p.display_name)
        from public.tournament_players p where p.entry_id = v_entry.id), '[]'::jsonb),
    'claims', case when v_manage then coalesce((
      select jsonb_agg(jsonb_build_object(
               'claim_id', c.id, 'player_id', p.id, 'player_name', p.display_name,
               'profile_id', pr.id, 'username', pr.username,
               'full_name', pr.full_name, 'avatar_url', pr.avatar_url, 'created_at', c.created_at)
             order by c.created_at)
        from public.tournament_player_claims c
        join public.tournament_players p on p.id = c.player_id
        join public.profiles pr on pr.id = c.profile_id
       where p.entry_id = v_entry.id and c.status = 'PENDIENTE'), '[]'::jsonb) else '[]'::jsonb end);
end;
$$;

-- ── Reclamar un equipo con su código ─────────────────────────────────────────
create or replace function public.find_team_by_claim_code(p_code text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_team public.teams%rowtype;
begin
  if public.current_profile_id() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_team from public.teams
   where claim_code = upper(btrim(p_code)) and tournament_only;
  if v_team.id is null then raise exception 'INVALID_CLAIM_CODE'; end if;
  return jsonb_build_object(
    'team', jsonb_build_object('id', v_team.id, 'name', v_team.name, 'shield_url', v_team.shield_url),
    'tournaments', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'shield_url', t.shield_url, 'division', d.name))
        from public.tournament_entries e
        join public.tournament_divisions d on d.id = e.division_id
        join public.tournaments t on t.id = d.tournament_id
       where e.team_id = v_team.id), '[]'::jsonb),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('player_id', p.id, 'display_name', p.display_name, 'shirt_number', p.shirt_number)
               order by p.shirt_number nulls last, p.display_name)
        from public.tournament_players p
        join public.tournament_entries e on e.id = p.entry_id
       where e.team_id = v_team.id and p.profile_id is null), '[]'::jsonb));
end;
$$;

-- p_player_id: el nombre del plantel que es quien reclama (opcional).
create or replace function public.claim_tournament_team(p_code text, p_player_id uuid default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_me   uuid := public.current_profile_id();
  v_team public.teams%rowtype;
  r      record;
begin
  if v_me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_team from public.teams
   where claim_code = upper(btrim(p_code)) and tournament_only
   for update;
  if v_team.id is null then raise exception 'INVALID_CLAIM_CODE'; end if;

  if p_player_id is not null then
    update public.tournament_players p set profile_id = v_me
      from public.tournament_entries e
     where p.id = p_player_id and e.id = p.entry_id and e.team_id = v_team.id and p.profile_id is null;
    if not found then raise exception 'PLAYER_NOT_FOUND'; end if;
  end if;

  update public.teams set tournament_only = false, claim_code = null, updated_at = now() where id = v_team.id;
  insert into public.team_members (team_id, profile_id, role) values (v_team.id, v_me, 'CAPITAN');

  for r in
    select distinct d.tournament_id from public.tournament_entries e
      join public.tournament_divisions d on d.id = e.division_id where e.team_id = v_team.id
  loop
    perform public.notify_tournament_profiles(public.tournament_manager_ids(r.tournament_id),
      '🛡️ Reclamaron un equipo',
      v_team.name || ' ya está en TorneAR: su capitán lo reclamó con el código.',
      'tornear://organizer/' || r.tournament_id);
  end loop;
  return v_team.id;
end;
$$;

-- ── «Soy yo»: reclamar un jugador del plantel ────────────────────────────────
create or replace function public.request_tournament_player_claim(p_player_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_me    uuid := public.current_profile_id();
  v_p     public.tournament_players%rowtype;
  v_team  uuid;
  v_tid   uuid;
  v_id    uuid;
  v_name  text;
begin
  if v_me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_p from public.tournament_players where id = p_player_id;
  if v_p.id is null then raise exception 'PLAYER_NOT_FOUND'; end if;
  v_tid := public.entry_tournament(v_p.entry_id);
  perform public.assert_view_tournament(v_tid);
  if v_p.profile_id is not null then raise exception 'ALREADY_LINKED'; end if;
  if exists (select 1 from public.tournament_players p
              where p.entry_id = v_p.entry_id and p.profile_id = v_me
                and exists (select 1 from public.tournament_match_events ev where ev.player_id = p.id)) then
    raise exception 'ALREADY_IN_TEAM';
  end if;
  if exists (select 1 from public.tournament_player_claims c join public.tournament_players p on p.id = c.player_id
              where p.entry_id = v_p.entry_id and c.profile_id = v_me and c.status = 'PENDIENTE' and c.player_id <> p_player_id) then
    raise exception 'CLAIM_PENDING';
  end if;

  insert into public.tournament_player_claims (player_id, profile_id)
  values (p_player_id, v_me)
  on conflict (player_id, profile_id)
    do update set status = 'PENDIENTE', resolved_by = null, resolved_at = null, created_at = now()
  returning id into v_id;

  select e.team_id into v_team from public.tournament_entries e where e.id = v_p.entry_id;
  select coalesce(nullif(btrim(full_name), ''), username) into v_name from public.profiles where id = v_me;
  perform public.notify_tournament_profiles(
    public.tournament_manager_ids(v_tid) || public.team_captain_ids(v_team),
    '🙋 ¿Es ' || v_p.display_name || '?',
    v_name || ' dice que es ' || v_p.display_name || ' en el plantel. Aprobalo o rechazalo.',
    'tornear://tournament/team/' || v_p.entry_id);
  return v_id;
end;
$$;

create or replace function public.resolve_tournament_player_claim(p_claim_id uuid, p_approve boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_me   uuid := public.current_profile_id();
  v_c    public.tournament_player_claims%rowtype;
  v_p    public.tournament_players%rowtype;
  v_team uuid;
  v_tid  uuid;
  v_old  uuid;
begin
  select * into v_c from public.tournament_player_claims where id = p_claim_id for update;
  if v_c.id is null or v_c.status <> 'PENDIENTE' then raise exception 'CLAIM_NOT_FOUND'; end if;
  select * into v_p from public.tournament_players where id = v_c.player_id for update;
  select e.team_id into v_team from public.tournament_entries e where e.id = v_p.entry_id;
  v_tid := public.entry_tournament(v_p.entry_id);
  if not (coalesce(public.tournament_role(v_tid) in ('ORGANIZADOR','ADMINISTRADOR'), false)
          or coalesce(v_me = any (public.team_captain_ids(v_team)), false)) then
    raise exception 'NOT_ALLOWED';
  end if;

  if p_approve then
    if v_p.profile_id is not null then raise exception 'ALREADY_LINKED'; end if;
    -- Si ya tenía un lugar en el plantel sin partidos (lo sumó la app al unirse
    -- al equipo), ese lugar se borra y queda el nombre con su historia.
    select p.id into v_old from public.tournament_players p
     where p.entry_id = v_p.entry_id and p.profile_id = v_c.profile_id;
    if v_old is not null then
      if exists (select 1 from public.tournament_match_events ev where ev.player_id = v_old) then
        raise exception 'ALREADY_IN_TEAM';
      end if;
      delete from public.tournament_players where id = v_old;
    end if;
    update public.tournament_players set profile_id = v_c.profile_id where id = v_p.id;
    update public.tournament_player_claims set status = 'RECHAZADA', resolved_by = v_me, resolved_at = now()
     where player_id = v_p.id and id <> v_c.id and status = 'PENDIENTE';
  end if;
  update public.tournament_player_claims
     set status = case when p_approve then 'APROBADA' else 'RECHAZADA' end, resolved_by = v_me, resolved_at = now()
   where id = v_c.id;

  perform public.notify_tournament_profiles(array[v_c.profile_id],
    case when p_approve then '✅ Ya sos ' || v_p.display_name else 'Tu pedido no se aprobó' end,
    case when p_approve then 'Tus goles y partidos del torneo ya están en tu perfil.'
         else 'No te aprobaron como ' || v_p.display_name || '. Si es un error, hablá con el organizador.' end,
    'tornear://tournament/team/' || v_p.entry_id);
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'update_tournament_team(uuid, text, text)', 'get_tournament_entry(uuid)', 'find_team_by_claim_code(text)',
    'claim_tournament_team(text, uuid)', 'request_tournament_player_claim(uuid)',
    'resolve_tournament_player_claim(uuid, boolean)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
