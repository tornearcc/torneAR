-- ============================================================================
-- Torneos · etapa 3 · tarea 4: check-in de los equipos.
-- Plan: docs/superpowers/plans/2026-12-11-torneos-etapa-3.md
--
-- Si la división lo pide, el capitán, el subcapitán o el DT avisa que su equipo
-- llegó: de 60 minutos antes a 30 después del horario, y dentro del radio de
-- siempre (app_settings.checkin_geofence_radius_m) si la cancha tiene coordenadas. No cierra nada solo: el staff lo ve y
-- decide (por ejemplo, marcar WO).
-- ============================================================================

create table public.tournament_checkins (
  match_id   uuid not null references public.matches(id) on delete cascade,
  team_id    uuid not null references public.teams(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  lat        numeric,
  lng        numeric,
  distance_m int,
  created_at timestamptz not null default now(),
  primary key (match_id, team_id)
);
alter table public.tournament_checkins enable row level security;
revoke all on public.tournament_checkins from anon, authenticated;

create or replace function public.geo_distance_m(p_lat1 numeric, p_lng1 numeric, p_lat2 numeric, p_lng2 numeric)
returns int
language sql immutable
set search_path = ''
as $$
  select round(2 * 6371000 * asin(sqrt(
           power(sin(radians((p_lat2 - p_lat1)::float8) / 2), 2)
         + cos(radians(p_lat1::float8)) * cos(radians(p_lat2::float8)) * power(sin(radians((p_lng2 - p_lng1)::float8) / 2), 2))))::int;
$$;

create or replace function public.tournament_checkin(p_match_id uuid, p_team_id uuid, p_lat numeric, p_lng numeric)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_m    public.matches%rowtype;
  v_req  boolean;
  v_v    public.venues%rowtype;
  v_dist int;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  if p_team_id not in (v_m.team_a_id, v_m.team_b_id) then raise exception 'TEAM_NOT_IN_MATCH'; end if;
  if not exists (select 1 from public.team_members
                  where team_id = p_team_id and profile_id = public.current_profile_id()
                    and role in ('CAPITAN','SUBCAPITAN','DIRECTOR_TECNICO')) then
    raise exception 'NOT_TEAM_ADMIN';
  end if;
  select checkin_required into v_req from public.tournament_divisions where id = v_m.division_id;
  if not coalesce(v_req, false) then raise exception 'CHECKIN_DISABLED'; end if;
  if v_m.status not in ('PENDIENTE','CONFIRMADO') then raise exception 'ALREADY_FINISHED'; end if;
  if v_m.scheduled_at is null
     or now() < v_m.scheduled_at - interval '60 minutes'
     or now() > v_m.scheduled_at + interval '30 minutes' then
    raise exception 'CHECKIN_WINDOW';
  end if;

  select * into v_v from public.venues where id = v_m.venue_id;
  if v_v.lat is not null and v_v.lng is not null then
    if p_lat is null or p_lng is null then raise exception 'LOCATION_REQUIRED'; end if;
    v_dist := public.geo_distance_m(p_lat, p_lng, v_v.lat, v_v.lng);
    if v_dist > coalesce((select value from public.app_settings where key = 'checkin_geofence_radius_m'), 500) then
      raise exception 'TOO_FAR';
    end if;
  end if;

  insert into public.tournament_checkins (match_id, team_id, profile_id, lat, lng, distance_m)
  values (p_match_id, p_team_id, public.current_profile_id(), p_lat, p_lng, v_dist)
  on conflict (match_id, team_id) do nothing;
end;
$$;

create or replace function public.get_match_checkins(p_match_id uuid)
returns table (team_id uuid, created_at timestamptz, distance_m int)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_m public.matches%rowtype;
begin
  select * into v_m from public.matches where id = p_match_id;
  if v_m.id is null or v_m.tournament_id is null then raise exception 'MATCH_NOT_FOUND'; end if;
  if not exists (select 1 from public.team_members tm
                  where tm.team_id in (v_m.team_a_id, v_m.team_b_id) and tm.profile_id = public.current_profile_id()) then
    perform public.assert_view_tournament(v_m.tournament_id);
  end if;
  return query select c.team_id, c.created_at, c.distance_m from public.tournament_checkins c where c.match_id = p_match_id;
end;
$$;

revoke all on function public.geo_distance_m(numeric, numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function
  public.tournament_checkin(uuid, uuid, numeric, numeric),
  public.get_match_checkins(uuid)
from public, anon;
grant execute on function
  public.tournament_checkin(uuid, uuid, numeric, numeric),
  public.get_match_checkins(uuid)
to authenticated;
