-- ============================================================
-- Aviso de disputa resuelta: nombrar al ganador del partido (21/12/2026)
-- ============================================================
-- sweep_disputed_matches nombraba en el aviso al equipo cuya versión ganó la
-- votación ("v_winner_id"), no al que ganó el partido. Si los dos capitanes
-- votaban la versión del equipo que perdió, el aviso decía «Quedó 18-23 a favor
-- de Wolves FC» cuando el partido lo había ganado Los perros FC 23-18 (caso
-- real del 21/12). Ahora el aviso dice quién ganó y con qué marcador, y aparte
-- de quién era la versión elegida. El escrutinio y el marcador no cambian.
-- ============================================================

CREATE OR REPLACE FUNCTION public.sweep_disputed_matches()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_timeout_hours numeric := coalesce(
    (select value from app_settings where key = 'sweep_dispute_timeout_hours'), 24);

  v_resolved_votes int := 0;
  v_resolved_fps   int := 0;
  v_deadlocked     int := 0;
  v_incomplete     int := 0;

  r              record;
  v_match        matches%rowtype;
  v_votes_a      integer;
  v_votes_b      integer;
  v_fps_a        numeric;
  v_fps_b        numeric;
  v_winner_id    uuid;
  v_loser_id     uuid;
  v_method       text;
  v_win_for      integer;
  v_win_against  integer;
  v_loser_exists boolean;
  v_winner_name  text;
  v_loser_name   text;
begin
  for r in
    select m.id
    from matches m
    where m.status = 'EN_DISPUTA' and m.tournament_id is null
      and m.disputed_at is not null
      and m.disputed_at < now() - (v_timeout_hours || ' hours')::interval
    order by m.disputed_at asc
  loop
    -- Lock por fila y RE-LECTURA del estado: entre el SELECT de arriba y este
    -- punto, un admin pudo haber resuelto la disputa con admin_resolve_dispute
    -- (que también toma FOR UPDATE). Sin esta guarda, el barrido pisaría su
    -- resolución.
    select * into v_match from matches where id = r.id for update;
    if v_match.status <> 'EN_DISPUTA' then
      continue;
    end if;

    -- ── Escrutinio ────────────────────────────────────────────────────────────
    select count(*) into v_votes_a
      from match_dispute_votes
     where match_id = v_match.id and voted_team_id = v_match.team_a_id;

    select count(*) into v_votes_b
      from match_dispute_votes
     where match_id = v_match.id and voted_team_id = v_match.team_b_id;

    if v_votes_a > v_votes_b then
      v_winner_id := v_match.team_a_id; v_loser_id := v_match.team_b_id;
      v_method := 'votes';
    elsif v_votes_b > v_votes_a then
      v_winner_id := v_match.team_b_id; v_loser_id := v_match.team_a_id;
      v_method := 'votes';
    else
      -- Empate de votos → Fair Play. Incluye el 0-0 (nadie votó), que ahora es
      -- inofensivo: pasadas las 24 h ya no hay nadie corriendo a apretar nada.
      select fair_play_score into v_fps_a from teams where id = v_match.team_a_id;
      select fair_play_score into v_fps_b from teams where id = v_match.team_b_id;

      if v_fps_a > v_fps_b then
        v_winner_id := v_match.team_a_id; v_loser_id := v_match.team_b_id;
        v_method := 'fair_play_score';
      elsif v_fps_b > v_fps_a then
        v_winner_id := v_match.team_b_id; v_loser_id := v_match.team_a_id;
        v_method := 'fair_play_score';
      else
        -- Caso (a) del encabezado: sin criterio, no se inventa uno.
        v_deadlocked := v_deadlocked + 1;
        continue;
      end if;
    end if;

    -- ── Marcador ──────────────────────────────────────────────────────────────
    select goals_scored, goals_against
      into v_win_for, v_win_against
      from match_results
     where match_id = v_match.id and team_id = v_winner_id
     limit 1;

    select exists (
      select 1 from match_results
       where match_id = v_match.id and team_id = v_loser_id
    ) into v_loser_exists;

    -- Caso (b): sin las DOS filas, apply_match_outcome no aplicaría nada y el
    -- partido quedaría FINALIZADO sin computar. Se deja para el admin.
    if v_win_for is null or not v_loser_exists then
      v_incomplete := v_incomplete + 1;
      continue;
    end if;

    -- El perdedor adopta el espejo del marcador del ganador: misma
    -- transformación que aplicaba resolve_match_dispute.
    update match_results
       set goals_scored  = v_win_against,
           goals_against = v_win_for
     where match_id = v_match.id and team_id = v_loser_id;

    -- Dispara resolve_match_elo → apply_match_outcome (ELO + stats por formato)
    -- y el recálculo de Fair Play, igual que cualquier partido resuelto.
    -- `finished_at` importa: el cooldown de 30 días entre rivales (E9) lo lee.
    update matches
       set status = 'FINALIZADO',
           finished_at = coalesce(finished_at, now())
     where id = v_match.id;

    select name into v_winner_name from teams where id = v_winner_id;
    select name into v_loser_name from teams where id = v_loser_id;

    insert into notifications (profile_id, type, title, body, data, is_read)
    select tm.profile_id,
           'DISPUTA_RESUELTA',
           '⚖️ Disputa resuelta',
           'Cerró la votación del partido. '
             || case
                  when v_win_for > v_win_against then
                    'Ganó ' || coalesce(v_winner_name, 'uno de los equipos') || ' '
                      || v_win_for || '-' || v_win_against
                  when v_win_for < v_win_against then
                    'Ganó ' || coalesce(v_loser_name, 'uno de los equipos') || ' '
                      || v_win_against || '-' || v_win_for
                  else
                    'Quedó empatado ' || v_win_for || '-' || v_win_against
                end
             || case when v_method = 'votes'
                     then ': es el resultado que cargó ' || coalesce(v_winner_name, 'uno de los equipos')
                          || ' y ganó la votación ' || greatest(v_votes_a, v_votes_b)
                          || ' a ' || least(v_votes_a, v_votes_b) || '.'
                     else ': la votación terminó empatada y se tomó el resultado que cargó '
                          || coalesce(v_winner_name, 'uno de los equipos')
                          || ', que tiene mejor Fair Play.'
                end,
           jsonb_build_object(
             'match_id', v_match.id,
             'resolution', 'AUTO',
             'method', v_method,
             'winner_team_id', v_winner_id
           ),
           false
    from team_members tm
    where tm.team_id in (v_match.team_a_id, v_match.team_b_id);

    if v_method = 'votes' then
      v_resolved_votes := v_resolved_votes + 1;
    else
      v_resolved_fps := v_resolved_fps + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'resolvedByVotes',    v_resolved_votes,
    'resolvedByFairPlay', v_resolved_fps,
    'leftForAdminTie',    v_deadlocked,
    'leftForAdminNoScore', v_incomplete,
    'ranAt',              now()
  );
end;
$function$;
