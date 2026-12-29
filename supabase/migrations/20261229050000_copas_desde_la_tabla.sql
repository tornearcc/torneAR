-- La Copa de Plata puede llenarse directo desde la tabla (split_after_round = 0):
-- los que siguen a los que clasifican a la Oro. Ya estaba en create_bracket, pero
-- faltaba decir cuántos entran: ahora sale solo, según los equipos que hay.

-- Cuántos de cada zona van directo a la Plata; 0 si se llena con los que pierden en la Oro.
-- La Plata no admite lugares vacíos: es la mayor cantidad que completa un cuadro.
create or replace function public.bracket_plata_per_group(p_stage_id uuid)
returns integer
language sql
stable security definer
set search_path to ''
as $function$
  select coalesce((
    select coalesce(nullif((b.config ->> 'plata_per_group')::int, 0), (
             select max(n) from generate_series(1, z.teams - l.qualify_per_group) n
              where n * z.zones >= 2 and public.is_power_of_two(n * z.zones)))
      from public.tournament_stages b
      join lateral (select * from public.tournament_stages x
                     where x.division_id = b.division_id and x.kind = 'LIGA' and x.position < b.position
                     order by x.position desc limit 1) l on true
      join lateral (select count(*)::int zones, min(c)::int teams
                      from (select count(*) c from public.tournament_entries e
                             where e.division_id = b.division_id and e.status = 'ACEPTADO'
                             group by e.group_label) q) z on true
     where b.id = p_stage_id and b.config ->> 'split' = 'ORO_PLATA'
       and (b.config ->> 'split_after_round')::int = 0), 0);
$function$;

revoke all on function public.bracket_plata_per_group(uuid) from public, anon, authenticated;
grant execute on function public.bracket_plata_per_group(uuid) to service_role;

CREATE OR REPLACE FUNCTION public.propose_bracket(p_stage_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_stage public.tournament_stages%rowtype;
  v_div public.tournament_divisions%rowtype;
  v_prev public.tournament_stages%rowtype;
  v_seeds jsonb := '[]'::jsonb;
  v_plata_seeds jsonb := '[]'::jsonb;
  v_split boolean;
  v_split_after int;
  v_plata_per int;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id;
  if v_stage.id is null or v_stage.kind <> 'LLAVE' then raise exception 'STAGE_NOT_FOUND'; end if;
  select * into v_div from public.tournament_divisions where id = v_stage.division_id;
  perform public.assert_tournament_staff(v_div.tournament_id, 'ADMINISTRADOR');

  v_split := coalesce(v_stage.config ->> 'split', '') = 'ORO_PLATA';
  v_split_after := coalesce((v_stage.config ->> 'split_after_round')::int, 1);
  v_plata_per := public.bracket_plata_per_group(p_stage_id);

  select * into v_prev from public.tournament_stages
   where division_id = v_stage.division_id and kind = 'LIGA' and position < v_stage.position
   order by position desc limit 1;

  if v_prev.id is not null then
    if v_prev.qualify_per_group is null then raise exception 'QUALIFY_NOT_SET'; end if;
    select coalesce(jsonb_agg(jsonb_build_object(
             'team_id', s.team_id, 'team_name', s.team_name,
             'label', s.position || '.º' || coalesce(' ' || s.group_label, ''))
             order by s.position, s.group_label nulls first), '[]'::jsonb)
      into v_seeds
      from public.get_division_standings(v_stage.division_id) s
     where s.position <= v_prev.qualify_per_group;
    if v_plata_per > 0 then
      select coalesce(jsonb_agg(jsonb_build_object(
               'team_id', s.team_id, 'team_name', s.team_name,
               'label', s.position || '.º' || coalesce(' ' || s.group_label, ''))
               order by s.position, s.group_label nulls first), '[]'::jsonb)
        into v_plata_seeds
        from public.get_division_standings(v_stage.division_id) s
       where s.position > v_prev.qualify_per_group
         and s.position <= v_prev.qualify_per_group + v_plata_per;
    end if;
  else
    select coalesce(jsonb_agg(jsonb_build_object(
             'team_id', x.team_id, 'team_name', x.name, 'label', 'Cabeza de serie ' || x.rn)
             order by x.rn), '[]'::jsonb)
      into v_seeds
      from (select e.team_id, t.name,
                   row_number() over (order by e.seed nulls last,
                     coalesce(tr.elo_score, t.elo_rating) desc, t.name) rn
              from public.tournament_entries e
              join public.teams t on t.id = e.team_id
              left join public.team_rankings tr on tr.team_id = t.id and tr.format = v_div.format
             where e.division_id = v_div.id and e.status = 'ACEPTADO') x;
  end if;

  if jsonb_array_length(v_seeds) < 2 then raise exception 'NOT_ENOUGH_TEAMS'; end if;

  return jsonb_strip_nulls(jsonb_build_object(
    'third_place', coalesce((v_stage.config ->> 'third_place')::boolean, false),
    'split', v_split,
    'split_after_round', v_split_after,
    'size', public.bracket_layout_size(jsonb_array_length(v_seeds)),
    'slots', public.bracket_layout(v_seeds),
    'plata', case when jsonb_array_length(v_plata_seeds) >= 2 then public.bracket_layout(v_plata_seeds) end));
end;
$function$;

CREATE OR REPLACE FUNCTION public.bracket_seed_snapshot(p_stage_id uuid, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_stage public.tournament_stages%rowtype;
  v_prev public.tournament_stages%rowtype;
  v_limit int;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id;
  select * into v_prev from public.tournament_stages
   where division_id = v_stage.division_id and kind = 'LIGA' and position < v_stage.position
   order by position desc limit 1;
  if v_prev.id is null then return null; end if;
  v_limit := coalesce(p_limit, v_prev.qualify_per_group + public.bracket_plata_per_group(p_stage_id));
  if v_limit is null then return null; end if;
  return jsonb_build_object('limit', v_limit, 'seeds', (
    select coalesce(jsonb_object_agg(coalesce(s.group_label, '') || s."position", s.team_id), '{}'::jsonb)
      from public.get_division_standings(v_stage.division_id) s
     where s."position" <= v_limit));
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_tournament(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
        'accent_color', t.accent_color,
        'join_code', case when public.tournament_role(t.id) is not null then t.join_code end,
        'owner_name', (select coalesce(nullif(btrim(p.full_name), ''), p.username) from public.profiles p where p.id = t.owner_id),
        'venues', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'address', v.address))
                              from public.venues v where v.id = any (t.venue_ids)), '[]'::jsonb)),
      'divisions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', d.id, 'name', d.name, 'category', d.category, 'format', d.format,
          'points_win', d.points_win, 'points_draw', d.points_draw, 'points_loss', d.points_loss,
          'tiebreakers', to_jsonb(d.tiebreakers), 'counts_for_ranking', d.counts_for_ranking,
          'min_roster', d.min_roster, 'max_roster', d.max_roster, 'roster_open', d.roster_open,
          'result_mode', d.result_mode, 'checkin_required', d.checkin_required,
          'yellow_limit', d.yellow_limit, 'red_suspension', d.red_suspension,
          'double_yellow_suspension', d.double_yellow_suspension,
          'team_count', (select count(*) from public.tournament_entries e where e.division_id = d.id and e.status = 'ACEPTADO'),
          'stages', coalesce((select jsonb_agg(jsonb_build_object(
                       'id', s.id, 'position', s.position, 'kind', s.kind, 'name', s.name, 'legs', s.legs,
                       'group_count', s.group_count, 'qualify_per_group', s.qualify_per_group,
                       'plata_per_group', case when s.kind = 'LIGA' then (
                         select nullif(public.bracket_plata_per_group(b.id), 0) from public.tournament_stages b
                          where b.division_id = s.division_id and b.kind = 'LLAVE' and b.position > s.position
                          order by b.position limit 1) end) order by s.position)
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
$function$;
