-- La tabla ordena siempre igual a los equipos empatados en todos los criterios.

CREATE OR REPLACE FUNCTION public.get_division_standings(p_division_id uuid)
 RETURNS TABLE(group_label text, "position" integer, team_id uuid, team_name text, shield_url text, played integer, won integer, drawn integer, lost integer, goals_for integer, goals_against integer, goal_diff integer, points integer, fair_play integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_div public.tournament_divisions%rowtype;
  v_order text := '';
  v_key text;
begin
  select * into v_div from public.tournament_divisions where id = p_division_id;
  perform public.assert_view_tournament(v_div.tournament_id);

  foreach v_key in array v_div.tiebreakers loop
    v_order := v_order || case v_key
      when 'DG' then ', b.goal_diff desc'
      when 'GF' then ', b.gf desc'
      when 'ENTRE_ELLOS' then ', b.h2h desc'
      when 'FAIR_PLAY' then ', b.fair_play asc'
      when 'SORTEO' then ', md5(b.team_id::text || ' || quote_literal(p_division_id::text) || ')'
      else '' end;
  end loop;
  -- Iguales en todos los criterios: por nombre, para que el orden no cambie solo.
  v_order := v_order || ', b.name, b.team_id';

  return query execute format($q$
    with games as (
      select m.id, m.team_a_id, m.team_b_id, ra.goals_scored ga, rb.goals_scored gb,
             coalesce(e.group_label, '') grp
        from public.matches m
        join public.tournament_rounds r on r.id = m.round_id
        join public.tournament_stages s on s.id = r.stage_id and s.kind = 'LIGA'
        join public.match_results ra on ra.match_id = m.id and ra.team_id = m.team_a_id
        join public.match_results rb on rb.match_id = m.id and rb.team_id = m.team_b_id
        left join public.tournament_entries e on e.division_id = m.division_id and e.team_id = m.team_a_id
       where m.division_id = %1$L and m.status in ('FINALIZADO','WO_A','WO_B')),
    per_team as (
      select g.id, g.team_a_id tid, g.team_b_id rival, g.ga gf, g.gb gc from games g
      union all
      select g.id, g.team_b_id, g.team_a_id, g.gb, g.ga from games g),
    base as (
      select e.team_id, coalesce(e.group_label, '') grp, t.name, t.shield_url,
             count(pt.id)::int played,
             count(*) filter (where pt.gf > pt.gc)::int won,
             count(*) filter (where pt.gf = pt.gc)::int drawn,
             count(*) filter (where pt.gf < pt.gc)::int lost,
             coalesce(sum(pt.gf), 0)::int gf, coalesce(sum(pt.gc), 0)::int gc
        from public.tournament_entries e
        join public.teams t on t.id = e.team_id
        left join per_team pt on pt.tid = e.team_id
       where e.division_id = %1$L and e.status = 'ACEPTADO'
       group by e.team_id, e.group_label, t.name, t.shield_url),
    pts as (
      select b.*, b.won * %2$s + b.drawn * %3$s + b.lost * %4$s
             - coalesce((select sum(q.points) from public.tournament_sanctions q
                          where q.division_id = %1$L and q.team_id = b.team_id and q.kind = 'PUNTOS'), 0) as points,
             b.gf - b.gc as goal_diff
        from base b),
    h2h as (
      select p.team_id, coalesce(sum(case when pt.gf > pt.gc then %2$s when pt.gf = pt.gc then %3$s else %4$s end), 0)::int h2h
        from pts p
        left join per_team pt on pt.tid = p.team_id
        left join pts r on r.team_id = pt.rival
       where r.points = p.points and r.grp = p.grp
       group by p.team_id),
    fp as (
      select ev.team_id, sum(case ev.kind when 'AMARILLA' then ev.quantity when 'ROJA' then 3 * ev.quantity else 0 end)::int fair_play
        from public.tournament_match_events ev
        join public.matches m on m.id = ev.match_id
       where m.division_id = %1$L
       group by ev.team_id),
    b as (
      select p.*, coalesce(h.h2h, 0) h2h, coalesce(f.fair_play, 0) fair_play
        from pts p left join h2h h on h.team_id = p.team_id left join fp f on f.team_id = p.team_id)
    select nullif(b.grp, ''),
           (row_number() over (partition by b.grp order by b.points desc %5$s))::int,
           b.team_id, b.name, b.shield_url, b.played, b.won, b.drawn, b.lost, b.gf, b.gc,
           b.goal_diff::int, b.points::int, b.fair_play
      from b
     order by b.grp, 2
  $q$, p_division_id, v_div.points_win, v_div.points_draw, v_div.points_loss, v_order);
end;
$function$;
