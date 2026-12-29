-- Torneos por zonas: un equipo recién sumado queda con group_label null, la app
-- lo muestra en la zona A y el fixture lo tomaba como una zona aparte. Ahora
-- generate_league_fixture le guarda la zona A antes de armar. Lo demás es igual.

CREATE OR REPLACE FUNCTION public.generate_league_fixture(p_stage_id uuid, p_options jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_stage    public.tournament_stages%rowtype;
  v_div      public.tournament_divisions%rowtype;
  v_legs     int;
  v_start    date;
  v_time     time;
  v_minutes  int;
  v_weekdays int[];
  v_skip     date[];
  v_venues   uuid[];
  v_nv       int;
  v_type     public.match_type;
  v_season   uuid;
  v_group    text;
  v_teams    uuid[];
  v_n        int;
  v_max_n    int := 0;
  v_rounds   int;
  v_dates    date[] := '{}';
  v_slots    int[] := '{}';
  v_date     date;
  v_arr      uuid[];
  v_rest     uuid[];
  v_round_no int;
  v_round_id uuid;
  v_a        uuid;
  v_b        uuid;
  v_tmp      uuid;
  v_slot     int;
  v_count    int := 0;
begin
  select * into v_stage from public.tournament_stages where id = p_stage_id;
  if v_stage.id is null then raise exception 'STAGE_NOT_FOUND'; end if;
  if v_stage.kind <> 'LIGA' then raise exception 'STAGE_NOT_LEAGUE'; end if;
  select * into v_div from public.tournament_divisions where id = v_stage.division_id;
  perform public.assert_tournament_staff(v_div.tournament_id, 'ADMINISTRADOR');

  if exists (select 1 from public.tournament_rounds r join public.matches m on m.round_id = r.id
              where r.stage_id = p_stage_id and public.match_has_result(m.id)) then
    raise exception 'FIXTURE_HAS_RESULTS';
  end if;

  v_legs     := coalesce((p_options->>'legs')::int, v_stage.legs);
  v_start    := coalesce((p_options->>'start_date')::date, current_date);
  v_time     := coalesce((p_options->>'start_time')::time, '14:00'::time);
  v_minutes  := coalesce((p_options->>'match_minutes')::int, 60);
  v_weekdays := coalesce((select array_agg(x::int) from jsonb_array_elements_text(p_options->'weekdays') x), '{0,1,2,3,4,5,6}');
  v_skip     := coalesce((select array_agg(x::date) from jsonb_array_elements_text(p_options->'skip_dates') x), '{}');
  v_venues   := coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(p_options->'venue_ids') x), '{}');
  v_nv       := greatest(cardinality(v_venues), 1);
  v_type     := case when v_div.counts_for_ranking then 'RANKING'::public.match_type else 'AMISTOSO'::public.match_type end;

  if v_legs not in (1, 2) then raise exception 'INVALID_LEGS'; end if;
  if cardinality(v_weekdays) = 0 then raise exception 'NO_WEEKDAYS'; end if;
  if v_minutes < 20 or v_minutes > 240 then raise exception 'INVALID_MINUTES'; end if;
  if v_type = 'RANKING' and cardinality(v_venues) = 0 then raise exception 'VENUE_REQUIRED'; end if;

  select id into v_season from public.seasons where is_active limit 1;

  -- Borrar el fixture anterior de la fase (no tiene resultados: se chequeó arriba).
  delete from public.matches m using public.tournament_rounds r where m.round_id = r.id and r.stage_id = p_stage_id;
  delete from public.tournament_rounds where stage_id = p_stage_id;
  update public.tournament_stages set legs = v_legs where id = p_stage_id;

  -- Con zonas, un equipo sin zona se ve en la A (app y web): que juegue ahí.
  if v_stage.group_count > 1 then
    update public.tournament_entries
       set group_label = 'A'
     where division_id = v_div.id and status = 'ACEPTADO' and group_label is null;
  end if;

  -- Fechas: tantas como la zona más grande necesite.
  select max(c) into v_max_n from (
    select count(*)::int + (count(*)::int % 2) as c
      from public.tournament_entries e
     where e.division_id = v_div.id and e.status = 'ACEPTADO'
     group by coalesce(e.group_label, '')) z;
  if coalesce(v_max_n, 0) < 2 then raise exception 'NOT_ENOUGH_TEAMS'; end if;
  v_rounds := (v_max_n - 1) * v_legs;

  v_date := v_start;
  for i in 1..v_rounds loop
    while not (extract(dow from v_date)::int = any (v_weekdays)) or v_date = any (v_skip) loop
      v_date := v_date + 1;
    end loop;
    v_dates := v_dates || v_date;
    v_slots := v_slots || 0;
    v_date := v_date + 1;
  end loop;

  for v_group in
    select distinct coalesce(e.group_label, '') from public.tournament_entries e
     where e.division_id = v_div.id and e.status = 'ACEPTADO' order by 1
  loop
    select array_agg(e.team_id order by coalesce(e.seed, 999), e.created_at, e.team_id) into v_teams
      from public.tournament_entries e
     where e.division_id = v_div.id and e.status = 'ACEPTADO' and coalesce(e.group_label, '') = v_group;
    v_n := cardinality(v_teams);
    if v_n < 2 then continue; end if;
    if v_n % 2 = 1 then v_teams := v_teams || null::uuid; v_n := v_n + 1; end if;

    for leg in 1..v_legs loop
      for r in 0..(v_n - 2) loop
        v_round_no := (leg - 1) * (v_n - 1) + r + 1;
        v_rest := '{}';
        for j in 0..(v_n - 2) loop
          v_rest := v_rest || v_teams[2 + ((j + r) % (v_n - 1))];
        end loop;
        v_arr := array[v_teams[1]] || v_rest;

        insert into public.tournament_rounds (stage_id, number, name, group_label)
        values (p_stage_id, v_round_no, 'Fecha ' || v_round_no, nullif(v_group, ''))
        returning id into v_round_id;

        for i in 0..(v_n / 2 - 1) loop
          v_a := v_arr[1 + i];
          v_b := v_arr[v_n - i];
          continue when v_a is null or v_b is null;
          if (i = 0 and r % 2 = 1) or (i > 0 and i % 2 = 1) then
            v_tmp := v_a; v_a := v_b; v_b := v_tmp;
          end if;
          if leg = 2 then v_tmp := v_a; v_a := v_b; v_b := v_tmp; end if;

          v_slot := v_slots[v_round_no];
          v_slots[v_round_no] := v_slot + 1;

          insert into public.matches
            (team_a_id, team_b_id, season_id, status, match_type, format, scheduled_at, duration_minutes,
             venue_id, location, location_lat, location_lng, tournament_id, division_id, round_id)
          select v_a, v_b, v_season, 'CONFIRMADO', v_type, v_div.format,
                 public.tournament_local_time(v_dates[v_round_no], v_time + make_interval(mins => (v_slot / v_nv) * v_minutes)),
                 v_minutes, ven.id, ven.name, ven.lat, ven.lng, v_div.tournament_id, v_div.id, v_round_id
            from (select 1) one
            left join public.venues ven on ven.id = v_venues[1 + (v_slot % v_nv)];
          v_count := v_count + 1;
        end loop;
      end loop;
    end loop;
  end loop;

  return v_count;
end;
$function$;
