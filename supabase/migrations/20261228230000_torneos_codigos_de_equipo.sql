-- Los códigos de equipo pasan a su propia tabla, que solo usan las funciones,
-- y la capitanía de un equipo de torneo se toma únicamente con el código.
-- teams.claim_code queda sin uso (se borra más adelante).

create table public.team_claim_codes (
  team_id    uuid primary key references public.teams(id) on delete cascade,
  code       text not null unique,
  created_at timestamptz not null default now()
);
alter table public.team_claim_codes enable row level security;
revoke all on public.team_claim_codes from public, anon, authenticated;

insert into public.team_claim_codes (team_id, code)
select id, claim_code from public.teams where claim_code is not null and tournament_only;

drop trigger trg_log_used_team_claim_code on public.teams;
drop function public.log_used_team_claim_code();
update public.teams set claim_code = null where claim_code is not null;

CREATE OR REPLACE FUNCTION public.tournament_claim_code()
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.team_claim_codes k where k.code = v_code
                     union all select 1 from public.used_team_claim_codes u where u.code = v_code);
  end loop;
  return v_code;
end;
$function$;

CREATE OR REPLACE FUNCTION public.find_team_by_claim_code(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_team public.teams%rowtype;
begin
  if public.current_profile_id() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select t.* into v_team from public.teams t
    join public.team_claim_codes k on k.team_id = t.id
   where k.code = upper(btrim(p_code)) and t.tournament_only;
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
       where e.team_id = v_team.id and p.profile_id is null and p.left_at is null), '[]'::jsonb));
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_tournament_team(p_code text, p_player_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me   uuid := public.current_profile_id();
  v_team public.teams%rowtype;
  v_name text;
  r      record;
begin
  if v_me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select t.* into v_team from public.teams t
   where t.tournament_only
     and t.id = (select k.team_id from public.team_claim_codes k where k.code = upper(btrim(p_code)))
     for update;
  if v_team.id is null then raise exception 'INVALID_CLAIM_CODE'; end if;

  if p_player_id is not null then
    update public.tournament_players p set profile_id = v_me
      from public.tournament_entries e
     where p.id = p_player_id and e.id = p.entry_id and e.team_id = v_team.id and p.profile_id is null
    returning p.display_name into v_name;
    if not found then raise exception 'PLAYER_NOT_FOUND'; end if;

    -- Los «Soy yo» de quien reclama, en este equipo: el del jugador elegido se
    -- aprueba, los demás se cierran.
    update public.tournament_player_claims c
       set status = case when c.player_id = p_player_id then 'APROBADA' else 'RECHAZADA' end,
           resolved_by = v_me, resolved_at = now()
      from public.tournament_players p
      join public.tournament_entries e on e.id = p.entry_id
     where c.player_id = p.id and e.team_id = v_team.id
       and c.profile_id = v_me and c.status = 'PENDIENTE';

    -- Los de otras personas por el jugador elegido: ese nombre ya tiene dueño.
    for r in
      update public.tournament_player_claims c
         set status = 'RECHAZADA', resolved_by = v_me, resolved_at = now()
       where c.player_id = p_player_id and c.profile_id <> v_me and c.status = 'PENDIENTE'
      returning c.profile_id
    loop
      perform public.notify_tournament_profiles(array[r.profile_id],
        'Tu pedido no se aprobó',
        'No te aprobaron como ' || public.short_player_name(v_name) || '. Si es un error, hablá con el organizador.',
        'tornear://tournament/team/' || (select entry_id from public.tournament_players where id = p_player_id));
    end loop;
  end if;

  update public.teams set tournament_only = false, updated_at = now() where id = v_team.id;
  delete from public.team_claim_codes where team_id = v_team.id;
  insert into public.used_team_claim_codes (code, team_id) values (upper(btrim(p_code)), v_team.id)
  on conflict (code) do update set team_id = excluded.team_id, used_at = now();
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
$function$;

CREATE OR REPLACE FUNCTION public.get_tournament_entry(p_entry_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me     uuid := public.current_profile_id();
  v_tid    uuid := public.entry_tournament(p_entry_id);
  v_role   public.tournament_staff_role;
  v_team   public.teams%rowtype;
  v_entry  public.tournament_entries%rowtype;
  v_manage boolean;
  v_code   text;
begin
  if v_tid is null then raise exception 'ENTRY_NOT_FOUND'; end if;
  perform public.assert_view_tournament(v_tid);
  v_role := public.tournament_role(v_tid);
  select * into v_entry from public.tournament_entries where id = p_entry_id;
  select * into v_team from public.teams where id = v_entry.team_id;

  if v_team.tournament_only and v_role in ('ORGANIZADOR','ADMINISTRADOR') then
    insert into public.team_claim_codes (team_id, code) values (v_team.id, public.tournament_claim_code())
    on conflict (team_id) do nothing;
    select c.code into v_code from public.team_claim_codes c where c.team_id = v_team.id;
  end if;

  v_manage := coalesce(v_role in ('ORGANIZADOR','ADMINISTRADOR'), false)
              or coalesce(v_me = any (public.team_captain_ids(v_team.id)), false);

  return jsonb_build_object(
    'entry_id', v_entry.id, 'tournament_id', v_tid, 'division_id', v_entry.division_id,
    'group_label', v_entry.group_label, 'status', v_entry.status,
    'team', jsonb_build_object('id', v_team.id, 'name', v_team.name, 'shield_url', v_team.shield_url,
                               'tournament_only', v_team.tournament_only),
    'claim_code', v_code,
    'can_manage', v_manage,
    'can_edit_roster', coalesce(public.roster_access(p_entry_id) in ('STAFF', 'CAPITAN'), false),
    'roster_open', (select d.roster_open from public.tournament_divisions d where d.id = v_entry.division_id),
    'is_member', exists (select 1 from public.team_members m where m.team_id = v_team.id and m.profile_id = v_me),
    'my_player_id', (select p.id from public.tournament_players p where p.entry_id = v_entry.id and p.profile_id = v_me limit 1),
    'my_pending_player_id', (select c.player_id from public.tournament_player_claims c
                               join public.tournament_players p on p.id = c.player_id
                              where p.entry_id = v_entry.id and c.profile_id = v_me and c.status = 'PENDIENTE' limit 1),
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'player_id', p.id, 'display_name', case when p.profile_id is not null or public.can_see_player_names(v_tid, v_team.id) then p.display_name else public.short_player_name(p.display_name) end, 'shirt_number', p.shirt_number,
               'linked', p.profile_id is not null,
               'username', (select pr.username from public.profiles pr where pr.id = p.profile_id),
               'goals', coalesce((select sum(ev.quantity) from public.tournament_match_events ev
                                   where ev.player_id = p.id and ev.kind = 'GOL'), 0),
               'mvps', coalesce((select sum(ev.quantity) from public.tournament_match_events ev
                                  where ev.player_id = p.id and ev.kind = 'MVP'), 0))
             order by p.shirt_number nulls last, p.display_name)
        from public.tournament_players p where p.entry_id = v_entry.id and p.left_at is null), '[]'::jsonb),
    'left_players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'player_id', p.id, 'display_name', case when p.profile_id is not null or public.can_see_player_names(v_tid, v_team.id) then p.display_name else public.short_player_name(p.display_name) end,
               'goals', coalesce((select sum(ev.quantity) from public.tournament_match_events ev
                                   where ev.player_id = p.id and ev.kind = 'GOL'), 0))
             order by p.display_name)
        from public.tournament_players p where p.entry_id = v_entry.id and p.left_at is not null), '[]'::jsonb),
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
$function$;

alter policy team_members_insert_bootstrap_or_from_request on public.team_members
with check (
  (
    role = 'CAPITAN'::public.team_role
    and exists (select 1 from public.profiles p
                 where p.id = team_members.profile_id and p.auth_user_id = (select auth.uid()))
    and exists (select 1 from public.teams t
                 where t.id = team_members.team_id and not t.tournament_only)
    and not exists (select 1 from public.team_members tm where tm.team_id = team_members.team_id)
  )
  or (
    role = any (array['JUGADOR'::public.team_role, 'SUBCAPITAN'::public.team_role, 'DIRECTOR_TECNICO'::public.team_role])
    and exists (select 1 from public.team_members tm_admin
                  join public.profiles p_admin on p_admin.id = tm_admin.profile_id
                 where tm_admin.team_id = team_members.team_id
                   and p_admin.auth_user_id = (select auth.uid())
                   and tm_admin.role = any (array['CAPITAN'::public.team_role, 'SUBCAPITAN'::public.team_role]))
    and exists (select 1 from public.team_join_requests r
                 where r.team_id = team_members.team_id and r.profile_id = team_members.profile_id
                   and r.status = any (array['PENDIENTE'::public.join_request_status, 'ACEPTADA'::public.join_request_status]))
  )
);
