-- ============================================================================
-- Torneos, tanda 4: estadísticas de la división (P3-20).
--
-- Una fila por puesto, en tres listas (`kind`). Los goleadores siguen en
-- `get_division_scorers`.
--   VALLA     equipos por goles en contra por partido. Es promedio y no total
--             porque en la llave no todos juegan lo mismo. Los WO no cuentan.
--             `total` = goles en contra.
--   FIGURA    jugadores por veces elegidos figura. `total` = veces.
--   FAIR_PLAY equipos por tarjetas (amarilla 1, roja 3; menos es mejor, igual
--             que el desempate de la tabla). Sin tarjetas cargadas no hay lista:
--             todos en cero no dice nada. `total` = puntos.
-- Los nombres siguen la regla de 20261214170000 (sin cuenta: nombre e inicial).
-- ============================================================================
create or replace function public.get_division_stats(p_division_id uuid, p_limit int default 10)
returns table (
  kind text, "position" int, player_id uuid, player_name text,
  team_id uuid, team_name text, shield_url text, total int, played int)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_tournament uuid := public.division_tournament(p_division_id);
begin
  perform public.assert_view_tournament(v_tournament);
  return query
  with per_team as (
    select mine.team_id, count(*)::int played, sum(rival.goals_scored)::int conceded
      from public.matches m
      join public.match_results mine on mine.match_id = m.id and mine.team_id in (m.team_a_id, m.team_b_id)
      join public.match_results rival on rival.match_id = m.id and rival.team_id in (m.team_a_id, m.team_b_id)
                                     and rival.team_id <> mine.team_id
      join public.tournament_entries e on e.division_id = m.division_id and e.team_id = mine.team_id and e.status = 'ACEPTADO'
     where m.division_id = p_division_id and m.status = 'FINALIZADO'
     group by mine.team_id),
  events as (
    select ev.player_id, ev.team_id, ev.kind, ev.quantity
      from public.tournament_match_events ev
      join public.matches m on m.id = ev.match_id
     where m.division_id = p_division_id),
  cards as (
    select ev.team_id, sum(case ev.kind when 'AMARILLA' then ev.quantity else 3 * ev.quantity end)::int points
      from events ev where ev.kind in ('AMARILLA', 'ROJA')
     group by ev.team_id),
  ranked as (
    select 'VALLA' kind, (rank() over (order by pt.conceded::numeric / pt.played, pt.played desc))::int pos,
           null::uuid player_id, pt.team_id, pt.conceded total, pt.played
      from per_team pt
    union all
    select 'FIGURA', (rank() over (order by sum(ev.quantity) desc))::int,
           ev.player_id, ev.team_id, sum(ev.quantity)::int, null
      from events ev where ev.kind = 'MVP'
     group by ev.player_id, ev.team_id
    union all
    select 'FAIR_PLAY', (rank() over (order by coalesce(c.points, 0), pt.played desc))::int,
           null, pt.team_id, coalesce(c.points, 0), pt.played
      from per_team pt left join cards c on c.team_id = pt.team_id
     where exists (select 1 from cards)),
  named as (
    select r.kind, r.pos, r.player_id,
           case when tp.id is null then null
                when tp.profile_id is not null or public.can_see_player_names(v_tournament, r.team_id) then tp.display_name
                else public.short_player_name(tp.display_name) end player_name,
           r.team_id, t.name team_name, t.shield_url, r.total, r.played
      from ranked r
      join public.teams t on t.id = r.team_id
      left join public.tournament_players tp on tp.id = r.player_id),
  numbered as (
    select n.*, row_number() over (partition by n.kind order by n.pos, coalesce(n.player_name, n.team_name), n.team_name) rn
      from named n)
  select n.kind, n.pos, n.player_id, n.player_name, n.team_id, n.team_name, n.shield_url, n.total, n.played
    from numbered n
   where n.rn <= greatest(p_limit, 1)
   order by n.kind, n.rn;
end;
$$;

revoke all on function public.get_division_stats(uuid, int) from public, anon;
grant execute on function public.get_division_stats(uuid, int) to authenticated;
