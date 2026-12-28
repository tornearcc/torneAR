-- Color del torneo para el panel web del organizador (pedido de Sergio, 28/12).
-- null = el verde de TorneAR. La app lo recibe y no lo usa.

alter table public.tournaments
  add column if not exists accent_color text
  constraint tournaments_accent_color_check check (accent_color ~ '^#[0-9a-f]{6}$');

comment on column public.tournaments.accent_color is 'Color del panel web del organizador, #rrggbb en minúsculas. null = verde TorneAR.';

CREATE OR REPLACE FUNCTION public.update_tournament(p_tournament_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_key text;
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');

  for v_key in select jsonb_object_keys(p_patch) loop
    if v_key not in ('name','shield_url','description','rules_text','venue_ids','contact','instagram','prizes','sponsors','accent_color') then
      raise exception 'INVALID_FIELD';
    end if;
  end loop;

  if p_patch->>'accent_color' is not null and p_patch->>'accent_color' !~ '^#[0-9a-f]{6}$' then
    raise exception 'INVALID_COLOR';
  end if;

  update public.tournaments t set
    name        = case when p_patch ? 'name' then btrim(p_patch->>'name') else t.name end,
    shield_url  = case when p_patch ? 'shield_url' then p_patch->>'shield_url' else t.shield_url end,
    description = case when p_patch ? 'description' then nullif(btrim(p_patch->>'description'), '') else t.description end,
    rules_text  = case when p_patch ? 'rules_text' then nullif(btrim(p_patch->>'rules_text'), '') else t.rules_text end,
    venue_ids   = case when p_patch ? 'venue_ids'
                       then coalesce((select array_agg(v::uuid) from jsonb_array_elements_text(p_patch->'venue_ids') v), '{}')
                       else t.venue_ids end,
    contact     = case when p_patch ? 'contact' then nullif(btrim(p_patch->>'contact'), '') else t.contact end,
    instagram   = case when p_patch ? 'instagram' then nullif(btrim(p_patch->>'instagram'), '') else t.instagram end,
    prizes      = case when p_patch ? 'prizes' then nullif(btrim(p_patch->>'prizes'), '') else t.prizes end,
    sponsors    = case when p_patch ? 'sponsors' then p_patch->'sponsors' else t.sponsors end,
    accent_color = case when p_patch ? 'accent_color' then p_patch->>'accent_color' else t.accent_color end
  where t.id = p_tournament_id;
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
                       'group_count', s.group_count, 'qualify_per_group', s.qualify_per_group) order by s.position)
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
