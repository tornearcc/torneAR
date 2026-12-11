-- ============================================================
-- SEED TORNEOS DEMO — cuentas de prueba y «Copa del Oeste» (solo local)
-- ------------------------------------------------------------
-- Login (contraseña Demo2026!):
--   org.demo@tornear.com      organizador de la Copa del Oeste
--   capitan.demo@tornear.com  capitán de Galácticos FC (inscripto)
--   jugador.demo@tornear.com  jugador de Galácticos FC, con goles
--   usuario.demo@tornear.com  sin equipo: descubre el torneo en Mercado
-- Las cuatro tienen la función «torneos». Sus equipos son «solo torneo»:
-- no aparecen para nadie más. La versión para producción está en
-- knowledge/borradores/torneos-demo-prender.sql (fuera del repo de la app).
--
-- Copa del Oeste: F7 masculino, 2 zonas de 4, dos ruedas (6 fechas, 24
-- partidos) los sábados. Las 3 primeras fechas ya se jugaron (cargadas en
-- silencio, como las fechas viejas de un torneo que ya arrancó).
-- ⚠️ NUNCA correr esto contra producción.
-- ============================================================

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
select '00000000-0000-0000-0000-000000000000', x.id, 'authenticated', 'authenticated', x.email,
       crypt('Demo2026!', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
       jsonb_build_object('accepted_tyc', true, 'accepted_privacy', true, 'legal_acceptance_date', now(),
                          'tyc_version', '11 de Septiembre, 2026', 'privacy_version', '21 de Octubre, 2026'),
       now(), now(), '', '', '', ''
from (values
  ('0a7d0000-0000-0000-0000-000000000001'::uuid, 'org.demo@tornear.com'),
  ('0a7d0000-0000-0000-0000-000000000002'::uuid, 'capitan.demo@tornear.com'),
  ('0a7d0000-0000-0000-0000-000000000003'::uuid, 'jugador.demo@tornear.com'),
  ('0a7d0000-0000-0000-0000-000000000004'::uuid, 'usuario.demo@tornear.com')) x(id, email);

insert into profiles (id, auth_user_id, username, full_name, zone, preferred_position, is_admin, strong_foot, favorite_team, date_of_birth, gender)
values
  ('0b7d0000-0000-0000-0000-000000000001', '0a7d0000-0000-0000-0000-000000000001', 'org_demo',     'Organizador Demo', 'Palermo', 'CUALQUIERA',    false, 'RIGHT', 'River Plate',  '1985-04-10', 'M'),
  ('0b7d0000-0000-0000-0000-000000000002', '0a7d0000-0000-0000-0000-000000000002', 'capitan_demo', 'Capitán Demo',     'Palermo', 'MEDIOCAMPISTA', false, 'RIGHT', 'Boca Juniors', '1994-02-18', 'M'),
  ('0b7d0000-0000-0000-0000-000000000003', '0a7d0000-0000-0000-0000-000000000003', 'jugador_demo', 'Jugador Demo',     'Palermo', 'DELANTERO',     false, 'LEFT',  'Racing Club',  '1999-08-03', 'M'),
  ('0b7d0000-0000-0000-0000-000000000004', '0a7d0000-0000-0000-0000-000000000004', 'usuario_demo', 'Usuario Demo',     'Palermo', 'DEFENSOR',      false, 'RIGHT', 'Independiente','2001-11-22', 'M');

insert into feature_access (profile_id, feature)
select id, 'torneos' from profiles where id::text like '0b7d0000-%';
insert into tournament_organizers (profile_id) values ('0b7d0000-0000-0000-0000-000000000001');

-- Equipo de la app del capitán demo (también «solo torneo»: no se lista).
insert into teams (id, name, category, zone, preferred_format, tournament_only)
values ('0c7d0000-0000-0000-0000-000000000001', 'Galácticos FC', 'HOMBRES', 'Palermo', 'FUTBOL_7', true);
insert into team_members (team_id, profile_id, role) values
  ('0c7d0000-0000-0000-0000-000000000001', '0b7d0000-0000-0000-0000-000000000002', 'CAPITAN'),
  ('0c7d0000-0000-0000-0000-000000000001', '0b7d0000-0000-0000-0000-000000000003', 'JUGADOR');

do $$
declare
  v_t uuid;
  v_d uuid;
  v_stage uuid;
  v_entry uuid;
  v_team uuid;
  v_names text[] := array['Tercer Tiempo','La Banda FC','Los Pibes FC','Real Asado','Dep. Potrero','Sporting Esquina','Atl. Tablón'];
  v_first text[] := array['Nico','Mati','Fran','Leo','Tomi','Juan','Seba','Lucho','Gonza','Facu','Pablo','Rodri','Maxi','Nacho'];
  v_last  text[] := array['Gómez','Ruiz','López','Sosa','Díaz','Pérez','Romero','Acosta','Benítez','Medina','Herrera','Suárez'];
  v_start date;
  m record;
  v_ga int;
  v_gb int;
  v_events jsonb;
  v_pa uuid[];
  v_pb uuid[];
  i int := 0;
begin
  perform set_config('request.jwt.claims', '{"sub":"0a7d0000-0000-0000-0000-000000000001","role":"authenticated"}', true);

  v_t := public.create_tournament('Copa del Oeste', 'Palermo',
    'Torneo de fútbol 7 de los sábados. Dos zonas de cuatro, ida y vuelta, y después la llave.');
  update tournaments set is_demo = true where id = v_t;
  perform public.update_tournament(v_t, jsonb_build_object(
    'instagram', '@copadeloeste',
    'contact', 'Escribinos por Instagram para anotarte',
    'prizes', 'Campeón: trofeo, medallas y la inscripción del próximo torneo. Goleador y valla menos vencida: medalla.',
    'rules_text', 'Partidos de 2 tiempos de 25 minutos. 5 amarillas = 1 fecha de suspensión. Roja directa = 1 fecha.',
    'venue_ids', jsonb_build_array('0e000000-0000-0000-0000-0000000000d1', '0e000000-0000-0000-0000-0000000000d2'),
    'sponsors', jsonb_build_array(jsonb_build_object('name', 'Parrilla Don Tito', 'url', 'https://instagram.com/'))));
  v_d := public.upsert_tournament_division(v_t, '{"name":"Masculino","category":"HOMBRES","format":"FUTBOL_7"}'::jsonb, 'ZONAS_LLAVE');
  select id into v_stage from tournament_stages where division_id = v_d and kind = 'LIGA';
  perform public.update_tournament_stage(v_stage, 2::smallint, 2::smallint, 2::smallint);

  -- Galácticos entra con su plantel de la app + 5 sin cuenta.
  insert into tournament_entries (division_id, team_id, status, group_label)
  values (v_d, '0c7d0000-0000-0000-0000-000000000001', 'ACEPTADO', 'A') returning id into v_entry;
  perform public.sync_entry_roster(v_entry);
  for j in 1..5 loop
    perform public.add_tournament_player(v_entry, v_first[j] || ' ' || v_last[j], (j + 1)::smallint);
  end loop;

  for k in 1..7 loop
    v_team := public.create_tournament_team(v_d, v_names[k]);
    select id into v_entry from tournament_entries where team_id = v_team;
    perform public.set_entry_group(v_entry, case when k <= 3 then 'A' else 'B' end);
    for j in 1..7 loop
      perform public.add_tournament_player(v_entry,
        v_first[1 + ((k * 3 + j) % 14)] || ' ' || v_last[1 + ((k * 5 + j * 2) % 12)], (j + 1)::smallint);
    end loop;
  end loop;

  -- Primer sábado: hace tres semanas.
  v_start := current_date - ((extract(dow from current_date)::int + 1) % 7) - 21;
  perform public.generate_league_fixture(v_stage, jsonb_build_object(
    'legs', 2, 'start_date', v_start, 'weekdays', jsonb_build_array(6), 'start_time', '14:00', 'match_minutes', 60,
    'venue_ids', jsonb_build_array('0e000000-0000-0000-0000-0000000000d1', '0e000000-0000-0000-0000-0000000000d2')));
  perform public.set_tournament_status(v_t, 'EN_CURSO');

  for m in
    select mt.id, mt.team_a_id, mt.team_b_id
      from matches mt join tournament_rounds r on r.id = mt.round_id
     where mt.division_id = v_d and r.number <= 3
     order by r.number, mt.scheduled_at, mt.id
  loop
    i := i + 1;
    v_ga := (i * 7) % 4;
    v_gb := (i * 3) % 3;
    -- Jugadores con cuenta primero, así el jugador demo hace goles.
    select array_agg(p.id order by coalesce(p.profile_id = '0b7d0000-0000-0000-0000-000000000003', false) desc, p.shirt_number nulls first, p.id)
      into v_pa from tournament_players p join tournament_entries e on e.id = p.entry_id
     where e.division_id = v_d and e.team_id = m.team_a_id;
    select array_agg(p.id order by p.shirt_number nulls first, p.id)
      into v_pb from tournament_players p join tournament_entries e on e.id = p.entry_id
     where e.division_id = v_d and e.team_id = m.team_b_id;
    v_events := '[]'::jsonb;
    if v_ga > 0 then
      v_events := v_events || jsonb_build_object('player_id', v_pa[1], 'kind', 'GOL', 'quantity', greatest(v_ga - 1, 1));
      if v_ga > 1 then v_events := v_events || jsonb_build_object('player_id', v_pa[3], 'kind', 'GOL', 'quantity', 1); end if;
    end if;
    if v_gb > 0 then
      v_events := v_events || jsonb_build_object('player_id', v_pb[2], 'kind', 'GOL', 'quantity', v_gb);
    end if;
    v_events := v_events
      || jsonb_build_object('player_id', v_pb[4], 'kind', 'AMARILLA', 'quantity', 1)
      || jsonb_build_object('player_id', case when v_ga >= v_gb then v_pa[1] else v_pb[2] end, 'kind', 'MVP', 'quantity', 1);
    if i % 5 = 0 then
      v_events := v_events || jsonb_build_object('player_id', v_pa[5], 'kind', 'ROJA', 'quantity', 1);
    end if;
    perform public.submit_tournament_result(m.id, v_ga, v_gb, v_events);
  end loop;

  perform set_config('request.jwt.claims', null, true);
end;
$$;
