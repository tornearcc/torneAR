-- Torneos · ajustes de sanciones para La Mano de D10S (etapa 4, 12/12).
-- 1) Roja por doble amarilla con su propia cantidad de fechas: si en un partido
--    un jugador tiene una roja y 2 o más amarillas, la roja es por doble
--    amarilla y vale double_yellow_suspension fechas (por defecto 1); esas
--    amarillas no suman a la acumulación.
-- 2) El staff puede cambiar las fechas de una sanción automática («depende del
--    contexto»): el cambio se guarda aparte (tournament_sanction_overrides) para
--    que sobreviva al recálculo. 0 fechas = sin sanción.
-- 3) El barrido de escudos huérfanos respeta los logos de los torneos.

alter table public.tournament_divisions
  add column double_yellow_suspension smallint not null default 1 check (double_yellow_suspension between 0 and 10);

create table public.tournament_sanction_overrides (
  division_id     uuid not null references public.tournament_divisions(id) on delete cascade,
  player_id       uuid not null references public.tournament_players(id) on delete cascade,
  source_match_id uuid not null references public.matches(id) on delete cascade,
  reason          text not null,
  matches         smallint not null check (matches between 0 and 50),
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  primary key (player_id, source_match_id, reason)
);
create index tournament_sanction_overrides_division_idx on public.tournament_sanction_overrides (division_id);
alter table public.tournament_sanction_overrides enable row level security;
revoke all on public.tournament_sanction_overrides from anon, authenticated;

create or replace function public.sync_player_auto_sanctions(p_division_id uuid, p_player_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_div    public.tournament_divisions%rowtype;
  v_team   uuid;
  r        record;
  v_acc    int := 0;
  v_new    int;
  v_double boolean;
  v_reason text;
  v_n      int;
begin
  delete from public.tournament_sanctions
   where division_id = p_division_id and player_id = p_player_id and source = 'AUTO';
  select * into v_div from public.tournament_divisions where id = p_division_id;
  select e.team_id into v_team from public.tournament_players tp join public.tournament_entries e on e.id = tp.entry_id
   where tp.id = p_player_id;
  if v_div.id is null or v_team is null then return; end if;

  for r in
    select m.id, public.tournament_match_moment(m) at_,
           coalesce(sum(ev.quantity) filter (where ev.kind = 'AMARILLA'), 0)::int yellows,
           coalesce(sum(ev.quantity) filter (where ev.kind = 'ROJA'), 0)::int reds
      from public.tournament_match_events ev
      join public.matches m on m.id = ev.match_id
     where ev.player_id = p_player_id and m.division_id = p_division_id
       and m.status in ('FINALIZADO','WO_A','WO_B')
     group by m.id
     order by 2, m.id
  loop
    v_double := r.reds > 0 and r.yellows >= 2;
    if v_div.yellow_limit is not null and r.yellows > 0 and not v_double then
      v_new := (v_acc + r.yellows) / v_div.yellow_limit - v_acc / v_div.yellow_limit;
      v_acc := v_acc + r.yellows;
      if v_new > 0 then
        select o.matches into v_n from public.tournament_sanction_overrides o
         where o.player_id = p_player_id and o.source_match_id = r.id and o.reason = 'Amarillas acumuladas';
        v_n := coalesce(v_n, v_new);
        if v_n > 0 then
          insert into public.tournament_sanctions
            (division_id, kind, source, team_id, player_id, matches, reason, source_match_id, starts_at)
          values (p_division_id, 'SUSPENSION', 'AUTO', v_team, p_player_id, v_n,
                  'Amarillas acumuladas', r.id, r.at_);
        end if;
      end if;
    end if;
    if r.reds > 0 then
      if v_double then
        v_reason := 'Roja por doble amarilla';
        v_n := v_div.double_yellow_suspension + (r.reds - 1) * v_div.red_suspension;
      else
        v_reason := 'Roja';
        v_n := r.reds * v_div.red_suspension;
      end if;
      select coalesce(o.matches, v_n) into v_n from (select 1) x
        left join public.tournament_sanction_overrides o
          on o.player_id = p_player_id and o.source_match_id = r.id and o.reason = v_reason;
      if v_n > 0 then
        insert into public.tournament_sanctions
          (division_id, kind, source, team_id, player_id, matches, reason, source_match_id, starts_at)
        values (p_division_id, 'SUSPENSION', 'AUTO', v_team, p_player_id, least(50, v_n), v_reason, r.id, r.at_);
      end if;
    end if;
  end loop;
end;
$$;

-- Cambiar las fechas de una sanción automática (ADMINISTRADOR+). 0 = la saca.
create or replace function public.set_auto_sanction_matches(p_sanction_id uuid, p_matches int)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.tournament_sanctions%rowtype;
  v_t uuid;
begin
  select * into s from public.tournament_sanctions where id = p_sanction_id;
  if s.id is null then raise exception 'SANCTION_NOT_FOUND'; end if;
  select tournament_id into v_t from public.tournament_divisions where id = s.division_id;
  perform public.assert_tournament_staff(v_t, 'ADMINISTRADOR');
  if s.source <> 'AUTO' or s.player_id is null or s.source_match_id is null then raise exception 'NOT_AUTO_SANCTION'; end if;
  if p_matches is null or p_matches < 0 or p_matches > 50 then raise exception 'INVALID_MATCHES'; end if;
  insert into public.tournament_sanction_overrides (division_id, player_id, source_match_id, reason, matches, created_by)
  values (s.division_id, s.player_id, s.source_match_id, s.reason, p_matches, public.current_profile_id())
  on conflict (player_id, source_match_id, reason)
    do update set matches = excluded.matches, created_by = excluded.created_by, created_at = now();
  perform public.sync_player_auto_sanctions(s.division_id, s.player_id);
end;
$$;
revoke all on function public.set_auto_sanction_matches(uuid, int) from public, anon;
grant execute on function public.set_auto_sanction_matches(uuid, int) to authenticated;

create or replace function public.upsert_tournament_division(p_tournament_id uuid, p_division jsonb, p_template text default 'LIGA')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_division->>'id', '')::uuid;
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');

  if v_id is not null then
    update public.tournament_divisions d set
      name               = coalesce(btrim(p_division->>'name'), d.name),
      category           = coalesce((p_division->>'category')::public.team_category, d.category),
      format             = coalesce((p_division->>'format')::public.team_format, d.format),
      points_win         = coalesce((p_division->>'points_win')::int, d.points_win),
      points_draw        = coalesce((p_division->>'points_draw')::int, d.points_draw),
      points_loss        = coalesce((p_division->>'points_loss')::int, d.points_loss),
      tiebreakers        = coalesce((select array_agg(x) from jsonb_array_elements_text(p_division->'tiebreakers') x), d.tiebreakers),
      counts_for_ranking = coalesce((p_division->>'counts_for_ranking')::boolean, d.counts_for_ranking),
      min_roster         = case when p_division ? 'min_roster' then (p_division->>'min_roster')::int else d.min_roster end,
      result_mode        = coalesce(p_division->>'result_mode', d.result_mode),
      checkin_required   = coalesce((p_division->>'checkin_required')::boolean, d.checkin_required),
      yellow_limit       = case when p_division ? 'yellow_limit' then (p_division->>'yellow_limit')::smallint else d.yellow_limit end,
      red_suspension     = coalesce((p_division->>'red_suspension')::smallint, d.red_suspension),
      double_yellow_suspension = coalesce((p_division->>'double_yellow_suspension')::smallint, d.double_yellow_suspension)
    where d.id = v_id and d.tournament_id = p_tournament_id;
    if not found then raise exception 'DIVISION_NOT_FOUND'; end if;
    return v_id;
  end if;

  if p_template not in ('LIGA','LIGA_PLAYOFFS','ZONAS_LLAVE','ELIMINACION','ORO_PLATA') then
    raise exception 'INVALID_TEMPLATE';
  end if;

  insert into public.tournament_divisions
    (tournament_id, name, category, format, points_win, points_draw, points_loss, tiebreakers, counts_for_ranking, min_roster, position)
  values (
    p_tournament_id,
    btrim(p_division->>'name'),
    (p_division->>'category')::public.team_category,
    (p_division->>'format')::public.team_format,
    coalesce((p_division->>'points_win')::int, 3),
    coalesce((p_division->>'points_draw')::int, 1),
    coalesce((p_division->>'points_loss')::int, 0),
    coalesce((select array_agg(x) from jsonb_array_elements_text(p_division->'tiebreakers') x), '{DG,GF,ENTRE_ELLOS,FAIR_PLAY,SORTEO}'),
    coalesce((p_division->>'counts_for_ranking')::boolean, true),
    (p_division->>'min_roster')::int,
    coalesce((select max(position) + 1 from public.tournament_divisions where tournament_id = p_tournament_id), 1)
  )
  returning id into v_id;

  if p_template = 'LIGA' then
    insert into public.tournament_stages (division_id, position, kind, name) values (v_id, 1, 'LIGA', 'Liga');
  elsif p_template = 'LIGA_PLAYOFFS' then
    insert into public.tournament_stages (division_id, position, kind, name) values
      (v_id, 1, 'LIGA', 'Liga'), (v_id, 2, 'LLAVE', 'Playoffs');
  elsif p_template = 'ZONAS_LLAVE' then
    insert into public.tournament_stages (division_id, position, kind, name, group_count) values
      (v_id, 1, 'LIGA', 'Zonas', 2), (v_id, 2, 'LLAVE', 'Llave', 1);
  elsif p_template = 'ELIMINACION' then
    insert into public.tournament_stages (division_id, position, kind, name) values (v_id, 1, 'LLAVE', 'Llave');
  else -- ORO_PLATA
    insert into public.tournament_stages (division_id, position, kind, name, group_count, config) values
      (v_id, 1, 'LIGA', 'Zonas', 2, '{}'::jsonb),
      (v_id, 2, 'LLAVE', 'Llave', 1, '{"split":"ORO_PLATA"}'::jsonb);
  end if;

  return v_id;
end;
$$;

create or replace function public.get_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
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
        'join_code', case when public.tournament_role(t.id) is not null then t.join_code end,
        'owner_name', (select coalesce(nullif(btrim(p.full_name), ''), p.username) from public.profiles p where p.id = t.owner_id),
        'venues', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'address', v.address))
                              from public.venues v where v.id = any (t.venue_ids)), '[]'::jsonb)),
      'divisions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', d.id, 'name', d.name, 'category', d.category, 'format', d.format,
          'points_win', d.points_win, 'points_draw', d.points_draw, 'points_loss', d.points_loss,
          'tiebreakers', to_jsonb(d.tiebreakers), 'counts_for_ranking', d.counts_for_ranking,
          'min_roster', d.min_roster,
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
$$;

-- Los logos subidos para un torneo no son huérfanos.
CREATE OR REPLACE FUNCTION public.sweep_orphan_shields(p_dry_run boolean DEFAULT false, p_limit integer DEFAULT 500)
 RETURNS TABLE(objeto text, subido_at timestamp with time zone, bytes bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_hours     numeric := coalesce(
    (SELECT value FROM public.app_settings WHERE key = 'sweep_orphan_shields_min_age_hours'), 24);
  v_paths     text[] := '{}';
  v_bytes     bigint := 0;
  v_requested integer := 0;
  v_row       record;
BEGIN
  FOR v_row IN
    SELECT o.name, o.created_at, coalesce((o.metadata->>'size')::bigint, 0) AS size
      FROM storage.objects o
     WHERE o.bucket_id = 'shields'
       AND o.name NOT LIKE 'presets/%'
       AND o.created_at < now() - make_interval(secs => (v_hours * 3600)::double precision)
       AND NOT EXISTS (SELECT 1 FROM public.teams t            WHERE t.shield_url = o.name)
       AND NOT EXISTS (SELECT 1 FROM public.season_standings s WHERE s.shield_url = o.name)
       AND NOT EXISTS (SELECT 1 FROM public.team_stints s      WHERE s.shield_url = o.name)
       AND NOT EXISTS (SELECT 1 FROM public.tournaments tt     WHERE tt.shield_url = o.name)
     ORDER BY o.created_at
     LIMIT greatest(coalesce(p_limit, 500), 1)
  LOOP
    objeto    := v_row.name;
    subido_at := v_row.created_at;
    bytes     := v_row.size;
    v_paths   := v_paths || v_row.name;
    v_bytes   := v_bytes + v_row.size;
    RETURN NEXT;
  END LOOP;

  IF p_dry_run THEN
    RETURN;
  END IF;

  v_requested := public.request_shield_file_deletion(
    v_paths, jsonb_build_object('scope', 'sweep_orphan_shields'));

  INSERT INTO public.app_logs (level, message, details)
  VALUES ('info', 'shield.orphan_sweep',
          jsonb_build_object(
            'candidatos', coalesce(array_length(v_paths, 1), 0),
            'pedidos_de_borrado', v_requested,
            'bytes', v_bytes,
            'min_age_hours', v_hours));
END;
$function$;
