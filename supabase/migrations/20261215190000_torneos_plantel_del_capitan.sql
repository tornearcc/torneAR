-- ============================================================================
-- Torneos, tanda 4 (D-88): el capitán maneja el plantel de su equipo.
--
-- · Cada división tiene máximo de jugadores y plantel abierto o cerrado. Los dos
--   topes son para el capitán; el organizador edita siempre.
-- · Entrar al equipo ya no suma al torneo: se elimina el trigger.
-- · Un jugador con goles, tarjetas o sanciones se da de baja (left_at) en vez de
--   borrarse. Su DNI sí se borra.
-- · El capitán carga el DNI pero nunca lo lee: la base solo le dice si hay uno.
-- · No entra ningún DNI que pueda ser de un menor (D-86).
-- Las firmas no cambian: la app sin actualizar sigue andando.
-- ============================================================================

alter table public.tournament_divisions
  add column max_roster  int check (max_roster is null or max_roster between 1 and 60),
  add column roster_open boolean not null default true;
comment on column public.tournament_divisions.max_roster is 'Máximo de jugadores por plantel para el capitán. null = sin máximo.';
comment on column public.tournament_divisions.roster_open is 'Si los capitanes pueden cambiar su plantel. El organizador puede siempre.';

alter table public.tournament_players add column left_at timestamptz;
comment on column public.tournament_players.left_at is 'Dado de baja del plantel: conserva goles, tarjetas y sanciones. null = activo.';

drop trigger trg_team_members_join_tournaments on public.team_members;
drop function public.trg_team_member_join_tournaments();

-- ── Permisos ─────────────────────────────────────────────────────────────────
-- STAFF: edita siempre. CAPITAN: edita ahora. CERRADO: es el capitán, pero el
-- plantel está cerrado (o el torneo terminó, o el equipo no está adentro).
create or replace function public.roster_access(p_entry_id uuid)
returns text
language sql stable security definer
set search_path = ''
as $$
  select case
    when public.tournament_role(t.id) in ('ORGANIZADOR','ADMINISTRADOR') then 'STAFF'
    when not public.is_team_captain(e.team_id) then null
    when d.roster_open and e.status = 'ACEPTADO' and t.status not in ('FINALIZADO','CANCELADO') then 'CAPITAN'
    else 'CERRADO'
  end
    from public.tournament_entries e
    join public.tournament_divisions d on d.id = e.division_id
    join public.tournaments t on t.id = d.tournament_id
   where e.id = p_entry_id;
$$;

create or replace function public.assert_roster_edit(p_entry_id uuid)
returns text
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_access text := public.roster_access(p_entry_id);
begin
  if v_access is null then raise exception 'NOT_STAFF'; end if;
  if v_access = 'CERRADO' then raise exception 'ROSTER_CLOSED'; end if;
  return v_access;
end;
$$;

-- Un lugar más: el capitán respeta el máximo. Bloquea la entrada para que dos
-- altas a la vez no lo pasen.
create or replace function public.assert_roster_slot(p_entry_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_access text;
  v_max    int;
begin
  perform 1 from public.tournament_entries where id = p_entry_id for update;
  v_access := public.assert_roster_edit(p_entry_id);
  if v_access = 'STAFF' then return; end if;
  select d.max_roster into v_max
    from public.tournament_entries e join public.tournament_divisions d on d.id = e.division_id
   where e.id = p_entry_id;
  if v_max is not null and (select count(*) from public.tournament_players p
                             where p.entry_id = p_entry_id and p.left_at is null) >= v_max then
    raise exception 'ROSTER_FULL';
  end if;
end;
$$;

-- Goles, tarjetas, sanciones o un resultado cargado por un capitán que lo nombra.
create or replace function public.tournament_player_has_history(p_player_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.tournament_match_events ev where ev.player_id = p_player_id)
      or exists (select 1 from public.tournament_sanctions s where s.player_id = p_player_id)
      or exists (select 1 from public.tournament_sanction_overrides o where o.player_id = p_player_id)
      or exists (select 1 from public.tournament_players p
                   join public.tournament_entries e on e.id = p.entry_id
                   join public.matches m on m.division_id = e.division_id
                   join public.tournament_result_proposals r on r.match_id = m.id
                  where p.id = p_player_id
                    and r.events @> jsonb_build_array(jsonb_build_object('player_id', p_player_id)));
$$;

-- ── Altas, cambios y bajas ───────────────────────────────────────────────────
create or replace function public.add_tournament_player(p_entry_id uuid, p_display_name text, p_shirt_number smallint default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_roster_slot(p_entry_id);
  insert into public.tournament_players (entry_id, display_name, shirt_number)
  values (p_entry_id, btrim(p_display_name), p_shirt_number)
  returning id into v_id;
  return v_id;
end;
$$;

-- Suma a un integrante del equipo. Si estaba dado de baja, vuelve con su historia.
create or replace function public.add_member_to_roster(p_entry_id uuid, p_profile_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id   uuid;
  v_left timestamptz;
begin
  perform public.assert_roster_slot(p_entry_id);
  if not exists (select 1 from public.team_members m join public.tournament_entries e on e.team_id = m.team_id
                  where e.id = p_entry_id and m.profile_id = p_profile_id) then
    raise exception 'NOT_TEAM_MEMBER';
  end if;
  select id, left_at into v_id, v_left from public.tournament_players
   where entry_id = p_entry_id and profile_id = p_profile_id;
  if v_id is not null then
    if v_left is null then raise exception 'ALREADY_IN_ROSTER'; end if;
    update public.tournament_players set left_at = null where id = v_id;
    return v_id;
  end if;
  insert into public.tournament_players (entry_id, profile_id, display_name)
  select p_entry_id, p.id, coalesce(nullif(btrim(p.full_name), ''), p.username)
    from public.profiles p where p.id = p_profile_id
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.restore_tournament_player(p_player_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_entry uuid;
begin
  select entry_id into v_entry from public.tournament_players where id = p_player_id and left_at is not null;
  if v_entry is null then raise exception 'PLAYER_NOT_FOUND'; end if;
  perform public.assert_roster_slot(v_entry);
  update public.tournament_players set left_at = null where id = p_player_id;
end;
$$;

create or replace function public.update_tournament_player(p_player_id uuid, p_display_name text, p_shirt_number smallint)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_p public.tournament_players%rowtype;
begin
  select * into v_p from public.tournament_players where id = p_player_id;
  if v_p.id is null then raise exception 'PLAYER_NOT_FOUND'; end if;
  -- El capitán no le cambia el nombre a quien ya jugó: sería jugar con el nombre de otro.
  if public.assert_roster_edit(v_p.entry_id) = 'CAPITAN'
     and btrim(p_display_name) <> v_p.display_name
     and (v_p.profile_id is not null or public.tournament_player_has_history(p_player_id)) then
    raise exception 'PLAYER_NAME_LOCKED';
  end if;
  update public.tournament_players
     set display_name = btrim(p_display_name), shirt_number = p_shirt_number
   where id = p_player_id;
end;
$$;

create or replace function public.remove_tournament_player(p_player_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_entry uuid;
begin
  select entry_id into v_entry from public.tournament_players where id = p_player_id for update;
  if v_entry is null then raise exception 'PLAYER_NOT_FOUND'; end if;
  perform public.assert_roster_edit(v_entry);
  if not public.tournament_player_has_history(p_player_id) then
    delete from public.tournament_players where id = p_player_id;
    return;
  end if;
  update public.tournament_players set left_at = coalesce(left_at, now()) where id = p_player_id;
  delete from public.tournament_player_documents where player_id = p_player_id;
  update public.tournament_player_claims
     set status = 'RECHAZADA', resolved_by = public.current_profile_id(), resolved_at = now()
   where player_id = p_player_id and status = 'PENDIENTE';
end;
$$;

-- Al entrar al torneo se copian los integrantes solo si entran todos; si no, el
-- capitán elige.
create or replace function public.sync_entry_roster(p_entry_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_max   int;
  v_total int;
begin
  select d.max_roster into v_max
    from public.tournament_entries e join public.tournament_divisions d on d.id = e.division_id
   where e.id = p_entry_id;
  select (select count(*) from public.tournament_players p where p.entry_id = p_entry_id and p.left_at is null)
       + (select count(*) from public.tournament_entries e join public.team_members m on m.team_id = e.team_id
           where e.id = p_entry_id
             and not exists (select 1 from public.tournament_players p where p.entry_id = p_entry_id and p.profile_id = m.profile_id))
    into v_total;
  if v_max is not null and v_total > v_max then return; end if;

  insert into public.tournament_players (entry_id, profile_id, display_name)
  select p_entry_id, p.id, coalesce(nullif(btrim(p.full_name), ''), p.username)
    from public.tournament_entries e
    join public.team_members m on m.team_id = e.team_id
    join public.profiles p on p.id = m.profile_id
   where e.id = p_entry_id
  on conflict (entry_id, profile_id) do nothing;
end;
$$;

-- ── DNI ──────────────────────────────────────────────────────────────────────
-- Carga el staff o el capitán con el plantel abierto. De 48,5 a 89,9 millones
-- puede ser un menor: no entra, lo cargue quien lo cargue. Desde 90 millones
-- son de extranjeros.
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
  perform public.assert_roster_edit(v_entry);
  if btrim(coalesce(p_document, '')) = '' then
    delete from public.tournament_player_documents where player_id = p_player_id;
    return;
  end if;
  if length(v_digits) not between 6 and 9 then raise exception 'INVALID_DOCUMENT'; end if;
  if v_digits::int between 48500000 and 89999999 then raise exception 'DOCUMENT_MAYBE_MINOR'; end if;
  insert into public.tournament_player_documents (player_id, document, updated_by)
  values (p_player_id, v_digits, public.current_profile_id())
  on conflict (player_id) do update
     set document = excluded.document, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

-- ── Pantalla del plantel ─────────────────────────────────────────────────────
-- Todo lo que necesita el editor, para el staff y para el capitán. El número de
-- DNI viaja solo al staff; al capitán le llega has_document.
create or replace function public.get_entry_roster(p_entry_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_access text := public.roster_access(p_entry_id);
begin
  if v_access is null then raise exception 'NOT_STAFF'; end if;
  return (
    select jsonb_build_object(
      'access', v_access, 'team_name', tm.name, 'roster_open', d.roster_open,
      'min_roster', d.min_roster, 'max_roster', d.max_roster, 'uses_documents', t.documents_enabled,
      'players', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'player_id', p.id, 'display_name', p.display_name, 'shirt_number', p.shirt_number,
                 'profile_id', p.profile_id, 'left', p.left_at is not null,
                 'has_history', public.tournament_player_has_history(p.id),
                 'has_document', t.documents_enabled and doc.player_id is not null,
                 'document', case when t.documents_enabled and v_access = 'STAFF' then doc.document end,
                 'goals', coalesce((select sum(ev.quantity) from public.tournament_match_events ev
                                     where ev.player_id = p.id and ev.kind = 'GOL'), 0))
               order by p.shirt_number nulls last, p.display_name)
          from public.tournament_players p
          left join public.tournament_player_documents doc on doc.player_id = p.id
         where p.entry_id = e.id), '[]'::jsonb),
      -- Integrantes del equipo que nunca estuvieron en el plantel.
      'members', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'profile_id', pr.id, 'name', coalesce(nullif(btrim(pr.full_name), ''), pr.username),
                 'username', pr.username) order by coalesce(nullif(btrim(pr.full_name), ''), pr.username))
          from public.team_members m join public.profiles pr on pr.id = m.profile_id
         where m.team_id = e.team_id
           and not exists (select 1 from public.tournament_players p where p.entry_id = e.id and p.profile_id = pr.id)), '[]'::jsonb))
      from public.tournament_entries e
      join public.teams tm on tm.id = e.team_id
      join public.tournament_divisions d on d.id = e.division_id
      join public.tournaments t on t.id = d.tournament_id
     where e.id = p_entry_id);
end;
$$;

revoke all on function public.roster_access(uuid), public.assert_roster_edit(uuid), public.assert_roster_slot(uuid),
  public.tournament_player_has_history(uuid), public.add_member_to_roster(uuid, uuid),
  public.restore_tournament_player(uuid), public.get_entry_roster(uuid) from public, anon, authenticated;
grant execute on function public.add_member_to_roster(uuid, uuid), public.restore_tournament_player(uuid),
  public.get_entry_roster(uuid) to authenticated;


-- ── Lecturas y reglas: mismos cuerpos que hoy en producción, con los cambios del plantel ──

-- Reglas de la división: + max_roster y roster_open.
CREATE OR REPLACE FUNCTION public.upsert_tournament_division(p_tournament_id uuid, p_division jsonb, p_template text DEFAULT 'LIGA'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := nullif(p_division->>'id', '')::uuid;
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');

  if v_id is not null then
    update public.tournament_divisions d set
      name               = coalesce(btrim(p_division->>'name'), d.name),
      category           = coalesce((p_division->>'category')::public.team_category, d.category),
      format             = coalesce((p_division->>'format')::public.team_format, d.format),
      points_win         = coalesce((p_division->>'points_win')::int, d.points_win),
      points_draw        = coalesce((p_division->>'points_draw')::int, d.points_draw),
      points_loss        = coalesce((p_division->>'points_loss')::int, d.points_loss),
      tiebreakers        = coalesce((select array_agg(x) from jsonb_array_elements_text(p_division->'tiebreakers') x), d.tiebreakers),
      counts_for_ranking = coalesce((p_division->>'counts_for_ranking')::boolean, d.counts_for_ranking),
      min_roster         = case when p_division ? 'min_roster' then (p_division->>'min_roster')::int else d.min_roster end,
      max_roster         = case when p_division ? 'max_roster' then (p_division->>'max_roster')::int else d.max_roster end,
      roster_open        = coalesce((p_division->>'roster_open')::boolean, d.roster_open),
      result_mode        = coalesce(p_division->>'result_mode', d.result_mode),
      checkin_required   = coalesce((p_division->>'checkin_required')::boolean, d.checkin_required),
      yellow_limit       = case when p_division ? 'yellow_limit' then (p_division->>'yellow_limit')::smallint else d.yellow_limit end,
      red_suspension     = coalesce((p_division->>'red_suspension')::smallint, d.red_suspension),
      double_yellow_suspension = coalesce((p_division->>'double_yellow_suspension')::smallint, d.double_yellow_suspension)
    where d.id = v_id and d.tournament_id = p_tournament_id;
    if not found then raise exception 'DIVISION_NOT_FOUND'; end if;
    return v_id;
  end if;

  if p_template not in ('LIGA','LIGA_PLAYOFFS','ZONAS_LLAVE','ELIMINACION','ORO_PLATA') then
    raise exception 'INVALID_TEMPLATE';
  end if;

  insert into public.tournament_divisions
    (tournament_id, name, category, format, points_win, points_draw, points_loss, tiebreakers, counts_for_ranking, min_roster, position)
  values (
    p_tournament_id,
    btrim(p_division->>'name'),
    (p_division->>'category')::public.team_category,
    (p_division->>'format')::public.team_format,
    coalesce((p_division->>'points_win')::int, 3),
    coalesce((p_division->>'points_draw')::int, 1),
    coalesce((p_division->>'points_loss')::int, 0),
    coalesce((select array_agg(x) from jsonb_array_elements_text(p_division->'tiebreakers') x), '{DG,GF,ENTRE_ELLOS,FAIR_PLAY,SORTEO}'),
    coalesce((p_division->>'counts_for_ranking')::boolean, true),
    (p_division->>'min_roster')::int,
    coalesce((select max(position) + 1 from public.tournament_divisions where tournament_id = p_tournament_id), 1)
  )
  returning id into v_id;

  if p_template = 'LIGA' then
    insert into public.tournament_stages (division_id, position, kind, name) values (v_id, 1, 'LIGA', 'Liga');
  elsif p_template = 'LIGA_PLAYOFFS' then
    insert into public.tournament_stages (division_id, position, kind, name) values
      (v_id, 1, 'LIGA', 'Liga'), (v_id, 2, 'LLAVE', 'Playoffs');
  elsif p_template = 'ZONAS_LLAVE' then
    insert into public.tournament_stages (division_id, position, kind, name, group_count) values
      (v_id, 1, 'LIGA', 'Zonas', 2), (v_id, 2, 'LLAVE', 'Llave', 1);
  elsif p_template = 'ELIMINACION' then
    insert into public.tournament_stages (division_id, position, kind, name) values (v_id, 1, 'LLAVE', 'Llave');
  else -- ORO_PLATA
    insert into public.tournament_stages (division_id, position, kind, name, group_count, config) values
      (v_id, 1, 'LIGA', 'Zonas', 2, '{}'::jsonb),
      (v_id, 2, 'LLAVE', 'Llave', 1, '{"split":"ORO_PLATA"}'::jsonb);
  end if;

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_tournament(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := public.current_profile_id();
begin
  perform public.assert_view_tournament(p_tournament_id);
  return (
    select jsonb_build_object(
      'tournament', jsonb_build_object(
        'id', t.id, 'name', t.name, 'shield_url', t.shield_url, 'description', t.description,
        'rules_text', t.rules_text, 'zone', t.zone, 'contact', t.contact, 'instagram', t.instagram,
        'prizes', t.prizes, 'sponsors', t.sponsors, 'status', t.status, 'is_demo', t.is_demo,
        'join_code', case when public.tournament_role(t.id) is not null then t.join_code end,
        'owner_name', (select coalesce(nullif(btrim(p.full_name), ''), p.username) from public.profiles p where p.id = t.owner_id),
        'venues', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'address', v.address))
                              from public.venues v where v.id = any (t.venue_ids)), '[]'::jsonb)),
      'divisions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', d.id, 'name', d.name, 'category', d.category, 'format', d.format,
          'points_win', d.points_win, 'points_draw', d.points_draw, 'points_loss', d.points_loss,
          'tiebreakers', to_jsonb(d.tiebreakers), 'counts_for_ranking', d.counts_for_ranking,
          'min_roster', d.min_roster, 'max_roster', d.max_roster, 'roster_open', d.roster_open,
          'result_mode', d.result_mode, 'checkin_required', d.checkin_required,
          'yellow_limit', d.yellow_limit, 'red_suspension', d.red_suspension,
          'double_yellow_suspension', d.double_yellow_suspension,
          'team_count', (select count(*) from public.tournament_entries e where e.division_id = d.id and e.status = 'ACEPTADO'),
          'stages', coalesce((select jsonb_agg(jsonb_build_object(
                       'id', s.id, 'position', s.position, 'kind', s.kind, 'name', s.name, 'legs', s.legs,
                       'group_count', s.group_count, 'qualify_per_group', s.qualify_per_group) order by s.position)
                     from public.tournament_stages s where s.division_id = d.id), '[]'::jsonb))
          order by d.position)
        from public.tournament_divisions d where d.tournament_id = t.id), '[]'::jsonb),
      'my_role', public.tournament_role(t.id),
      'my_team_ids', coalesce((
        select jsonb_agg(distinct e.team_id)
          from public.tournament_entries e
          join public.tournament_divisions d on d.id = e.division_id
          join public.team_members m on m.team_id = e.team_id
         where d.tournament_id = t.id and m.profile_id = v_me and e.status = 'ACEPTADO'), '[]'::jsonb))
    from public.tournaments t where t.id = p_tournament_id);
end;
$function$;

-- Cuentan y muestran solo a los que siguen en el plantel.
CREATE OR REPLACE FUNCTION public.get_division_entries(p_division_id uuid)
 RETURNS TABLE(entry_id uuid, team_id uuid, team_name text, shield_url text, status tournament_entry_status, group_label text, player_count integer, players_with_account integer, tournament_only boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_tournament uuid := public.division_tournament(p_division_id);
  v_staff boolean;
begin
  perform public.assert_view_tournament(v_tournament);
  v_staff := public.tournament_role(v_tournament) is not null;
  return query
  select e.id, t.id, t.name, t.shield_url, e.status, e.group_label,
         (select count(*)::int from public.tournament_players p where p.entry_id = e.id and p.left_at is null),
         (select count(*)::int from public.tournament_players p where p.entry_id = e.id and p.left_at is null and p.profile_id is not null),
         t.tournament_only
    from public.tournament_entries e join public.teams t on t.id = e.team_id
   where e.division_id = p_division_id
     and (v_staff or e.status = 'ACEPTADO')
   order by e.status, e.group_label nulls first, t.name;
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
   where p.entry_id = p_entry_id and p.left_at is null
   order by p.shirt_number nulls last, p.display_name;
end;
$function$;

CREATE OR REPLACE FUNCTION public.entry_sheet_players(p_entry_id uuid, p_match_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', p.display_name, 'shirt_number', p.shirt_number,
           'document', case when t.documents_enabled then doc.document end,
           'suspended', sus.player_id is not null)
           order by p.shirt_number nulls last, p.display_name), '[]'::jsonb)
    from public.tournament_players p
    join public.tournaments t on t.id = public.entry_tournament(p.entry_id)
    left join public.tournament_player_documents doc on doc.player_id = p.id
    left join public.get_match_suspended_players(p_match_id) sus on sus.player_id = p.id
   where p.entry_id = p_entry_id and p.left_at is null;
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
       where e.team_id = v_team.id and p.profile_id is null and p.left_at is null), '[]'::jsonb));
end;
$function$;

-- Un dado de baja sigue en los partidos que pudo jugar: los anteriores a su baja
-- y los que ya tienen un gol o una tarjeta suya (para poder corregirlos).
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
                           where e.division_id = v_m.division_id and e.team_id = t.id
                             and (p.left_at is null or p.left_at > v_m.scheduled_at
                                  or exists (select 1 from public.tournament_match_events ev
                                              where ev.match_id = v_m.id and ev.player_id = p.id))), '[]'::jsonb)) order by x.side)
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

-- + can_edit_roster, roster_open y left_players.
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

-- «Soy yo»: al unir los dos lugares, el que tenía historia o seguía activo manda.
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
  v_old_left timestamptz;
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
    select p.id, p.left_at into v_old, v_old_left from public.tournament_players p
     where p.entry_id = v_p.entry_id and p.profile_id = v_c.profile_id;
    if v_old is not null then
      if public.tournament_player_has_history(v_old) then
        raise exception 'ALREADY_IN_TEAM';
      end if;
      delete from public.tournament_players where id = v_old;
      if v_old_left is null then
        update public.tournament_players set left_at = null where id = v_p.id;
      end if;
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
