-- ============================================================================
-- Torneos · etapa 3 · tarea 1: reglas de control y equipo de trabajo.
-- Plan: docs/superpowers/plans/2026-12-11-torneos-etapa-3.md
--
-- Cada división elige quién carga los resultados (el staff o los capitanes),
-- si hay check-in y cómo se suspende (amarillas acumuladas y roja). El
-- organizador suma administradores y árbitros por su usuario.
-- ============================================================================

alter table public.tournament_divisions
  add column result_mode text not null default 'STAFF' check (result_mode in ('STAFF','CAPITANES')),
  add column checkin_required boolean not null default false,
  add column yellow_limit smallint default 5 check (yellow_limit is null or yellow_limit between 2 and 20),
  add column red_suspension smallint not null default 1 check (red_suspension between 0 and 10);

comment on column public.tournament_divisions.result_mode is
  'STAFF: el staff carga y es oficial. CAPITANES: cada capitán carga y el staff valida (si coinciden, queda oficial solo).';
comment on column public.tournament_divisions.yellow_limit is
  'Cada cuántas amarillas acumuladas se cumple 1 fecha de suspensión. null = apagado.';

create or replace function public.upsert_tournament_division(p_tournament_id uuid, p_division jsonb, p_template text default 'LIGA')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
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
      result_mode        = coalesce(p_division->>'result_mode', d.result_mode),
      checkin_required   = coalesce((p_division->>'checkin_required')::boolean, d.checkin_required),
      yellow_limit       = case when p_division ? 'yellow_limit' then (p_division->>'yellow_limit')::smallint else d.yellow_limit end,
      red_suspension     = coalesce((p_division->>'red_suspension')::smallint, d.red_suspension)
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
$$;

create or replace function public.get_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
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
          'min_roster', d.min_roster,
          'result_mode', d.result_mode, 'checkin_required', d.checkin_required,
          'yellow_limit', d.yellow_limit, 'red_suspension', d.red_suspension,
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
$$;

-- ── Equipo de trabajo ────────────────────────────────────────────────────────
create or replace function public.add_tournament_staff(
  p_tournament_id uuid, p_username text, p_role public.tournament_staff_role)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_profile uuid;
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');
  if p_role not in ('ADMINISTRADOR','ARBITRO') then raise exception 'INVALID_ROLE'; end if;
  select id into v_profile from public.profiles
   where lower(username) = lower(ltrim(btrim(coalesce(p_username, '')), '@'));
  if v_profile is null then raise exception 'USER_NOT_FOUND'; end if;
  if exists (select 1 from public.tournament_staff where tournament_id = p_tournament_id and profile_id = v_profile) then
    raise exception 'ALREADY_STAFF';
  end if;
  insert into public.tournament_staff (tournament_id, profile_id, role) values (p_tournament_id, v_profile, p_role);
  return v_profile;
end;
$$;

create or replace function public.remove_tournament_staff(p_tournament_id uuid, p_profile_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');
  if exists (select 1 from public.tournament_staff
              where tournament_id = p_tournament_id and profile_id = p_profile_id and role = 'ORGANIZADOR') then
    raise exception 'CANNOT_REMOVE_OWNER';
  end if;
  delete from public.tournament_staff where tournament_id = p_tournament_id and profile_id = p_profile_id;
end;
$$;

create or replace function public.get_tournament_staff(p_tournament_id uuid)
returns table (profile_id uuid, username text, full_name text, avatar_url text, role public.tournament_staff_role)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ARBITRO');
  return query
    select p.id, p.username, p.full_name, p.avatar_url, s.role
      from public.tournament_staff s join public.profiles p on p.id = s.profile_id
     where s.tournament_id = p_tournament_id
     order by s.role, p.username;
end;
$$;

create or replace function public.is_tournament_staff_anywhere()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.tournament_staff where profile_id = public.current_profile_id());
$$;

revoke all on function
  public.add_tournament_staff(uuid, text, public.tournament_staff_role),
  public.remove_tournament_staff(uuid, uuid),
  public.get_tournament_staff(uuid),
  public.is_tournament_staff_anywhere()
from public, anon;
grant execute on function
  public.add_tournament_staff(uuid, text, public.tournament_staff_role),
  public.remove_tournament_staff(uuid, uuid),
  public.get_tournament_staff(uuid),
  public.is_tournament_staff_anywhere()
to authenticated;
