-- ============================================================
-- Torneos: los equipos «solo torneo» quedan fuera de las fotos de ranking
-- ------------------------------------------------------------
-- Decisión de Agustín (11/12, D-85): un equipo sin cuenta mueve su puntaje
-- por dentro pero no aparece en ningún ranking hasta que un capitán lo
-- reclame. 20261211162000 ya lo sacó de los listados en vivo; faltaban:
--   · transition_season: la foto de cierre (season_standings y
--     season_standings_formats) le deja la posición en NULL, igual que a un
--     equipo inactivo. Cuerpo = el de 20260915125829 + ese filtro.
--   · content_weekly_highlights (panel, contenido semanal): no elige
--     partidos ni equipos «solo torneo». Cuerpo = el vigente + ese filtro.
-- Test: supabase/tests/736-torneos-ranking-oculto.spec.sql
-- ============================================================

CREATE OR REPLACE FUNCTION public.transition_season(p_new_name text, p_starts_at date, p_ends_at date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET lock_timeout TO '3s'
AS $function$
declare
  v_admin  uuid;
  v_old    seasons%rowtype;
  v_new_id uuid;
  v_slug   text;
begin
  -- Autorización: admin derivado de auth.uid() (patrón resolve_wo_claim).
  select id into v_admin
  from profiles where auth_user_id = auth.uid() and is_admin = true;
  if v_admin is null then
    raise exception 'No autorizado: se requiere rol de administrador';
  end if;

  -- Validaciones de entrada.
  if p_new_name is null or btrim(p_new_name) = '' then
    raise exception 'El nombre de la temporada es obligatorio';
  end if;
  if p_starts_at is null or p_ends_at is null or p_starts_at >= p_ends_at then
    raise exception 'Rango de fechas inválido (inicio: %, fin: %)', p_starts_at, p_ends_at;
  end if;

  -- Temporada activa, con lock: dos transiciones concurrentes se serializan
  -- y la segunda falla en la guarda de estado (además del índice único).
  select * into v_old from seasons where is_active = true limit 1 for update;
  if v_old.id is null then
    raise exception 'No hay temporada activa para cerrar';
  end if;

  v_slug := btrim(regexp_replace(lower(btrim(p_new_name)), '[^a-z0-9]+', '-', 'g'), '-');
  if exists (select 1 from seasons where slug = v_slug) then
    raise exception 'Ya existe una temporada con slug "%"', v_slug;
  end if;

  -- 0) Bloqueos, antes de leer nada para el snapshot. Orden y modos
  --    justificados en el header de *_season_standings_snapshot: matches primero y en
  --    EXCLUSIVE, porque las resoluciones bloquean su fila con FOR UPDATE antes
  --    de escribir teams y team_rankings.
  --
  --    El sub-bloque existe sólo para traducir el `lock_timeout` de la función
  --    a un error legible. Los locks tomados adentro siguen tomados al salir.
  begin
    lock table matches in exclusive mode;
    lock table teams, team_rankings in share row exclusive mode;
  exception
    when lock_not_available then
      raise exception 'No se pudo cerrar la temporada: hay partidos o equipos actualizándose en este momento. Reintentá en unos segundos.'
        using errcode = 'lock_not_available';
  end;

  -- 1) Snapshot de la temporada que cierra, antes de cualquier escritura.
  --    Sin WHERE a propósito: una fila por equipo aunque no haya jugado nada.
  --    Las posiciones replican get_team_ranking (ver header): mejor formato por
  --    DISTINCT ON con desempate por formato, orden por elo_score y nombre,
  --    elegibles = is_active. Los no elegibles caen en su propia partición y el
  --    CASE les deja la posición en NULL.
  insert into season_standings (
    season_id, team_id, team_name, shield_url, zone, zone_id, category,
    preferred_format, in_ranking, is_active, elo_rating, fair_play_score,
    wins, draws, losses, goals_for, goals_against, points,
    best_format, rank_category, rank_zone
  )
  with best as (
    select distinct on (tr.team_id) tr.team_id, tr.format, tr.elo_score
    from team_rankings tr
    order by tr.team_id, tr.elo_score desc, tr.format
  )
  select
    v_old.id, t.id, t.name, t.shield_url, t.zone, z.id, t.category,
    t.preferred_format, t.in_ranking, t.is_active, t.elo_rating, t.fair_play_score,
    t.season_wins, t.season_draws, t.season_losses,
    t.season_goals_for, t.season_goals_against,
    t.season_wins * 3 + t.season_draws,
    b.format,
    case when t.is_active and not t.tournament_only and b.team_id is not null then row_number() over w_category end,
    case when t.is_active and not t.tournament_only and b.team_id is not null then row_number() over w_zone end
  from teams t
  left join best  b on b.team_id = t.id
  left join zones z on z.name = t.zone          -- zones.name es UNIQUE: no duplica filas
  window
    w_category as (partition by (t.is_active and not t.tournament_only and b.team_id is not null), t.category
                   order by b.elo_score desc, t.name, t.id),
    w_zone     as (partition by (t.is_active and not t.tournament_only and b.team_id is not null), t.zone, t.category
                   order by b.elo_score desc, t.name, t.id);

  insert into season_standings_formats (
    season_id, team_id, format, elo_score, wins, draws, losses, points,
    rank_category, rank_zone
  )
  select
    v_old.id, tr.team_id, tr.format, tr.elo_score, tr.wins, tr.draws, tr.losses,
    tr.wins * 3 + tr.draws,
    case when t.is_active and not t.tournament_only then row_number() over w_category end,
    case when t.is_active and not t.tournament_only then row_number() over w_zone end
  from team_rankings tr
  join teams t on t.id = tr.team_id
  window
    w_category as (partition by (t.is_active and not t.tournament_only), tr.format, t.category
                   order by tr.elo_score desc, t.name, t.id),
    w_zone     as (partition by (t.is_active and not t.tournament_only), tr.format, t.zone, t.category
                   order by tr.elo_score desc, t.name, t.id);

  -- a) Cerrar la temporada vigente.
  update seasons set is_active = false where id = v_old.id;

  -- b) Crear y activar la nueva.
  insert into seasons (name, slug, starts_at, ends_at, is_active)
  values (btrim(p_new_name), v_slug, p_starts_at, p_ends_at, true)
  returning id into v_new_id;

  -- c) Contadores de temporada a 0. elo_rating y matches_played quedan
  --    INTACTOS por decisión de dominio (Rating continuo entre temporadas).
  --
  --    D3: el WHERE es obligatorio (pg_safeupdate) y además es el predicado
  --    correcto — un equipo con todos los contadores en cero no necesita que lo
  --    reescriban.
  update teams set
    season_wins          = 0,
    season_draws         = 0,
    season_losses        = 0,
    season_goals_for     = 0,
    season_goals_against = 0
  where season_wins          <> 0
     or season_draws         <> 0
     or season_losses        <> 0
     or season_goals_for     <> 0
     or season_goals_against <> 0;

  -- c.2) Ídem para el ranking POR FORMATO. `elo_score` y `matches_played` no
  --      se tocan, por el mismo criterio que en (c).
  update team_rankings set
    wins   = 0,
    draws  = 0,
    losses = 0
  where wins   <> 0
     or draws  <> 0
     or losses <> 0;

  -- d) Partidos abiertos: pasan a la temporada nueva (sus stats caerán en
  --    los contadores nuevos cuando terminen; los terminales no se tocan).
  update matches set season_id = v_new_id
   where status in ('PENDIENTE', 'CONFIRMADO', 'EN_VIVO', 'EN_DISPUTA');

  -- e) Auditoría: notificación a todos los admins.
  insert into notifications (profile_id, type, title, body, data, is_read)
  select
    p.id,
    'TEMPORADA_INICIADA',
    '🏁 Nueva temporada: ' || btrim(p_new_name),
    'Se cerró "' || v_old.name || '" y comenzó "' || btrim(p_new_name)
      || '". Los contadores de temporada fueron reseteados (Rating intacto).',
    jsonb_build_object('season_id', v_new_id, 'previous_season_id', v_old.id, 'executed_by', v_admin),
    false
  from profiles p
  where p.is_admin = true;

  return v_new_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.content_weekly_highlights(p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- Umbrales mínimos, arriba y con nombre para que se lean de un vistazo en
  -- vez de quedar como números sueltos adentro de un HAVING.
  c_min_scorer_goals  constant integer := 2;
  c_min_epic_goals    constant integer := 5;
  c_zone_leaders_size constant integer := 5;
  c_min_zone_teams    constant integer := 3;

  v_from         date;
  v_to           date;
  v_mvp          jsonb;
  v_elo_jump     jsonb;
  v_top_scorer   jsonb;
  v_epic_match   jsonb;
  v_zone_leaders jsonb;
  v_zone         text;
  v_zone_matches integer;
  v_zone_teams   jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid() AND is_admin = true
  ) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED: se requiere is_admin';
  END IF;

  -- Default "la última semana" y no "los últimos 30 días" como el resto de
  -- las dashboard_*: el nombre de la función y el uso (una tarjeta semanal)
  -- son explícitos sobre la ventana natural.
  v_to   := COALESCE(p_to, current_date);
  v_from := COALESCE(p_from, v_to - 6);

  IF v_from > v_to THEN
    RAISE EXCEPTION 'INVALID_RANGE: p_from debe ser anterior o igual a p_to';
  END IF;

  IF v_to - v_from > 366 THEN
    v_from := v_to - 366;
  END IF;

  -- ─── MVP: votos de match_results.mvp_id sumando AMBOS equipos ───────────
  -- match_results tiene hasta 2 filas por partido (UNIQUE match_id+team_id),
  -- una por cada equipo que cargó su versión — agrupar por mvp_id ya suma
  -- los votos de los dos lados sin distinguir de qué equipo vino cada uno.
  SELECT jsonb_build_object(
    'profile_id', p.id,
    'username',   p.username,
    'full_name',  p.full_name,
    'avatar_url', p.avatar_url,
    'votes',      counts.votes
  )
  INTO v_mvp
  FROM (
    SELECT mr.mvp_id, COUNT(*) AS votes
    FROM public.match_results mr
    JOIN public.matches m ON m.id = mr.match_id
    WHERE mr.mvp_id IS NOT NULL
      AND m.status IN ('FINALIZADO', 'WO_A', 'WO_B')
      AND NOT EXISTS (SELECT 1 FROM public.teams tt WHERE tt.id IN (m.team_a_id, m.team_b_id) AND tt.tournament_only)
      AND m.finished_at::date BETWEEN v_from AND v_to
    GROUP BY mr.mvp_id
    ORDER BY COUNT(*) DESC, mr.mvp_id  -- desempate estable, no arbitrario
    LIMIT 1
  ) counts
  JOIN public.profiles p ON p.id = counts.mvp_id;

  -- ─── Mayor salto de ELO: el delta positivo más alto EN UN partido ───────
  -- No es la suma de la ventana — es el salto puntual más grande, que es la
  -- métrica que de verdad se comparte ("el equipo que voló esta semana").
  SELECT jsonb_build_object(
    'team_id',    t.id,
    'team_name',  t.name,
    'shield_url', t.shield_url,
    'delta',      eh.delta,
    'elo_before', eh.elo_before,
    'elo_after',  eh.elo_after
  )
  INTO v_elo_jump
  FROM public.elo_history eh
  JOIN public.teams t ON t.id = eh.team_id
  WHERE eh.delta > 0
    AND NOT t.tournament_only
    AND eh.created_at::date BETWEEN v_from AND v_to
  ORDER BY eh.delta DESC, eh.created_at DESC
  LIMIT 1;

  -- ─── Goleador de la semana: suma de match_goals.goals_count ─────────────
  -- `match_goals` y no `match_results.scorers`: es exactamente el caso de uso
  -- que motivó la proyección (20260819120000) — un GROUP BY con índice en vez
  -- de desarmar jsonb de toda la tabla de resultados.
  --
  -- El JOIN a `matches` acá SÍ filtra por status (la versión anterior sólo
  -- filtraba por fecha): `match_goals` se proyecta apenas un capitán carga
  -- su `scorers`, o sea que existe también para partidos EN_DISPUTA cuyo
  -- resultado todavía puede revertirse. Sin el filtro, el goleador de la
  -- semana podía salir de goles que después dejaban de existir.
  --
  -- `matches` (COUNT DISTINCT) va en el jsonb para que la tarjeta pueda
  -- decir "7 goles en 3 partidos" — sin eso, 7 goles no se distinguen de un
  -- solo partido irrepetible.
  SELECT jsonb_build_object(
    'profile_id', p.id,
    'username',   p.username,
    'full_name',  p.full_name,
    'avatar_url', p.avatar_url,
    'goals',      totals.goals,
    'matches',    totals.matches
  )
  INTO v_top_scorer
  FROM (
    SELECT
      mg.player_id,
      SUM(mg.goals_count)::int          AS goals,
      COUNT(DISTINCT mg.match_id)::int  AS matches
    FROM public.match_goals mg
    JOIN public.matches m ON m.id = mg.match_id
    WHERE m.status IN ('FINALIZADO', 'WO_A', 'WO_B')
      AND NOT EXISTS (SELECT 1 FROM public.teams tt WHERE tt.id IN (m.team_a_id, m.team_b_id) AND tt.tournament_only)
      AND m.finished_at::date BETWEEN v_from AND v_to
    GROUP BY mg.player_id
    HAVING SUM(mg.goals_count) >= c_min_scorer_goals
    ORDER BY SUM(mg.goals_count) DESC, COUNT(DISTINCT mg.match_id) ASC, mg.player_id
    LIMIT 1
  ) totals
  JOIN public.profiles p ON p.id = totals.player_id;

  -- ─── El Partidazo: más goles combinados de la ventana ───────────────────
  -- El total sale de UNA fila de match_results, no de sumar las dos: cada
  -- fila ya trae los dos lados (`goals_scored + goals_against`). Sumar las
  -- dos filas contaría cada gol dos veces, y exigir que las dos existan
  -- dejaría afuera los WO (donde carga un solo equipo).
  --
  -- `MAX(...)` y no `MIN`/promedio: si los dos capitanes cargaron números
  -- distintos el partido nunca llega a FINALIZADO (queda EN_DISPUTA y el
  -- WHERE lo excluye), así que en la práctica las dos filas coinciden y el
  -- MAX es sólo la forma de colapsar N filas a un valor sin asumir cuántas
  -- hay.
  SELECT jsonb_build_object(
    'match_id',    m.id,
    'played_at',   m.finished_at,
    'match_type',  m.match_type,
    'format',      m.format,
    'total_goals', top.total_goals,
    'team_a', jsonb_build_object(
      'team_id',    ta.id,
      'team_name',  ta.name,
      'shield_url', ta.shield_url,
      'goals',      sc.goals_a
    ),
    'team_b', jsonb_build_object(
      'team_id',    tb.id,
      'team_name',  tb.name,
      'shield_url', tb.shield_url,
      'goals',      sc.goals_b
    )
  )
  INTO v_epic_match
  FROM (
    SELECT
      mr.match_id,
      MAX(mr.goals_scored + mr.goals_against)::int AS total_goals
    FROM public.match_results mr
    JOIN public.matches m2 ON m2.id = mr.match_id
    WHERE m2.status IN ('FINALIZADO', 'WO_A', 'WO_B')
      AND NOT EXISTS (SELECT 1 FROM public.teams tt WHERE tt.id IN (m2.team_a_id, m2.team_b_id) AND tt.tournament_only)
      AND m2.finished_at::date BETWEEN v_from AND v_to
    GROUP BY mr.match_id
    HAVING MAX(mr.goals_scored + mr.goals_against) >= c_min_epic_goals
    ORDER BY MAX(mr.goals_scored + mr.goals_against) DESC, mr.match_id
    LIMIT 1
  ) top
  JOIN public.matches m  ON m.id  = top.match_id
  JOIN public.teams   ta ON ta.id = m.team_a_id
  JOIN public.teams   tb ON tb.id = m.team_b_id
  -- Los goles POR equipo salen de una sola fila también, reorientados al
  -- lado A/B del partido: `goals_scored` es "los del equipo que cargó la
  -- fila", que puede ser cualquiera de los dos.
  CROSS JOIN LATERAL (
    SELECT
      CASE WHEN mr.team_id = m.team_a_id THEN mr.goals_scored  ELSE mr.goals_against END AS goals_a,
      CASE WHEN mr.team_id = m.team_a_id THEN mr.goals_against ELSE mr.goals_scored  END AS goals_b
    FROM public.match_results mr
    WHERE mr.match_id = m.id
    ORDER BY (mr.goals_scored + mr.goals_against) DESC, mr.team_id
    LIMIT 1
  ) sc;

  -- ─── Líderes de Zona ────────────────────────────────────────────────────
  -- La zona NO es un parámetro (ver el encabezado): se elige la que más
  -- partidos asentados tuvo en la ventana. Es la lectura editorial que da
  -- una historia contable —"la zona que más jugó esta semana, y así quedó
  -- su tabla"— sin sumar un selector a la UI.
  --
  -- Cada partido aporta a la zona de SUS DOS equipos (el LATERAL con
  -- VALUES): en un cruce inter-zona ambas jugaron ese partido. Un equipo
  -- sin zona no existe —`teams.zone` es NOT NULL— así que no hace falta
  -- filtrar nulls.
  SELECT z.zone, z.played
  INTO v_zone, v_zone_matches
  FROM (
    SELECT t.zone AS zone, COUNT(*)::int AS played
    FROM public.matches m
    CROSS JOIN LATERAL (VALUES (m.team_a_id), (m.team_b_id)) AS s(team_id)
    JOIN public.teams t ON t.id = s.team_id
    WHERE m.status IN ('FINALIZADO', 'WO_A', 'WO_B')
      AND NOT t.tournament_only
      AND m.finished_at::date BETWEEN v_from AND v_to
    GROUP BY t.zone
    ORDER BY COUNT(*) DESC, t.zone  -- desempate estable
    LIMIT 1
  ) z;

  IF v_zone IS NOT NULL THEN
    -- La tabla es la FOTO ACTUAL del ranking de esa zona, no un recorte de
    -- la ventana: `team_rankings` es acumulado y no hay histórico por fecha
    -- del que sacar "cómo estaba la tabla el lunes". La ventana define QUÉ
    -- zona se muestra, no cómo se ordena.
    --
    -- El JOIN por `t.preferred_format` espeja a `get_team_ranking(p_format
    -- => NULL)` (20260803120000): una fila por equipo, la de su formato
    -- principal. Mezclar ELOs de formatos distintos en una misma tabla no
    -- significaría nada.
    SELECT jsonb_agg(
             jsonb_build_object(
               'position',   lead.position,
               'team_id',    lead.id,
               'team_name',  lead.name,
               'shield_url', lead.shield_url,
               'elo',        lead.elo_score,
               'wins',       lead.wins,
               'draws',      lead.draws,
               'losses',     lead.losses
             )
             ORDER BY lead.position
           )
    INTO v_zone_teams
    FROM (
      SELECT
        row_number() OVER (ORDER BY tr.elo_score DESC, t.name ASC)::int AS position,
        t.id, t.name, t.shield_url, tr.elo_score, tr.wins, tr.draws, tr.losses
      FROM public.teams t
      JOIN public.team_rankings tr
        ON tr.team_id = t.id
       AND tr.format  = t.preferred_format
      WHERE t.is_active
        AND NOT t.tournament_only
        AND t.zone = v_zone
      ORDER BY tr.elo_score DESC, t.name ASC
      LIMIT c_zone_leaders_size
    ) lead;

    -- Un "Top 5" con dos equipos no es un ranking, es una lista. Por debajo
    -- del umbral la clave sale null como cualquier otro destacado que no
    -- llega.
    IF v_zone_teams IS NOT NULL
       AND jsonb_array_length(v_zone_teams) >= c_min_zone_teams
    THEN
      v_zone_leaders := jsonb_build_object(
        'zone',            v_zone,
        'matches_played',  v_zone_matches,
        'teams',           v_zone_teams
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'from',         v_from,
    'to',           v_to,
    'mvp',          v_mvp,
    'elo_jump',     v_elo_jump,
    'top_scorer',   v_top_scorer,
    'epic_match',   v_epic_match,
    'zone_leaders', v_zone_leaders
  );
END;
$function$;
