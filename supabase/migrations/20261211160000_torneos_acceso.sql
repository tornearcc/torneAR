-- ============================================================================
-- Torneos · etapa 1 · tarea 1: acceso por cuenta y organizadores habilitados.
-- Diseño: docs/superpowers/specs/2026-11-24-torneos-design.md (PARTE 3, 3.5).
--
-- Los torneos quedan escondidos: solo los ven las cuentas con la función
-- «torneos» (feature_access) hasta que app_settings.tournaments_public = 1.
-- Organizador = cuenta habilitada a mano por un admin de TorneAR.
-- ============================================================================

-- ── Funciones habilitadas por cuenta ────────────────────────────────────────
create table public.feature_access (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  feature    text not null,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (profile_id, feature)
);
alter table public.feature_access enable row level security;
comment on table public.feature_access is
  'Funciones habilitadas a cuentas puntuales antes de abrirlas a todos (p. ej. «torneos»). Se escribe solo por RPC.';

create table public.tournament_organizers (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  enabled_by uuid references public.profiles(id) on delete set null,
  enabled_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.tournament_organizers enable row level security;
comment on table public.tournament_organizers is
  'Cuentas habilitadas por TorneAR para organizar torneos. revoked_at no nulo = rol sacado.';

revoke all on public.feature_access, public.tournament_organizers from anon, authenticated;

insert into public.app_settings (key, value, description)
values ('tournaments_public', 0,
        'Torneos visibles para todos (1) o solo para cuentas con feature_access «torneos» (0).')
on conflict (key) do nothing;

-- ── Lecturas ────────────────────────────────────────────────────────────────
create or replace function public.has_feature(p_feature text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.feature_access fa
     where fa.feature = p_feature
       and fa.profile_id = public.current_profile_id()
  );
$$;

create or replace function public.can_see_tournaments()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_feature('torneos')
      or coalesce((select s.value from public.app_settings s where s.key = 'tournaments_public'), 0) = 1;
$$;

create or replace function public.is_tournament_organizer()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tournament_organizers o
     where o.profile_id = public.current_profile_id()
       and o.revoked_at is null
  );
$$;

-- ── Escritura (admin de TorneAR) ────────────────────────────────────────────
create or replace function public.admin_set_tournament_organizer(p_profile_id uuid, p_enabled boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_me uuid := public.current_profile_id();
begin
  if not exists (select 1 from public.profiles p where p.id = v_me and p.is_admin) then
    raise exception 'NOT_ADMIN';
  end if;

  if p_enabled then
    insert into public.tournament_organizers (profile_id, enabled_by)
    values (p_profile_id, v_me)
    on conflict (profile_id) do update
      set revoked_at = null, enabled_by = excluded.enabled_by, enabled_at = now();
    insert into public.feature_access (profile_id, feature, granted_by)
    values (p_profile_id, 'torneos', v_me)
    on conflict do nothing;
  else
    update public.tournament_organizers
       set revoked_at = now()
     where profile_id = p_profile_id and revoked_at is null;
  end if;
end;
$$;

revoke all on function public.has_feature(text), public.can_see_tournaments(),
  public.is_tournament_organizer(), public.admin_set_tournament_organizer(uuid, boolean)
  from public, anon;
grant execute on function public.has_feature(text), public.can_see_tournaments(),
  public.is_tournament_organizer(), public.admin_set_tournament_organizer(uuid, boolean)
  to authenticated;
