-- ============================================================
-- Torneos · anotarse con código e invitaciones pendientes (P3-20, etapa 1)
-- ============================================================
-- find_tournament_by_code: el capitán escribe el código que le pasó el
-- organizador y ve el torneo y sus divisiones, aunque todavía esté en
-- BORRADOR (request_tournament_entry acepta BORRADOR, INSCRIPCION y EN_CURSO).
-- Respeta la llave de la función: sin acceso a torneos, NOT_ALLOWED.
-- get_my_tournament_invites: las entradas INVITADO de los equipos que el
-- usuario capitanea (o subcapitanea), para aceptarlas o rechazarlas.
-- ============================================================

create or replace function public.find_tournament_by_code(p_code text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_t public.tournaments%rowtype;
begin
  if not public.can_see_tournaments() then raise exception 'NOT_ALLOWED'; end if;
  select * into v_t from public.tournaments t
   where t.join_code = upper(btrim(coalesce(p_code, '')))
     and t.status in ('BORRADOR','INSCRIPCION','EN_CURSO');
  if v_t.id is null then raise exception 'INVALID_CODE'; end if;
  return jsonb_build_object(
    'id', v_t.id, 'name', v_t.name, 'shield_url', v_t.shield_url, 'zone', v_t.zone, 'status', v_t.status,
    'owner_name', (select coalesce(nullif(btrim(p.full_name), ''), p.username) from public.profiles p where p.id = v_t.owner_id),
    'divisions', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'category', d.category, 'format', d.format,
                                          'min_roster', d.min_roster) order by d.created_at)
        from public.tournament_divisions d where d.tournament_id = v_t.id), '[]'::jsonb));
end;
$$;

create or replace function public.get_my_tournament_invites(p_tournament_id uuid default null)
returns table (entry_id uuid, tournament_id uuid, tournament_name text, division_id uuid, division_name text,
               team_id uuid, team_name text)
language sql stable security definer
set search_path = ''
as $$
  select e.id, t.id, t.name, d.id, d.name, tm.id, tm.name
    from public.tournament_entries e
    join public.tournament_divisions d on d.id = e.division_id
    join public.tournaments t on t.id = d.tournament_id
    join public.teams tm on tm.id = e.team_id
   where e.status = 'INVITADO'
     and t.status in ('BORRADOR','INSCRIPCION','EN_CURSO')
     and (p_tournament_id is null or t.id = p_tournament_id)
     and public.is_team_captain(e.team_id)
   order by e.created_at desc;
$$;

revoke all on function public.find_tournament_by_code(text) from public, anon;
revoke all on function public.get_my_tournament_invites(uuid) from public, anon;
grant execute on function public.find_tournament_by_code(text) to authenticated, service_role;
grant execute on function public.get_my_tournament_invites(uuid) to authenticated, service_role;
