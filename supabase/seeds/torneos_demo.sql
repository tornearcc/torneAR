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
-- Relámpago de Verano (etapa 2): eliminación directa F5 de 8, cuartos
-- jugados y una semifinal definida por penales.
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

-- ── Relámpago de Verano (etapa 2): eliminación directa F5 de 8 ─────────────
-- Cuartos jugados hace dos sábados, semifinal 1 el sábado pasado (empatada,
-- definida por penales), semifinal 2 el próximo sábado. La final, a definir.
do $$
declare
  v_t uuid;
  v_d uuid;
  v_stage uuid;
  v_slots uuid[];
  v_names text[] := array['Los Halcones','Barrio Norte','La 12 FC','Juventud Unida','El Fortín','Villa Sur','Defensores','Club Ribera'];
  v_first text[] := array['Nico','Mati','Fran','Leo','Tomi','Juan','Seba','Lucho','Gonza','Facu','Pablo','Rodri'];
  v_last  text[] := array['Gómez','Ruiz','López','Sosa','Díaz','Pérez','Romero','Acosta','Benítez','Medina'];
  v_team uuid;
  v_entry uuid;
  v_sat date := current_date - ((extract(dow from current_date)::int + 1) % 7);
  m record;
  i int := 0;
  v_pa uuid;
  v_pb uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"0a7d0000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  v_t := public.create_tournament('Relámpago de Verano', 'Palermo',
    'Torneo relámpago de fútbol 5: 8 equipos, eliminación directa en tres sábados.');
  update tournaments set is_demo = true where id = v_t;
  perform public.update_tournament(v_t, jsonb_build_object(
    'instagram', '@relampagodeverano',
    'prizes', 'Campeón: camisetas para todo el equipo.',
    'rules_text', 'Partidos de 2 tiempos de 20 minutos. Si empatan, penales (3 por equipo y después uno y uno).',
    'venue_ids', jsonb_build_array('0e000000-0000-0000-0000-0000000000d1')));
  v_d := public.upsert_tournament_division(v_t,
    '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'ELIMINACION');
  select id into v_stage from tournament_stages where division_id = v_d and kind = 'LLAVE';

  for k in 1..8 loop
    v_team := public.create_tournament_team(v_d, v_names[k]);
    select id into v_entry from tournament_entries where team_id = v_team;
    for j in 1..6 loop
      perform public.add_tournament_player(v_entry,
        v_first[1 + ((k * 3 + j) % 12)] || ' ' || v_last[1 + ((k * 5 + j * 2) % 10)], (j + 1)::smallint);
    end loop;
  end loop;

  select array_agg(nullif(s ->> 'team_id', '')::uuid order by o) into v_slots
    from jsonb_array_elements(public.propose_bracket(v_stage) -> 'slots') with ordinality x(s, o);
  perform public.create_bracket(v_stage, v_slots);
  perform public.set_tournament_status(v_t, 'EN_CURSO');

  -- Cuartos: hace dos sábados; gana el local salvo en el 3.º.
  for m in
    select s.match_id id, s.slot, s.team_a_id, s.team_b_id from tournament_bracket_slots s
     where s.stage_id = v_stage and s.round_number = 1 order by s.slot
  loop
    perform public.update_tournament_match(m.id, (v_sat - 7) + time '15:00' + (m.slot - 1) * interval '1 hour',
      '0e000000-0000-0000-0000-0000000000d1', 'AMISTOSO');
    select p.id into v_pa from tournament_players p join tournament_entries e on e.id = p.entry_id
     where e.division_id = v_d and e.team_id = m.team_a_id order by p.shirt_number limit 1;
    select p.id into v_pb from tournament_players p join tournament_entries e on e.id = p.entry_id
     where e.division_id = v_d and e.team_id = m.team_b_id order by p.shirt_number limit 1;
    if m.slot = 3 then
      perform public.submit_tournament_result(m.id, 1, 2, jsonb_build_array(
        jsonb_build_object('player_id', v_pa, 'kind', 'GOL', 'quantity', 1),
        jsonb_build_object('player_id', v_pb, 'kind', 'GOL', 'quantity', 2)));
    else
      perform public.submit_tournament_result(m.id, 3, m.slot % 2, jsonb_build_array(
        jsonb_build_object('player_id', v_pa, 'kind', 'GOL', 'quantity', 3)));
    end if;
  end loop;

  -- Semifinales: la 1 el sábado pasado (2 a 2, penales 4 a 3); la 2 el próximo sábado.
  for m in
    select s.match_id id, s.slot from tournament_bracket_slots s
     where s.stage_id = v_stage and s.round_number = 2 order by s.slot
  loop
    i := i + 1;
    if i = 1 then
      perform public.update_tournament_match(m.id, v_sat + time '15:00', '0e000000-0000-0000-0000-0000000000d1', 'AMISTOSO');
      perform public.submit_tournament_result(m.id, 2, 2, '[]'::jsonb, null, 4, 3);
    else
      perform public.update_tournament_match(m.id, v_sat + 7 + time '16:00', '0e000000-0000-0000-0000-0000000000d1', 'AMISTOSO');
    end if;
  end loop;

  perform set_config('request.jwt.claims', null, true);
end;
$$;

-- ── Copa del Oeste · control (etapa 3) ──────────────────────────────────────
-- Cargan los capitanes y valida el organizador, con check-in. Galácticos ya
-- cargó su partido de la fecha 4 (queda «para validar») y Real Asado tiene una
-- quita de 1 punto.
do $$
declare
  v_t uuid;
  v_d uuid;
  v_m uuid;
  v_team uuid;
begin
  select id into v_t from tournaments where name = 'Copa del Oeste';
  select id into v_d from tournament_divisions where tournament_id = v_t;

  perform set_config('request.jwt.claims', '{"sub":"0a7d0000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  perform public.upsert_tournament_division(v_t, jsonb_build_object('id', v_d, 'result_mode', 'CAPITANES', 'checkin_required', true));
  select id into v_team from teams where name = 'Real Asado' and tournament_only;
  perform public.add_tournament_sanction(v_d, 'PUNTOS', v_team, null, null, 1, 'Incidentes en la fecha 3');

  select mt.id into v_m
    from matches mt join tournament_rounds r on r.id = mt.round_id
   where mt.division_id = v_d and r.number = 4
     and '0c7d0000-0000-0000-0000-000000000001' in (mt.team_a_id, mt.team_b_id);
  -- La fecha 4 ya se jugó (hace 2 horas): el capitán recién puede cargar cuando empieza.
  update matches set scheduled_at = now() - interval '2 hours' where id = v_m;
  perform set_config('request.jwt.claims', '{"sub":"0a7d0000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  perform public.propose_tournament_result(v_m, 2, 1);
  perform set_config('request.jwt.claims', null, true);
end;
$$;
