-- ============================================================================
-- Torneos, tanda 2: nombre con inicial para los jugadores sin cuenta.
--
-- Quien no organiza ve «Juan P.» en vez de «Juan Pérez» cuando el jugador del
-- plantel no tiene cuenta. El nombre completo lo siguen viendo el equipo de
-- trabajo del torneo (cualquier rol) y el capitán o subcapitán de ese equipo.
-- Quien reclama un equipo con su código también lo ve: el código es secreto y
-- tiene que poder encontrarse en la lista.
-- Se recorta en la base, no en la app: la respuesta nunca lleva el apellido.
-- ============================================================================

-- Primera palabra + inicial de la última. Una sola palabra queda igual.
create or replace function public.short_player_name(p_name text)
returns text
language sql immutable
set search_path = ''
as $$
  select case
    when btrim(p_name) = 'Jugador eliminado' or btrim(p_name) !~ '\s' then btrim(p_name)
    else (regexp_split_to_array(btrim(p_name), '\s+'))[1] || ' '
         || upper(left(regexp_replace(btrim(p_name), '^.*\s', ''), 1)) || '.'
  end;
$$;

create or replace function public.can_see_player_names(p_tournament_id uuid, p_team_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.tournament_role(p_tournament_id) is not null or public.is_team_captain(p_team_id);
$$;

revoke all on function public.short_player_name(text) from public, anon, authenticated;
revoke all on function public.can_see_player_names(uuid, uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_division_scorers(p_division_id uuid, p_limit integer DEFAULT 20)
 RETURNS TABLE("position" integer, player_id uuid, display_name text, team_id uuid, team_name text, goals integer, profile_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_view_tournament(public.division_tournament(p_division_id));
  return query
  select (rank() over (order by sum(ev.quantity) desc))::int, tp.id,
         case when tp.profile_id is not null or public.can_see_player_names(m.tournament_id, ev.team_id) then tp.display_name else public.short_player_name(tp.display_name) end,
         ev.team_id, t.name,
         sum(ev.quantity)::int, tp.profile_id
    from public.tournament_match_events ev
    join public.matches m on m.id = ev.match_id
    join public.tournament_players tp on tp.id = ev.player_id
    join public.teams t on t.id = ev.team_id
   where m.division_id = p_division_id and ev.kind = 'GOL'
   group by tp.id, tp.display_name, m.tournament_id, ev.team_id, t.name, tp.profile_id
   order by 6 desc, 3
   limit greatest(p_limit, 1);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_entry_players(p_entry_id uuid)
 RETURNS TABLE(player_id uuid, display_name text, shirt_number smallint, profile_id uuid, goals integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_full boolean;
begin
  perform public.assert_view_tournament(public.entry_tournament(p_entry_id));
  v_full := public.can_see_player_names(public.entry_tournament(p_entry_id),
              (select e.team_id from public.tournament_entries e where e.id = p_entry_id));
  return query
  select p.id, case when p.profile_id is not null or v_full then p.display_name else public.short_player_name(p.display_name) end, p.shirt_number, p.profile_id,
         coalesce((select sum(ev.quantity)::int from public.tournament_match_events ev
                    where ev.player_id = p.id and ev.kind = 'GOL'), 0)
    from public.tournament_players p
   where p.entry_id = p_entry_id
   order by p.shirt_number nulls last, p.display_name;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_tournament_match(p_match_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.matches%rowtype;
  v_div public.tournament_divisions%rowtype;
  v_cap_a boolean;
  v_cap_b boolean;
  v_adm_a boolean;
  v_adm_b boolean;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_view_tournament(v_m.tournament_id);
  select * into v_div from public.tournament_divisions where id = v_m.division_id;
  v_cap_a := public.is_team_captain(v_m.team_a_id);
  v_cap_b := public.is_team_captain(v_m.team_b_id);
  v_adm_a := exists (select 1 from public.team_members where team_id = v_m.team_a_id and profile_id = public.current_profile_id()
                       and role in ('CAPITAN','SUBCAPITAN','DIRECTOR_TECNICO'));
  v_adm_b := exists (select 1 from public.team_members where team_id = v_m.team_b_id and profile_id = public.current_profile_id()
                       and role in ('CAPITAN','SUBCAPITAN','DIRECTOR_TECNICO'));
  return jsonb_build_object(
    'control', jsonb_build_object(
      'result_mode', v_div.result_mode,
      'checkin_required', v_div.checkin_required,
      -- Lado que carga este usuario como capitán (null si no es capitán o lo es de los dos).
      'my_captain_side', case when v_cap_a and not v_cap_b then 'A' when v_cap_b and not v_cap_a then 'B' end,
      'my_checkin_side', case when v_adm_a and not v_adm_b then 'A' when v_adm_b and not v_adm_a then 'B' end,
      'proposal_count', (select count(*) from public.tournament_result_proposals p where p.match_id = v_m.id),
      'my_proposal', exists (select 1 from public.tournament_result_proposals p
                              where p.match_id = v_m.id
                                and p.team_id = case when v_cap_a then v_m.team_a_id when v_cap_b then v_m.team_b_id end),
      'checkins', coalesce((select jsonb_agg(case when c.team_id = v_m.team_a_id then 'A' else 'B' end)
                              from public.tournament_checkins c where c.match_id = v_m.id), '[]'::jsonb)),
    'match', jsonb_build_object(
      'id', v_m.id, 'status', v_m.status, 'scheduled_at', v_m.scheduled_at, 'venue_id', v_m.venue_id,
      'venue_name', v_m.location, 'match_type', v_m.match_type, 'tournament_id', v_m.tournament_id,
      'division_id', v_m.division_id,
      'goals_a', (select goals_scored from public.match_results where match_id = v_m.id and team_id = v_m.team_a_id),
      'goals_b', (select goals_scored from public.match_results where match_id = v_m.id and team_id = v_m.team_b_id),
      'penalties_a', v_m.penalties_a, 'penalties_b', v_m.penalties_b,
      'stage_kind', (select s.kind from public.tournament_rounds r join public.tournament_stages s on s.id = r.stage_id where r.id = v_m.round_id),
      'round_name', (select r.name from public.tournament_rounds r where r.id = v_m.round_id),
      'tournament_name', (select t.name from public.tournaments t where t.id = v_m.tournament_id),
      'tournament_shield', (select t.shield_url from public.tournaments t where t.id = v_m.tournament_id),
      'division_name', (select d.name from public.tournament_divisions d where d.id = v_m.division_id)),
    'teams', (select jsonb_agg(jsonb_build_object(
                'side', x.side, 'team_id', t.id, 'name', t.name, 'shield_url', t.shield_url,
                'players', coalesce((select jsonb_agg(jsonb_build_object(
                              'player_id', p.id, 'display_name', case when p.profile_id is not null or x.full_names then p.display_name else public.short_player_name(p.display_name) end,
                              'shirt_number', p.shirt_number, 'profile_id', p.profile_id)
                              order by p.shirt_number nulls last, p.display_name)
                            from public.tournament_entries e join public.tournament_players p on p.entry_id = e.id
                           where e.division_id = v_m.division_id and e.team_id = t.id), '[]'::jsonb)) order by x.side)
              from (select s.side, s.tid, public.can_see_player_names(v_m.tournament_id, s.tid) as full_names
                      from (values ('A', v_m.team_a_id), ('B', v_m.team_b_id)) s(side, tid)) x
              join public.teams t on t.id = x.tid),
    'events', coalesce((select jsonb_agg(jsonb_build_object('player_id', ev.player_id, 'team_id', ev.team_id,
                                                            'kind', ev.kind, 'quantity', ev.quantity))
                          from public.tournament_match_events ev where ev.match_id = v_m.id), '[]'::jsonb),
    'can_load', public.tournament_role(v_m.tournament_id) is not null
                and not exists (select 1 from public.team_members m
                                 where m.team_id in (v_m.team_a_id, v_m.team_b_id)
                                   and m.profile_id = public.current_profile_id()));
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_division_sanctions(p_division_id uuid)
 RETURNS TABLE(id uuid, kind text, source text, team_id uuid, team_name text, player_id uuid, player_name text, matches integer, served integer, remaining integer, points integer, reason text, source_match_id uuid, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.assert_view_tournament(public.division_tournament(p_division_id));
  return query
    select s.id, s.kind, s.source, s.team_id, t.name, s.player_id,
           case when tp.profile_id is not null or public.can_see_player_names(public.division_tournament(p_division_id), s.team_id) then tp.display_name else public.short_player_name(tp.display_name) end,
           s.matches::int, case when s.kind = 'SUSPENSION' then least(s.matches, public.sanction_served(s)) end,
           case when s.kind = 'SUSPENSION' then greatest(0, s.matches - public.sanction_served(s)) end,
           s.points::int, s.reason, s.source_match_id, s.created_at
      from public.tournament_sanctions s
      join public.teams t on t.id = s.team_id
      left join public.tournament_players tp on tp.id = s.player_id
     where s.division_id = p_division_id
     order by s.starts_at desc, s.created_at desc;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_match_proposals(p_match_id uuid)
 RETURNS TABLE(team_id uuid, team_name text, submitted_by_name text, goals_a integer, goals_b integer, wo text, penalties_a integer, penalties_b integer, events jsonb, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  if public.tournament_role(v_m.tournament_id) is null
     and not public.is_team_captain(v_m.team_a_id) and not public.is_team_captain(v_m.team_b_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  return query
    select p.team_id, t.name, coalesce(nullif(btrim(pr.full_name), ''), pr.username),
           p.goals_a::int, p.goals_b::int, p.wo, p.penalties_a::int, p.penalties_b::int,
           coalesce((select jsonb_agg(jsonb_build_object(
                       'player_id', tp.id, 'player_name', case when tp.profile_id is not null or public.can_see_player_names(v_m.tournament_id, (select e.team_id from public.tournament_entries e where e.id = tp.entry_id)) then tp.display_name else public.short_player_name(tp.display_name) end, 'kind', x->>'kind',
                       'quantity', coalesce((x->>'quantity')::int, 1)))
                       from jsonb_array_elements(p.events) x
                       join public.tournament_players tp on tp.id = (x->>'player_id')::uuid), '[]'::jsonb),
           p.created_at
      from public.tournament_result_proposals p
      join public.teams t on t.id = p.team_id
      left join public.profiles pr on pr.id = p.submitted_by
     where p.match_id = p_match_id
     order by p.created_at;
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
               'player_id', p.id, 'display_name', case when p.profile_id is not null or public.can_see_player_names(v_tid, v_team.id) then p.display_name else public.short_player_name(p.display_name) end, 'shirt_number', p.shirt_number,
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
$function$;

CREATE OR REPLACE FUNCTION public.resolve_tournament_player_claim(p_claim_id uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
         else 'No te aprobaron como ' || public.short_player_name(v_p.display_name) || '. Si es un error, hablá con el organizador.' end,
    'tornear://tournament/team/' || v_p.entry_id);
end;
$function$;
