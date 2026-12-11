-- ============================================================================
-- Torneos · etapa 1 · tarea 3: equipos «solo torneo», inscripción y planteles.
-- Diseño: docs/superpowers/specs/2026-11-24-torneos-design.md (3.2, 3.3, 1.4).
--
-- Un equipo «solo torneo» lo crea el organizador sin integrantes. Mueve puntaje
-- con sus partidos, pero no aparece en ranking, búsquedas, sugeridos, «Buscan
-- rival» ni tablas de jugadores, y no se lo puede desafiar. Las funciones de
-- abajo se redefinen a partir del cuerpo actual (pg_get_functiondef de local,
-- igual a producción al 11/12) con ese filtro agregado y nada más.
-- ============================================================================

alter table public.teams add column tournament_only boolean not null default false;
comment on column public.teams.tournament_only is
  'Equipo de un torneo sin capitán (o de las cuentas de prueba): mueve puntaje, pero no se lista ni se desafía hasta que lo reclamen.';

create type public.tournament_entry_status as enum ('SOLICITADO','INVITADO','ACEPTADO','RECHAZADO','RETIRADO');

create table public.tournament_entries (
  id           uuid primary key default gen_random_uuid(),
  division_id  uuid not null references public.tournament_divisions(id) on delete cascade,
  team_id      uuid not null references public.teams(id) on delete cascade,
  status       public.tournament_entry_status not null,
  group_label  text check (group_label is null or char_length(group_label) between 1 and 10),
  seed         int,
  requested_by uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (division_id, team_id)
);
create index tournament_entries_team_idx on public.tournament_entries (team_id);
create trigger tournament_entries_updated_at before update on public.tournament_entries
  for each row execute function public.set_updated_at();

create table public.tournament_players (
  id           uuid primary key default gen_random_uuid(),
  entry_id     uuid not null references public.tournament_entries(id) on delete cascade,
  profile_id   uuid references public.profiles(id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  shirt_number smallint check (shirt_number is null or shirt_number between 0 and 999),
  created_at   timestamptz not null default now(),
  unique (entry_id, profile_id)
);
create index tournament_players_profile_idx on public.tournament_players (profile_id) where profile_id is not null;
create trigger tournament_players_clean_text before insert or update of display_name on public.tournament_players
  for each row execute function public.enforce_clean_text('display_name');

alter table public.tournament_entries enable row level security;
alter table public.tournament_players enable row level security;
revoke all on public.tournament_entries, public.tournament_players from anon, authenticated;

-- ── Ayudas ───────────────────────────────────────────────────────────────────
create or replace function public.division_tournament(p_division_id uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$ select d.tournament_id from public.tournament_divisions d where d.id = p_division_id; $$;

create or replace function public.entry_tournament(p_entry_id uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select d.tournament_id from public.tournament_entries e
    join public.tournament_divisions d on d.id = e.division_id
   where e.id = p_entry_id;
$$;

create or replace function public.is_team_captain(p_team_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.team_members m
                  where m.team_id = p_team_id and m.profile_id = public.current_profile_id()
                    and m.role in ('CAPITAN','SUBCAPITAN'));
$$;

-- Copia a los integrantes actuales del equipo en el plantel de la entrada.
create or replace function public.sync_entry_roster(p_entry_id uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.tournament_players (entry_id, profile_id, display_name)
  select p_entry_id, p.id, coalesce(nullif(btrim(p.full_name), ''), p.username)
    from public.tournament_entries e
    join public.team_members m on m.team_id = e.team_id
    join public.profiles p on p.id = m.profile_id
   where e.id = p_entry_id
  on conflict (entry_id, profile_id) do nothing;
$$;

-- Un integrante nuevo entra solo al plantel de las entradas aceptadas de su equipo.
create or replace function public.trg_team_member_join_tournaments()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.tournament_players (entry_id, profile_id, display_name)
  select e.id, p.id, coalesce(nullif(btrim(p.full_name), ''), p.username)
    from public.tournament_entries e
    join public.profiles p on p.id = new.profile_id
   where e.team_id = new.team_id and e.status = 'ACEPTADO'
  on conflict (entry_id, profile_id) do nothing;
  return new;
end;
$$;
create trigger trg_team_members_join_tournaments after insert on public.team_members
  for each row execute function public.trg_team_member_join_tournaments();

-- ── Equipos y planteles ──────────────────────────────────────────────────────
create or replace function public.create_tournament_team(p_division_id uuid, p_name text, p_shield_url text default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_div public.tournament_divisions%rowtype;
  v_zone text;
  v_team uuid;
begin
  select * into v_div from public.tournament_divisions where id = p_division_id;
  if v_div.id is null then raise exception 'DIVISION_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_div.tournament_id, 'ADMINISTRADOR');
  select t.zone into v_zone from public.tournaments t where t.id = v_div.tournament_id;

  insert into public.teams (name, category, zone, preferred_format, shield_url, tournament_only)
  values (btrim(p_name), v_div.category, v_zone, v_div.format, p_shield_url, true)
  returning id into v_team;

  insert into public.tournament_entries (division_id, team_id, status, requested_by)
  values (p_division_id, v_team, 'ACEPTADO', public.current_profile_id());
  return v_team;
end;
$$;

create or replace function public.add_tournament_player(p_entry_id uuid, p_display_name text, p_shirt_number smallint default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  insert into public.tournament_players (entry_id, display_name, shirt_number)
  values (p_entry_id, btrim(p_display_name), p_shirt_number)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_tournament_player(p_player_id uuid, p_display_name text, p_shirt_number smallint)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_entry uuid;
begin
  select entry_id into v_entry from public.tournament_players where id = p_player_id;
  if v_entry is null then raise exception 'PLAYER_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(public.entry_tournament(v_entry), 'ADMINISTRADOR');
  update public.tournament_players
     set display_name = btrim(p_display_name), shirt_number = p_shirt_number
   where id = p_player_id;
end;
$$;

-- La tarea 5 la redefine para negarse si el jugador ya tiene goles o tarjetas.
create or replace function public.remove_tournament_player(p_player_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_entry uuid;
begin
  select entry_id into v_entry from public.tournament_players where id = p_player_id;
  if v_entry is null then raise exception 'PLAYER_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(public.entry_tournament(v_entry), 'ADMINISTRADOR');
  delete from public.tournament_players where id = p_player_id;
end;
$$;

-- ── Inscripción ──────────────────────────────────────────────────────────────
create or replace function public.invite_team_to_tournament(p_division_id uuid, p_team_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_div public.tournament_divisions%rowtype;
  v_team public.teams%rowtype;
  v_tname text;
  v_id uuid;
begin
  select * into v_div from public.tournament_divisions where id = p_division_id;
  if v_div.id is null then raise exception 'DIVISION_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_div.tournament_id, 'ADMINISTRADOR');
  select * into v_team from public.teams where id = p_team_id;
  if v_team.id is null or not v_team.is_active then raise exception 'TEAM_NOT_FOUND'; end if;
  if v_team.category <> v_div.category then raise exception 'CATEGORY_MISMATCH'; end if;
  select name into v_tname from public.tournaments where id = v_div.tournament_id;

  insert into public.tournament_entries (division_id, team_id, status, requested_by)
  values (p_division_id, p_team_id, 'INVITADO', public.current_profile_id())
  on conflict (division_id, team_id) do update set status = 'INVITADO'
    where public.tournament_entries.status in ('RECHAZADO','RETIRADO')
  returning id into v_id;
  if v_id is null then raise exception 'ALREADY_ENTERED'; end if;

  insert into public.notifications (profile_id, type, title, body, data, is_read)
  select m.profile_id, 'ANUNCIO', '🏆 Te invitaron a un torneo',
         v_tname || ' invitó a ' || v_team.name || ' a jugar su torneo. Entrá para aceptar.',
         jsonb_build_object('kind', 'tournament_invite', 'tournament_id', v_div.tournament_id,
                            'entry_id', v_id, 'team_id', p_team_id,
                            'url', 'tornear://tournament/' || v_div.tournament_id),
         false
    from public.team_members m
   where m.team_id = p_team_id and m.role in ('CAPITAN','SUBCAPITAN');
  return v_id;
end;
$$;

create or replace function public.request_tournament_entry(p_join_code text, p_division_id uuid, p_team_id uuid)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_div public.tournament_divisions%rowtype;
  v_team public.teams%rowtype;
  v_id uuid;
begin
  select d.* into v_div
    from public.tournament_divisions d join public.tournaments t on t.id = d.tournament_id
   where d.id = p_division_id and t.join_code = upper(btrim(p_join_code))
     and t.status in ('BORRADOR','INSCRIPCION','EN_CURSO');
  if v_div.id is null then raise exception 'INVALID_CODE'; end if;
  if not public.is_team_captain(p_team_id) then raise exception 'NOT_CAPTAIN'; end if;
  select * into v_team from public.teams where id = p_team_id;
  if v_team.category <> v_div.category then raise exception 'CATEGORY_MISMATCH'; end if;

  insert into public.tournament_entries (division_id, team_id, status, requested_by)
  values (p_division_id, p_team_id, 'SOLICITADO', public.current_profile_id())
  on conflict (division_id, team_id) do update set status = 'SOLICITADO', requested_by = excluded.requested_by
    where public.tournament_entries.status in ('RECHAZADO','RETIRADO')
  returning id into v_id;
  if v_id is null then raise exception 'ALREADY_ENTERED'; end if;
  return v_id;
end;
$$;

-- SOLICITADO lo responde el staff; INVITADO, el capitán del equipo.
create or replace function public.respond_tournament_entry(p_entry_id uuid, p_accept boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_entry public.tournament_entries%rowtype;
begin
  select * into v_entry from public.tournament_entries where id = p_entry_id for update;
  if v_entry.id is null then raise exception 'ENTRY_NOT_FOUND'; end if;

  if v_entry.status = 'SOLICITADO' then
    perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  elsif v_entry.status = 'INVITADO' then
    if not public.is_team_captain(v_entry.team_id) then raise exception 'NOT_CAPTAIN'; end if;
  else
    raise exception 'ENTRY_NOT_PENDING';
  end if;

  update public.tournament_entries
     set status = case when p_accept then 'ACEPTADO'::public.tournament_entry_status else 'RECHAZADO' end
   where id = p_entry_id;

  if p_accept then
    perform public.sync_entry_roster(p_entry_id);
  end if;
end;
$$;

create or replace function public.set_entry_group(p_entry_id uuid, p_group_label text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  update public.tournament_entries set group_label = nullif(btrim(p_group_label), '') where id = p_entry_id;
end;
$$;

-- Bajar a un equipo del torneo (sin partidos jugados se puede volver a anotar).
create or replace function public.withdraw_tournament_entry(p_entry_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  update public.tournament_entries set status = 'RETIRADO' where id = p_entry_id;
end;
$$;

revoke all on function
  public.division_tournament(uuid), public.entry_tournament(uuid), public.is_team_captain(uuid),
  public.sync_entry_roster(uuid), public.trg_team_member_join_tournaments(),
  public.create_tournament_team(uuid, text, text),
  public.add_tournament_player(uuid, text, smallint),
  public.update_tournament_player(uuid, text, smallint),
  public.remove_tournament_player(uuid),
  public.invite_team_to_tournament(uuid, uuid),
  public.request_tournament_entry(text, uuid, uuid),
  public.respond_tournament_entry(uuid, boolean),
  public.set_entry_group(uuid, text),
  public.withdraw_tournament_entry(uuid)
from public, anon;

grant execute on function
  public.create_tournament_team(uuid, text, text),
  public.add_tournament_player(uuid, text, smallint),
  public.update_tournament_player(uuid, text, smallint),
  public.remove_tournament_player(uuid),
  public.invite_team_to_tournament(uuid, uuid),
  public.request_tournament_entry(text, uuid, uuid),
  public.respond_tournament_entry(uuid, boolean),
  public.set_entry_group(uuid, text),
  public.withdraw_tournament_entry(uuid)
to authenticated;

-- ============================================================================
-- Funciones existentes: se esconden los equipos «solo torneo».
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_team_ranking(p_zone text DEFAULT NULL::text, p_category team_category DEFAULT NULL::team_category, p_format team_format DEFAULT NULL::team_format)
 RETURNS TABLE(rank_position bigint, team_id uuid, team_name text, shield_url text, zone text, category team_category, preferred_format team_format, elo_rating integer, fair_play_score numeric, season_wins integer, season_losses integer, season_draws integer, matches_played integer)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH best_row AS (
    -- Una fila por equipo: la de su ELO más alto entre los formatos que jugó.
    -- El desempate por `tr.format` hace la salida determinista cuando dos
    -- formatos empatan en ELO (pasa seguido en equipos nuevos, todos en 1000).
    --
    -- ⚠️ Los alias van con prefijo `b_` a propósito. En una función SQL, los
    -- nombres de columna de RETURNS TABLE se comportan como parámetros OUT y
    -- son visibles dentro del cuerpo: un alias `team_name` haría que la
    -- referencia de abajo sea ambigua y Postgres aborta con
    -- «column reference "team_name" is ambiguous» en tiempo de ejecución.
    SELECT DISTINCT ON (t.id)
      t.id              AS b_team_id,
      t.name            AS b_team_name,
      t.shield_url      AS b_shield_url,
      t.zone            AS b_zone,
      t.category        AS b_category,
      tr.format         AS b_format,
      tr.elo_score      AS b_elo_score,
      t.fair_play_score AS b_fair_play,
      tr.wins           AS b_wins,
      tr.losses         AS b_losses,
      tr.draws          AS b_draws,
      tr.matches_played AS b_matches_played
    FROM teams t
    JOIN team_rankings tr
      ON tr.team_id = t.id
    WHERE t.is_active AND NOT t.tournament_only
      AND (p_zone IS NULL OR t.zone = p_zone)
      AND (p_category IS NULL OR t.category = p_category)
      -- Con formato explícito esto ya deja una sola fila por equipo.
      AND (p_format IS NULL OR tr.format = p_format)
    ORDER BY t.id, tr.elo_score DESC, tr.format
  )
  SELECT
    row_number() over (order by b_elo_score desc, b_team_name)::bigint,
    b_team_id, b_team_name, b_shield_url, b_zone, b_category, b_format,
    b_elo_score, b_fair_play, b_wins, b_losses, b_draws, b_matches_played
  FROM best_row
  ORDER BY b_elo_score DESC, b_team_name;
$function$

;

CREATE OR REPLACE FUNCTION public.search_teams(p_search text DEFAULT NULL::text, p_zone text DEFAULT NULL::text, p_category team_category DEFAULT NULL::team_category, p_format team_format DEFAULT NULL::team_format, p_min_elo integer DEFAULT 0, p_max_elo integer DEFAULT 9999)
 RETURNS TABLE(team_id uuid, team_name text, shield_url text, zone text, category team_category, preferred_format team_format, elo_rating integer, fair_play_score numeric, season_wins integer, season_losses integer, season_draws integer, matches_played integer, in_ranking boolean)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    t.id, t.name, t.shield_url, t.zone, t.category, t.preferred_format, t.elo_rating,
    t.fair_play_score, t.season_wins, t.season_losses, t.season_draws, t.matches_played, t.in_ranking
  from teams t
  where t.is_active AND NOT t.tournament_only
    and (p_search is null or p_search = '' or t.name ilike '%' || p_search || '%')
    and (p_zone is null or t.zone = p_zone)
    and (p_category is null or t.category = p_category)
    and (p_format is null or t.preferred_format = p_format)
    and t.elo_rating between p_min_elo and p_max_elo
  order by t.elo_rating desc limit 50;
$function$

;

CREATE OR REPLACE FUNCTION public.get_suggested_rivals(p_team_id uuid, p_limit integer DEFAULT 10)
 RETURNS TABLE(team_id uuid, team_name text, shield_url text, zone text, preferred_format team_format, elo_rating integer, matches_played integer, member_count integer, distance_km numeric, has_rival_post boolean, rival_post_when text, last_active_at timestamp with time zone, score numeric, reasons text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_me       teams%rowtype;
  v_lat      numeric;
  v_lng      numeric;
  v_max_km   numeric := coalesce((SELECT value FROM app_settings WHERE key = 'rival_suggest_max_km'), 60);
  v_slots    integer := greatest(coalesce((SELECT value FROM app_settings WHERE key = 'confirm_guest_slots'), 1)::integer, 0);
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM team_members tm JOIN profiles p ON p.id = tm.profile_id
     WHERE tm.team_id = p_team_id AND p.auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'No autorizado: no sos parte de este equipo';
  END IF;

  SELECT * INTO v_me FROM teams WHERE id = p_team_id;
  SELECT zc.lat, zc.lng INTO v_lat, v_lng FROM zone_centroids() zc WHERE zc.zone_name = v_me.zone;

  RETURN QUERY
  WITH zc AS (SELECT * FROM zone_centroids()),
  base AS (
    SELECT t.*,
           CASE WHEN t.zone = v_me.zone THEN 0::numeric
                ELSE geo_distance_km(v_lat, v_lng, z.lat, z.lng) END AS km
      FROM teams t
      LEFT JOIN zc z ON z.zone_name = t.zone
     WHERE t.is_active AND NOT t.tournament_only
       AND t.id <> p_team_id
       AND t.category = v_me.category
  ),
  cand AS (
    SELECT b.*,
           (SELECT count(*)::integer FROM team_members m WHERE m.team_id = b.id) AS members,
           (SELECT max(l.created_at) FROM app_logs l
              JOIN team_members m ON m.team_id = b.id
              JOIN profiles p ON p.id = m.profile_id
             WHERE l.user_id = p.auth_user_id
               AND l.created_at > now() - interval '30 days') AS last_log,
           (SELECT max(m.joined_at) FROM team_members m WHERE m.team_id = b.id) AS last_join,
           (SELECT max(c.created_at) FROM challenges c WHERE c.from_team_id = b.id) AS last_challenge,
           rp.team_id IS NOT NULL AS has_post,
           CASE WHEN rp.team_id IS NOT NULL
                THEN rival_post_when(rp.days, rp.time_slots, rp.match_date, rp.match_time) END AS post_when,
           (SELECT count(*) FROM challenges c
             WHERE c.to_team_id = b.id AND c.created_at > now() - interval '60 days') AS recv,
           (SELECT count(*) FROM challenges c
             WHERE c.to_team_id = b.id AND c.created_at > now() - interval '60 days'
               AND c.status = 'ACEPTADA') AS recv_ok,
           fr.min_players_to_start AS min_players
      FROM base b
      LEFT JOIN rival_posts rp ON rp.team_id = b.id AND rp.closed_at IS NULL AND rp.expires_at > now()
      LEFT JOIN format_rules fr ON fr.format = b.preferred_format
     WHERE (b.km IS NOT NULL AND b.km <= v_max_km)
       AND NOT EXISTS (
         SELECT 1 FROM team_members a JOIN team_members x ON x.profile_id = a.profile_id
          WHERE a.team_id = b.id AND x.team_id = p_team_id)
       AND NOT EXISTS (
         SELECT 1 FROM challenges c
          WHERE c.status = 'ENVIADA'
            AND ((c.from_team_id = b.id AND c.to_team_id = p_team_id)
              OR (c.from_team_id = p_team_id AND c.to_team_id = b.id)))
       AND NOT EXISTS (
         SELECT 1 FROM matches mt
          WHERE mt.status IN ('PENDIENTE', 'CONFIRMADO', 'EN_VIVO', 'EN_DISPUTA')
            AND ((mt.team_a_id = b.id AND mt.team_b_id = p_team_id)
              OR (mt.team_a_id = p_team_id AND mt.team_b_id = b.id)))
       AND NOT EXISTS (
         SELECT 1 FROM team_members a
           JOIN team_members x ON x.team_id = p_team_id
           JOIN user_blocks ub
             ON (ub.blocker_profile_id = a.profile_id AND ub.blocked_profile_id = x.profile_id)
             OR (ub.blocker_profile_id = x.profile_id AND ub.blocked_profile_id = a.profile_id)
          WHERE a.team_id = b.id)
  ),
  scored AS (
    SELECT c.*,
           greatest(c.last_log, c.last_join, c.last_challenge) AS last_active,
           abs(coalesce(c.elo_rating, 1000) - coalesce(v_me.elo_rating, 1000)) AS elo_gap,
           format_gap(c.preferred_format, v_me.preferred_format) AS fgap,
           (c.members >= greatest(coalesce(c.min_players, 1) - v_slots, 1)) AS squad_ok
      FROM cand c
  ),
  final AS (
    SELECT s.*,
      round((
          0.35 * exp(-s.km / 15.0)
        + 0.25 * CASE
                   WHEN s.last_active > now() - interval '2 days'  THEN 1.0
                   WHEN s.last_active > now() - interval '7 days'  THEN 0.8
                   WHEN s.last_active > now() - interval '30 days' THEN 0.4
                   ELSE 0.1 END
        + 0.20 * greatest(0, 1 - s.elo_gap / 400.0)
        + 0.10 * CASE WHEN s.squad_ok THEN 1.0 WHEN s.members >= 2 THEN 0.4 ELSE 0 END
        + 0.10 * CASE s.fgap WHEN 0 THEN 1.0 WHEN 1 THEN 0.5 ELSE 0.1 END
        + CASE WHEN s.has_post THEN 0.5 ELSE 0 END
        - CASE WHEN s.recv >= 3 AND s.recv_ok = 0 THEN 0.3 ELSE 0 END
      )::numeric, 4) AS pts
    FROM scored s
  )
  SELECT f.id, f.name, f.shield_url, f.zone, f.preferred_format, f.elo_rating, f.matches_played,
         f.members, round(f.km, 1), f.has_post, f.post_when, f.last_active, f.pts,
         array_remove(ARRAY[
           CASE WHEN f.has_post THEN 'Busca rival · ' || f.post_when END,
           CASE WHEN f.elo_gap <= 100 THEN 'Nivel parecido' END,
           CASE WHEN f.last_active > now() - interval '2 days' THEN 'Activo hoy'
                WHEN f.last_active > now() - interval '7 days' THEN 'Activo esta semana' END,
           CASE WHEN f.squad_ok THEN 'Plantel completo' END,
           CASE WHEN f.fgap = 0 THEN 'Mismo formato' END
         ], NULL)
    FROM final f
   ORDER BY f.pts DESC, f.km ASC, f.id
   LIMIT least(greatest(coalesce(p_limit, 10), 1), 30);
END;
$function$

;

CREATE OR REPLACE FUNCTION public.get_rival_posts(p_viewer_team_id uuid DEFAULT NULL::uuid, p_zone text DEFAULT NULL::text, p_format team_format DEFAULT NULL::team_format, p_only_team_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(team_id uuid, team_name text, shield_url text, team_zone text, category team_category, format team_format, days smallint[], time_slots text[], match_date date, match_time time without time zone, when_label text, post_zone text, venue_id uuid, venue_name text, match_type_pref text, note text, published_at timestamp with time zone, expires_at timestamp with time zone, alerted_count integer, distance_km numeric, elo_rating integer, matches_played integer, member_count integer, is_own boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id uuid;
  v_origin     text;
  v_category   team_category;
  v_lat        numeric;
  v_lng        numeric;
BEGIN
  SELECT p.id, p.zone INTO v_profile_id, v_origin FROM profiles p WHERE p.auth_user_id = auth.uid();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'No autorizado: iniciá sesión';
  END IF;

  -- Con equipo, la vidriera muestra su categoría (igual que el aviso y los
  -- sugeridos). Sin equipo, todas.
  IF p_viewer_team_id IS NOT NULL THEN
    SELECT t.zone, t.category INTO v_origin, v_category FROM teams t WHERE t.id = p_viewer_team_id;
  END IF;
  SELECT zc.lat, zc.lng INTO v_lat, v_lng FROM zone_centroids() zc WHERE zc.zone_name = v_origin;

  RETURN QUERY
  WITH zc AS (SELECT * FROM zone_centroids())
  SELECT
    rp.team_id, t.name, t.shield_url, t.zone, t.category, rp.format,
    rp.days, rp.time_slots, rp.match_date, rp.match_time,
    rival_post_when(rp.days, rp.time_slots, rp.match_date, rp.match_time),
    rp.zone, rp.venue_id, v.name, rp.match_type_pref, rp.note,
    rp.published_at, rp.expires_at, rp.alerted_count,
    round(geo_distance_km(v_lat, v_lng, coalesce(v.lat, pz.lat), coalesce(v.lng, pz.lng)), 1),
    coalesce(tr.elo_score, t.elo_rating),
    coalesce(tr.matches_played, 0),
    (SELECT count(*)::integer FROM team_members m WHERE m.team_id = rp.team_id),
    (p_viewer_team_id IS NOT NULL AND rp.team_id = p_viewer_team_id)
  FROM rival_posts rp
  JOIN teams t ON t.id = rp.team_id
  LEFT JOIN venues v ON v.id = rp.venue_id
  LEFT JOIN zc pz ON pz.zone_name = rp.zone
  LEFT JOIN team_rankings tr ON tr.team_id = rp.team_id AND tr.format = rp.format
  WHERE rp.closed_at IS NULL
    AND rp.expires_at > now()
    AND t.is_active AND NOT t.tournament_only
    AND (p_only_team_id IS NULL OR rp.team_id = p_only_team_id)
    AND (p_only_team_id IS NOT NULL OR v_category IS NULL
         OR t.category = v_category OR rp.team_id = p_viewer_team_id)
    AND (p_zone IS NULL OR rp.zone = p_zone)
    AND (p_format IS NULL OR rp.format = p_format)
    AND NOT EXISTS (
      SELECT 1 FROM user_blocks ub
       WHERE ub.blocker_profile_id = v_profile_id AND ub.blocked_profile_id = rp.created_by)
  ORDER BY
    (p_viewer_team_id IS NOT NULL AND rp.team_id = p_viewer_team_id) DESC,
    geo_distance_km(v_lat, v_lng, coalesce(v.lat, pz.lat), coalesce(v.lng, pz.lng)) ASC NULLS LAST,
    rp.published_at DESC
  LIMIT 100;
END;
$function$

;

CREATE OR REPLACE FUNCTION public.get_player_leaderboard(p_stat text, p_zone text DEFAULT NULL::text, p_season_id uuid DEFAULT NULL::uuid, p_category team_category DEFAULT NULL::team_category, p_format team_format DEFAULT NULL::team_format, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(rank_position bigint, profile_id uuid, full_name text, username text, avatar_url text, team_id uuid, team_name text, zone text, value bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  -- Un límite nulo, cero o negativo vuelve al default; el tope evita que un
  -- cliente pida la tabla entera de una sola vez.
  v_limit  integer := case when p_limit is null or p_limit < 1 then 20
                           else least(p_limit, 100) end;
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if p_stat = 'goals' then
    return query
      select
        rank() over (order by sum((scorer->>'goals')::integer) desc)::bigint,
        p.id, p.full_name, p.username, p.avatar_url, mr.team_id, t.name, t.zone,
        sum((scorer->>'goals')::integer)::bigint
      from match_results mr
      cross join jsonb_array_elements(mr.scorers) as scorer
      join profiles p on p.id = (scorer->>'profile_id')::uuid
      join matches m on m.id = mr.match_id
      join teams t on t.id = mr.team_id and not t.tournament_only
      where ( m.status = 'FINALIZADO'
              or (m.status = 'WO_A' and mr.team_id = m.team_a_id)
              or (m.status = 'WO_B' and mr.team_id = m.team_b_id) )
        and (p_zone is null or t.zone = p_zone)
        and (p_season_id is null or m.season_id = p_season_id)
        and (p_category is null or t.category = p_category)
        and (p_format is null or m.format = p_format)
      group by p.id, p.full_name, p.username, p.avatar_url, mr.team_id, t.name, t.zone
      order by sum((scorer->>'goals')::integer) desc, p.id, mr.team_id
      limit v_limit offset v_offset;

  elsif p_stat = 'mvps' then
    return query
      select
        rank() over (order by count(*) desc)::bigint,
        p.id, p.full_name, p.username, p.avatar_url, mr.team_id, t.name, t.zone,
        count(*)::bigint
      from match_results mr
      join profiles p on p.id = mr.mvp_id
      join matches m on m.id = mr.match_id
      join teams t on t.id = mr.team_id and not t.tournament_only
      where ( m.status = 'FINALIZADO'
              or (m.status = 'WO_A' and mr.team_id = m.team_a_id)
              or (m.status = 'WO_B' and mr.team_id = m.team_b_id) )
        and mr.mvp_id is not null
        and (p_zone is null or t.zone = p_zone)
        and (p_season_id is null or m.season_id = p_season_id)
        and (p_category is null or t.category = p_category)
        and (p_format is null or m.format = p_format)
      group by p.id, p.full_name, p.username, p.avatar_url, mr.team_id, t.name, t.zone
      order by count(*) desc, p.id, mr.team_id
      limit v_limit offset v_offset;

  elsif p_stat = 'clean_sheets' then
    return query
      select
        rank() over (order by count(*) desc)::bigint,
        p.id, p.full_name, p.username, p.avatar_url, mp2.team_id, t.name, t.zone,
        count(*)::bigint
      from match_participants mp2
      join profiles p on p.id = mp2.profile_id
      join matches m on m.id = mp2.match_id
      join teams t on t.id = mp2.team_id and not t.tournament_only
      join match_results mr on mr.match_id = m.id and mr.team_id = mp2.team_id
      where ( m.status = 'FINALIZADO'
              or (m.status = 'WO_A' and mp2.team_id = m.team_a_id)
              or (m.status = 'WO_B' and mp2.team_id = m.team_b_id) )
        and mr.goals_against = 0
        and (p_zone is null or t.zone = p_zone)
        and (p_season_id is null or m.season_id = p_season_id)
        and (p_category is null or t.category = p_category)
        and (p_format is null or m.format = p_format)
      group by p.id, p.full_name, p.username, p.avatar_url, mp2.team_id, t.name, t.zone
      order by count(*) desc, p.id, mp2.team_id
      limit v_limit offset v_offset;

  elsif p_stat = 'win_rate' then
    return query
      with stats as (
        select
          mp2.profile_id,
          mp2.team_id,
          count(*) as played,
          count(*) filter (
            where (m.status = 'WO_A' and mp2.team_id = m.team_a_id)
               or (m.status = 'WO_B' and mp2.team_id = m.team_b_id)
               or (m.status = 'FINALIZADO' and mp2.team_id = m.team_a_id and mr_a.goals_scored > mr_b.goals_scored)
               or (m.status = 'FINALIZADO' and mp2.team_id = m.team_b_id and mr_b.goals_scored > mr_a.goals_scored)
          ) as wins
        from match_participants mp2
        join matches m on m.id = mp2.match_id
          and ( m.status = 'FINALIZADO'
                or (m.status = 'WO_A' and mp2.team_id = m.team_a_id)
                or (m.status = 'WO_B' and mp2.team_id = m.team_b_id) )
        left join match_results mr_a on mr_a.match_id = m.id and mr_a.team_id = m.team_a_id
        left join match_results mr_b on mr_b.match_id = m.id and mr_b.team_id = m.team_b_id
        join teams t on t.id = mp2.team_id and not t.tournament_only
        where (p_zone is null or t.zone = p_zone)
          and (p_season_id is null or m.season_id = p_season_id)
          and (p_category is null or t.category = p_category)
          and (p_format is null or m.format = p_format)
          -- FINALIZADO sin ambos resultados no computa como jugado (paridad
          -- con el comportamiento previo, donde el INNER JOIN lo excluía).
          and (m.status in ('WO_A','WO_B') or (mr_a.id is not null and mr_b.id is not null))
        group by mp2.profile_id, mp2.team_id
        having count(*) >= 3
      )
      select
        rank() over (order by round(100.0 * s.wins / s.played) desc)::bigint,
        p.id, p.full_name, p.username, p.avatar_url, s.team_id, t.name, t.zone,
        round(100.0 * s.wins / s.played)::bigint
      from stats s
      join profiles p on p.id = s.profile_id
      join teams t on t.id = s.team_id and not t.tournament_only
      order by round(100.0 * s.wins / s.played) desc, s.played desc, s.profile_id, s.team_id
      limit v_limit offset v_offset;

  else
    return query
      select
        rank() over (order by count(*) desc)::bigint,
        p.id, p.full_name, p.username, p.avatar_url, mp2.team_id, t.name, t.zone,
        count(*)::bigint
      from match_participants mp2
      join profiles p on p.id = mp2.profile_id
      join matches m on m.id = mp2.match_id
      join teams t on t.id = mp2.team_id and not t.tournament_only
      where ( m.status = 'FINALIZADO'
              or (m.status = 'WO_A' and mp2.team_id = m.team_a_id)
              or (m.status = 'WO_B' and mp2.team_id = m.team_b_id) )
        and (p_zone is null or t.zone = p_zone)
        and (p_season_id is null or m.season_id = p_season_id)
        and (p_category is null or t.category = p_category)
        and (p_format is null or m.format = p_format)
      group by p.id, p.full_name, p.username, p.avatar_url, mp2.team_id, t.name, t.zone
      order by count(*) desc, p.id, mp2.team_id
      limit v_limit offset v_offset;
  end if;
end;
$function$

;

CREATE OR REPLACE FUNCTION public.publish_rival_post(p_team_id uuid, p_format team_format, p_zone text, p_days smallint[] DEFAULT '{}'::smallint[], p_time_slots text[] DEFAULT '{}'::text[], p_match_date date DEFAULT NULL::date, p_match_time time without time zone DEFAULT NULL::time without time zone, p_venue_id uuid DEFAULT NULL::uuid, p_match_type_pref text DEFAULT 'AMBOS'::text, p_note text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id uuid;
  v_active     boolean;
  v_today      date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
  v_days_live  integer := coalesce((SELECT value FROM app_settings WHERE key = 'rival_post_days'), 7)::integer;
  v_expires    timestamptz;
  v_was_live   boolean;
  v_note       text := nullif(btrim(p_note), '');
  v_alerted    integer := 0;
BEGIN
  SELECT id INTO v_profile_id FROM profiles WHERE auth_user_id = auth.uid();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'No autorizado: iniciá sesión';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM team_members
     WHERE team_id = p_team_id AND profile_id = v_profile_id AND role IN ('CAPITAN', 'SUBCAPITAN')
  ) THEN
    RAISE EXCEPTION 'No autorizado: solo el capitán o subcapitán puede publicar que el equipo busca rival';
  END IF;

  SELECT is_active INTO v_active FROM teams WHERE id = p_team_id;
  IF EXISTS (SELECT 1 FROM teams WHERE id = p_team_id AND tournament_only) THEN
    RAISE EXCEPTION 'TOURNAMENT_ONLY_TEAM: este equipo es de un torneo y todavía no tiene capitán en la app.';
  END IF;
  IF NOT coalesce(v_active, false) THEN
    RAISE EXCEPTION 'TEAM_INACTIVE: tu equipo está dado de baja. Reactivalo desde la gestión del equipo.';
  END IF;

  IF p_format IS NULL THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: elegí el formato';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM zones WHERE name = p_zone AND is_active) THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: elegí una zona de la lista';
  END IF;

  IF p_venue_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM venues WHERE id = p_venue_id AND is_active) THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: esa cancha ya no está disponible';
  END IF;

  IF coalesce(cardinality(p_days), 0) = 0 AND p_match_date IS NULL THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: elegí al menos un día o una fecha';
  END IF;

  IF p_match_date IS NOT NULL AND (p_match_date < v_today OR p_match_date > v_today + 30) THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: la fecha tiene que ser entre hoy y dentro de 30 días';
  END IF;

  IF p_match_date IS NOT NULL AND p_match_date = v_today AND p_match_time IS NOT NULL
     AND p_match_time <= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::time THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: ese horario ya pasó';
  END IF;

  IF NOT (coalesce(p_days, '{}') <@ ARRAY[0,1,2,3,4,5,6]::smallint[])
     OR NOT (coalesce(p_time_slots, '{}') <@ ARRAY['MANANA','TARDE','NOCHE']::text[]) THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: días o franjas inválidos';
  END IF;

  IF coalesce(p_match_type_pref, 'AMBOS') NOT IN ('AMISTOSO', 'RANKING', 'AMBOS') THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: tipo de partido inválido';
  END IF;

  IF v_note IS NOT NULL AND char_length(v_note) > 140 THEN
    RAISE EXCEPTION 'RIVAL_POST_INVALID: el mensaje puede tener hasta 140 caracteres';
  END IF;

  -- Con fecha: hasta el final de ese día. Sin fecha: rival_post_days días.
  v_expires := CASE
    WHEN p_match_date IS NOT NULL
      THEN least(now() + make_interval(days => v_days_live),
                 ((p_match_date + 1)::timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires'))
    ELSE now() + make_interval(days => v_days_live)
  END;

  SELECT closed_at IS NULL AND expires_at > now() INTO v_was_live
    FROM rival_posts WHERE team_id = p_team_id;

  INSERT INTO rival_posts AS rp (
    team_id, created_by, format, days, time_slots, match_date, match_time,
    zone, venue_id, match_type_pref, note, published_at, expires_at, closed_at, alerted_count
  ) VALUES (
    p_team_id, v_profile_id, p_format, coalesce(p_days, '{}'), coalesce(p_time_slots, '{}'),
    p_match_date, CASE WHEN p_match_date IS NULL THEN NULL ELSE p_match_time END,
    p_zone, p_venue_id, coalesce(p_match_type_pref, 'AMBOS'), v_note, now(), v_expires, NULL, 0
  )
  ON CONFLICT (team_id) DO UPDATE SET
    created_by      = EXCLUDED.created_by,
    format          = EXCLUDED.format,
    days            = EXCLUDED.days,
    time_slots      = EXCLUDED.time_slots,
    match_date      = EXCLUDED.match_date,
    match_time      = EXCLUDED.match_time,
    zone            = EXCLUDED.zone,
    venue_id        = EXCLUDED.venue_id,
    match_type_pref = EXCLUDED.match_type_pref,
    note            = EXCLUDED.note,
    -- Editar una publicación vigente no la sube ni reinicia el contador.
    published_at    = CASE WHEN coalesce(v_was_live, false) THEN rp.published_at ELSE now() END,
    expires_at      = EXCLUDED.expires_at,
    closed_at       = NULL,
    alerted_count   = CASE WHEN coalesce(v_was_live, false) THEN rp.alerted_count ELSE 0 END;

  -- Avisar sólo al publicar (o republicar una vencida o cerrada), no al editar.
  IF NOT coalesce(v_was_live, false) THEN
    v_alerted := alert_rival_post(p_team_id);
    UPDATE rival_posts SET alerted_count = v_alerted WHERE team_id = p_team_id;
  END IF;

  RETURN json_build_object(
    'expiresAt', v_expires,
    'alerted',   v_alerted,
    'isNew',     NOT coalesce(v_was_live, false)
  );
END;
$function$

;

CREATE OR REPLACE FUNCTION public.send_challenge(p_from_team_id uuid, p_to_team_id uuid, p_match_type text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id    uuid;
  v_season_id     uuid;
  v_challenge_id  uuid;
  v_from_elo      integer;
  v_to_elo        integer;
  v_elo_diff_warn boolean := false;
  v_shared_count  integer;
  v_recent_count  integer;
  v_season_count  integer;
  v_active_count  integer;
  v_from_active   boolean;
  v_to_active     boolean;
BEGIN
  -- ── 1. Resolver perfil del usuario ────────────────────────
  SELECT id INTO v_profile_id FROM profiles WHERE auth_user_id = auth.uid();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Perfil no encontrado para el usuario actual';
  END IF;

  -- ── 2. Autorización: solo CAPITAN/SUBCAPITAN del equipo atacante ──
  -- ⚠️ El literal 'No autorizado' lo verifica supabase/tests/100-rls-security.spec.sql
  -- (P1-1): no cambiar ese texto.
  IF NOT EXISTS (
    SELECT 1 FROM team_members
    WHERE team_id   = p_from_team_id
      AND profile_id = v_profile_id
      AND role IN ('CAPITAN', 'SUBCAPITAN')
  ) THEN
    RAISE EXCEPTION 'No autorizado: solo el capitán o subcapitán puede enviar un desafío';
  END IF;

  -- ── 2b. Equipos dados de baja (E3) ─────────────────────────
  -- Ocultarlos del ranking no alcanza: el desafío también se puede disparar
  -- desde la ficha del equipo (team-stats) o desde una pantalla ya cargada.
  SELECT is_active INTO v_from_active FROM teams WHERE id = p_from_team_id;
  SELECT is_active INTO v_to_active   FROM teams WHERE id = p_to_team_id;

  IF v_from_active IS NULL OR v_to_active IS NULL THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND: alguno de los equipos no existe';
  END IF;
  IF EXISTS (SELECT 1 FROM teams WHERE id IN (p_from_team_id, p_to_team_id) AND tournament_only) THEN
    RAISE EXCEPTION 'TOURNAMENT_ONLY_TEAM: ese equipo juega un torneo y todavía no tiene capitán en la app, así que no se lo puede desafiar.';
  END IF;
  IF NOT v_from_active THEN
    RAISE EXCEPTION 'TEAM_INACTIVE: tu equipo está dado de baja. Reactivalo desde la gestión del equipo para volver a competir.';
  END IF;
  IF NOT v_to_active THEN
    RAISE EXCEPTION 'TEAM_INACTIVE: ese equipo está dado de baja y no puede recibir desafíos.';
  END IF;

  -- ── 2d. F3: composición de los equipos MIXTO ──────────────
  -- No hace nada con `mixed_composition_enforced` en 0 ni con equipos que no
  -- son MIXTO. El formato se acuerda después, en la propuesta: acá se exige el
  -- mínimo más bajo del catálogo.
  PERFORM public.assert_mixed_roster(p_from_team_id, NULL, true);
  PERFORM public.assert_mixed_roster(p_to_team_id,   NULL, false);

  -- ── 2c. Advisory lock transaccional sobre el par de equipos ───────────────
  -- Serializa llamadas concurrentes con el mismo par: los chequeos de los
  -- bloques 3 y 4d son de NO-existencia, así que dos transacciones simultáneas
  -- podían pasarlos las dos. El lock se libera solo al terminar la transacción.
  -- Segunda capa para el bloque 3: el índice único parcial
  -- `uq_challenges_active_pair`.
  PERFORM pg_advisory_xact_lock(
    42,
    hashtext(
      LEAST(p_from_team_id::text, p_to_team_id::text) ||
      '|' ||
      GREATEST(p_from_team_id::text, p_to_team_id::text)
    )
  );

  -- ── 3. No enviar si ya hay un desafío activo entre estos equipos ──
  -- E8: un ENVIADA sin responder ya no bloquea para siempre — el barrido
  -- horario lo pasa a RECHAZADA a los `sweep_challenge_expiry_days` días.
  IF EXISTS (
    SELECT 1 FROM challenges
    WHERE status = 'ENVIADA'
      AND (
        (from_team_id = p_from_team_id AND to_team_id = p_to_team_id)
        OR
        (from_team_id = p_to_team_id   AND to_team_id = p_from_team_id)
      )
  ) THEN
    RAISE EXCEPTION 'Ya hay un desafío activo con este equipo. Esperá que sea respondido o cancelado primero.';
  END IF;

  -- ── 4. Validaciones específicas de RANKING ─────────────────
  IF p_match_type = 'RANKING' THEN

    -- 4-0. F3: misma categoría (`ranking_same_category_enforced`).
    PERFORM public.assert_ranking_same_category(p_from_team_id, p_to_team_id);

    -- 4a. Anti-farming: ≥2 jugadores en común
    SELECT COUNT(*) INTO v_shared_count
    FROM team_members tm1
    JOIN team_members tm2 ON tm2.profile_id = tm1.profile_id
    WHERE tm1.team_id = p_from_team_id
      AND tm2.team_id = p_to_team_id;

    IF v_shared_count >= 2 THEN
      RAISE EXCEPTION 'Los equipos comparten % jugadores. No se permiten partidos de ranking entre ellos.', v_shared_count;
    END IF;

    -- 4b. Cooldown: partido de ranking JUGADO en los últimos 30 días (E9).
    -- La fecha relevante para el anti-farming es cuándo se jugó, no cuándo se
    -- creó la fila: ver el encabezado de 20260729122000.
    SELECT COUNT(*) INTO v_recent_count
    FROM matches
    WHERE match_type = 'RANKING'
      AND status IN ('FINALIZADO', 'WO_A', 'WO_B')
      AND coalesce(finished_at, scheduled_at, created_at) >= now() - INTERVAL '30 days'
      AND (
        (team_a_id = p_from_team_id AND team_b_id = p_to_team_id)
        OR
        (team_a_id = p_to_team_id   AND team_b_id = p_from_team_id)
      );

    IF v_recent_count > 0 THEN
      RAISE EXCEPTION 'Deben pasar 30 días desde el último partido de ranking entre estos equipos.';
    END IF;

    -- 4c. Límite de temporada: máximo 3 partidos de ranking por temporada
    SELECT id INTO v_season_id FROM seasons WHERE is_active = true LIMIT 1;

    IF v_season_id IS NOT NULL THEN
      SELECT COUNT(*) INTO v_season_count
      FROM matches
      WHERE match_type = 'RANKING'
        AND season_id   = v_season_id
        AND status IN ('PENDIENTE', 'CONFIRMADO', 'EN_VIVO', 'FINALIZADO', 'EN_DISPUTA', 'WO_A', 'WO_B')
        AND (
          (team_a_id = p_from_team_id AND team_b_id = p_to_team_id)
          OR
          (team_a_id = p_to_team_id   AND team_b_id = p_from_team_id)
        );

      IF v_season_count >= 3 THEN
        RAISE EXCEPTION 'Máximo 3 partidos de ranking por temporada entre los mismos equipos.';
      END IF;
    END IF;

    -- 4d. Un solo partido de ranking activo por par de equipos (NUEVO).
    -- Sin `season_id` en el filtro a propósito: un partido sin resolver de la
    -- temporada anterior sigue siendo un partido sin resolver.
    SELECT COUNT(*) INTO v_active_count
    FROM matches
    WHERE match_type = 'RANKING'
      AND status IN ('PENDIENTE', 'CONFIRMADO', 'EN_VIVO', 'EN_DISPUTA')
      AND (
        (team_a_id = p_from_team_id AND team_b_id = p_to_team_id)
        OR
        (team_a_id = p_to_team_id   AND team_b_id = p_from_team_id)
      );

    IF v_active_count > 0 THEN
      RAISE EXCEPTION 'RANKING_MATCH_ACTIVE: ya hay un partido de ranking sin resolver contra este equipo.';
    END IF;

    -- 4e. ELO diff (informativo, no bloqueante)
    SELECT elo_rating INTO v_from_elo FROM teams WHERE id = p_from_team_id;
    SELECT elo_rating INTO v_to_elo   FROM teams WHERE id = p_to_team_id;
    v_elo_diff_warn := abs(coalesce(v_from_elo, 1000) - coalesce(v_to_elo, 1000)) > 400;

  END IF;

  -- ── 5. INSERT del desafío ──────────────────────────────────
  INSERT INTO challenges (from_team_id, to_team_id, created_by, match_type, status)
  VALUES (
    p_from_team_id,
    p_to_team_id,
    v_profile_id,
    p_match_type::match_type,
    'ENVIADA'
  )
  RETURNING id INTO v_challenge_id;

  RETURN json_build_object(
    'challengeId',    v_challenge_id,
    'eloDiffWarning', v_elo_diff_warn
  );
END;
$function$

;
