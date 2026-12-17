-- ============================================================================
-- Torneos, tanda 4: habilitar organizadores desde el panel web (D-92,
-- aprobado por Agustín el 17/12).
--
-- · dashboard_tournament_organizers: la lista del panel, habilitados y los que
--   ya no tienen permiso, con sus torneos. Solo administradores.
-- · admin_set_tournament_organizer (20261211160000), misma firma:
--     - al habilitar avisa «Ya podés crear tu torneo en TorneAR», que abre la
--       pantalla para crearlo. Si ya estaba habilitado no hace nada.
--     - no habilita cuentas suspendidas ni eliminadas.
--     - quitar no avisa: no crea torneos nuevos y sigue manejando los suyos.
--     - los dos cambios quedan en app_logs.
-- ============================================================================

create or replace function public.admin_set_tournament_organizer(p_profile_id uuid, p_enabled boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_me uuid := public.current_profile_id();
  v_username text;
  v_banned   boolean;
begin
  if not exists (select 1 from public.profiles p where p.id = v_me and p.is_admin) then
    raise exception 'NOT_ADMIN';
  end if;

  select p.username, coalesce(u.banned_until > now(), false) into v_username, v_banned
    from public.profiles p left join auth.users u on u.id = p.auth_user_id
   where p.id = p_profile_id;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;

  if coalesce(p_enabled, false) then
    if v_banned then raise exception 'ACCOUNT_SUSPENDED'; end if;

    -- El WHERE del upsert decide, con la fila bloqueada, si hubo un cambio: dos
    -- administradores a la vez mandan un solo aviso.
    insert into public.tournament_organizers as o (profile_id, enabled_by)
    values (p_profile_id, v_me)
    on conflict (profile_id) do update
      set revoked_at = null, enabled_by = excluded.enabled_by, enabled_at = now()
      where o.revoked_at is not null;
    if not found then return; end if;

    insert into public.feature_access (profile_id, feature, granted_by)
    values (p_profile_id, 'torneos', v_me)
    on conflict do nothing;

    perform public.notify_tournament_profiles(array[p_profile_id],
      'Ya podés crear tu torneo en TorneAR',
      'Tu cuenta quedó habilitada para organizar. Tocá para empezar.',
      'tornear://organizer/create');
  else
    update public.tournament_organizers
       set revoked_at = now()
     where profile_id = p_profile_id and revoked_at is null;
    if not found then return; end if;
  end if;

  insert into public.app_logs (level, message, details, user_id)
  values ('info', 'admin.set_tournament_organizer',
          jsonb_build_object('profile_id', p_profile_id, 'username', v_username,
                             'enabled', coalesce(p_enabled, false)),
          auth.uid());
end;
$$;

-- «Sus torneos» son los que creó. teams: equipos aceptados, en todas sus
-- divisiones. Las cuentas eliminadas no salen.
create or replace function public.dashboard_tournament_organizers()
returns table (
  profile_id  uuid,
  username    text,
  full_name   text,
  enabled_at  timestamptz,
  revoked_at  timestamptz,
  tournaments jsonb
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = public.current_profile_id() and p.is_admin) then
    raise exception 'NOT_ADMIN';
  end if;

  return query
    select p.id, p.username, p.full_name, o.enabled_at, o.revoked_at,
           coalesce((
             select jsonb_agg(jsonb_build_object(
                      'id', t.id, 'name', t.name, 'status', t.status,
                      'teams', (select count(distinct e.team_id)
                                  from public.tournament_divisions d
                                  join public.tournament_entries e on e.division_id = d.id
                                 where d.tournament_id = t.id and e.status = 'ACEPTADO'))
                    order by t.created_at desc)
               from public.tournaments t where t.owner_id = p.id), '[]'::jsonb)
      from public.tournament_organizers o
      join public.profiles p on p.id = o.profile_id
     where p.username not like 'usuario\_eliminado\_%'
     order by coalesce(o.revoked_at, o.enabled_at) desc, p.username;
end;
$$;

revoke all on function public.dashboard_tournament_organizers() from public, anon;
grant execute on function public.dashboard_tournament_organizers() to authenticated;

notify pgrst, 'reload schema';
