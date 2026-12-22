-- ============================================================
-- 776-partidos-sin-coordinar — recordatorios después de aceptar un desafío y
-- cierre a los 7 días (pgTAP)
-- ============================================================
-- Cubre 20261222230000 (P3-62). Equipos propios del archivo: A (capitán …0002),
-- B (capitán …0003), C (capitán …0008). Todo en BEGIN…ROLLBACK.
-- ============================================================

begin;
select plan(24);

update matches set status = 'CANCELADO' where status = 'PENDIENTE';
delete from match_coordination_nudges;

insert into teams (id, name, category, zone, preferred_format) values
  ('77600000-0000-0000-0000-00000000000a', 'Coord A', 'HOMBRES', 'Z776', 'FUTBOL_5'),
  ('77600000-0000-0000-0000-00000000000b', 'Coord B', 'HOMBRES', 'Z776', 'FUTBOL_5'),
  ('77600000-0000-0000-0000-00000000000c', 'Coord C', 'HOMBRES', 'Z776', 'FUTBOL_5');
insert into team_members (team_id, profile_id, role) values
  ('77600000-0000-0000-0000-00000000000a', '0b000000-0000-0000-0000-000000000002', 'CAPITAN'),
  ('77600000-0000-0000-0000-00000000000a', '0b000000-0000-0000-0000-000000000007', 'JUGADOR'),
  ('77600000-0000-0000-0000-00000000000b', '0b000000-0000-0000-0000-000000000003', 'CAPITAN'),
  ('77600000-0000-0000-0000-00000000000c', '0b000000-0000-0000-0000-000000000008', 'CAPITAN');

create function pg_temp.partido(p_id uuid, p_a text, p_b text, p_hace interval) returns void language sql as $$
  insert into public.matches (id, team_a_id, team_b_id, status, match_type, created_at)
  values (p_id, ('77600000-0000-0000-0000-00000000000' || p_a)::uuid,
          ('77600000-0000-0000-0000-00000000000' || p_b)::uuid, 'PENDIENTE', 'AMISTOSO', now() - p_hace) $$;
create function pg_temp.corre() returns text language plpgsql as $$
declare v text;
begin
  delete from public.notifications where data->>'kind' = 'match_coordination_reminder';
  perform public.remind_uncoordinated_matches();
  select coalesce(string_agg(right(profile_id::text, 1) || ':' || (data->>'stage') || ':' || (data->>'count'), ','
                             order by profile_id), '')
    into v from public.notifications where data->>'kind' = 'match_coordination_reminder';
  return v;
end $$;
create function pg_temp.cuerpo(p_profile text) returns text language sql as $$
  select title || ' | ' || body from public.notifications
   where data->>'kind' = 'match_coordination_reminder'
     and profile_id = ('0b000000-0000-0000-0000-00000000000' || p_profile)::uuid $$;

-- ─── Sin propuesta ───────────────────────────────────────────────────────────
select pg_temp.partido('77610000-0000-0000-0000-000000000001', 'a', 'b', '20 hours');
select is(pg_temp.corre(), '', 'R-1 antes de las 24 h no avisa');

update matches set created_at = now() - interval '25 hours' where id = '77610000-0000-0000-0000-000000000001';
select is(pg_temp.corre(), '2:SIN_PROPUESTA:1,3:SIN_PROPUESTA:1', 'R-2 a las 24 h avisa a los dos capitanes, no a los jugadores');
select is(pg_temp.cuerpo('2'),
  '📅 Falta la fecha contra Coord B | El desafío está aceptado, pero nadie propuso día y cancha. Proponelos desde el partido: si nadie propone ni escribe, se cancela solo.',
  'R-3 texto sin propuesta, con el rival de cada uno');
select is((select type::text || '|' || (data->>'match_id') from notifications
            where data->>'kind' = 'match_coordination_reminder' and profile_id = '0b000000-0000-0000-0000-000000000003'),
  'PROPUESTA_PARTIDO|77610000-0000-0000-0000-000000000001', 'R-4 abre el partido');
select is(pg_temp.corre(), '', 'R-5 no se repite');

-- ─── Propuesta sin responder ─────────────────────────────────────────────────
insert into match_proposals (id, match_id, proposed_by, from_team_id, format, match_type, scheduled_at, duration_minutes, created_at)
values ('77620000-0000-0000-0000-000000000001', '77610000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000002',
        '77600000-0000-0000-0000-00000000000a', 'FUTBOL_5', 'AMISTOSO', now() + interval '3 days', 60, now() - interval '2 hours');
select is(pg_temp.corre(), '', 'R-6 una propuesta reciente no se recuerda');
update match_proposals set created_at = now() - interval '25 hours' where id = '77620000-0000-0000-0000-000000000001';
select is(pg_temp.corre(), '3:SIN_RESPONDER:1', 'R-7 a las 24 h avisa solo al que la recibió');
select matches(pg_temp.cuerpo('3'),
  '^⏳ Coord A espera tu respuesta \| Te propuso jugar el [a-zé á]+ \d\d/\d\d a las \d\d:\d\d\. Aceptá', 'R-8 dice quién y cuándo');
select is(pg_temp.corre(), '', 'R-9 tampoco se repite');

-- ─── Vencida o rechazada ─────────────────────────────────────────────────────
alter table match_proposals disable trigger user;
update match_proposals set scheduled_at = now() - interval '1 hour' where id = '77620000-0000-0000-0000-000000000001';
select is(pg_temp.corre(), '2:PROPONER_OTRA:1,3:PROPONER_OTRA:1', 'R-10 si la fecha pasó, avisa a los dos');
select matches(pg_temp.cuerpo('2'), 'pasó sin respuesta', 'R-11 texto de vencida');

insert into match_proposals (id, match_id, proposed_by, from_team_id, format, match_type, scheduled_at, duration_minutes, status, created_at)
values ('77620000-0000-0000-0000-000000000002', '77610000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000003',
        '77600000-0000-0000-0000-00000000000b', 'FUTBOL_5', 'AMISTOSO', now() + interval '3 days', 60, 'RECHAZADA', now() - interval '10 minutes');
select is(pg_temp.corre(), '', 'R-12 una rechazada recién no se recuerda');
update match_proposals set created_at = now() - interval '24 hours' where id = '77620000-0000-0000-0000-000000000002';
select is(pg_temp.corre(), '2:PROPONER_OTRA:1,3:PROPONER_OTRA:1', 'R-13 rechazada y sin otra: avisa a los dos');
select matches(pg_temp.cuerpo('3'), 'nadie mandó otra', 'R-14 texto de rechazada');

-- ─── Varios partidos y exclusiones ───────────────────────────────────────────
delete from match_coordination_nudges;
select pg_temp.partido('77610000-0000-0000-0000-000000000002', 'a', 'c', '2 days');
select is(pg_temp.corre(), '2:PROPONER_OTRA:2,3:PROPONER_OTRA:1,8:SIN_PROPUESTA:1', 'R-15 un solo aviso por capitán con varios partidos');
select matches(pg_temp.cuerpo('2'), '^📅 Tenés 2 partidos sin coordinar \| Contra Coord B y Coord C\.', 'R-16 nombra a los rivales');

delete from match_coordination_nudges;
insert into cancellation_requests (match_id, requested_by_team_id, reason, is_late, status)
values ('77610000-0000-0000-0000-000000000001', '77600000-0000-0000-0000-00000000000a',
        'UNILATERAL', false, 'PENDIENTE');
select is(pg_temp.corre(), '2:SIN_PROPUESTA:1,8:SIN_PROPUESTA:1', 'R-17 con una cancelación pedida no insiste');
delete from match_coordination_nudges;
update teams set is_active = false where id = '77600000-0000-0000-0000-00000000000c';
select is(pg_temp.corre(), '', 'R-18 no avisa por equipos dados de baja');

select ok(
  not has_function_privilege('authenticated', 'public.remind_uncoordinated_matches()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.uncoordinated_match_nudges()', 'EXECUTE')
  and not has_table_privilege('authenticated', 'public.match_coordination_nudges', 'SELECT'),
  'R-19 los usuarios no la pueden usar');

-- ─── Cierre a los 7 días ─────────────────────────────────────────────────────
select pg_temp.partido('77610000-0000-0000-0000-000000000003', 'b', 'c', '8 days');
select pg_temp.partido('77610000-0000-0000-0000-000000000004', 'b', 'c', '8 days');
select pg_temp.partido('77610000-0000-0000-0000-000000000005', 'b', 'c', '6 days');
insert into conversations (id, type, match_id) values ('77630000-0000-0000-0000-000000000004', 'MATCH_CHAT', '77610000-0000-0000-0000-000000000004');
insert into messages (conversation_id, sender_profile_id, content)
values ('77630000-0000-0000-0000-000000000004', '0b000000-0000-0000-0000-000000000003', 'hola');
update matches set created_at = now() - interval '8 days' where id = '77610000-0000-0000-0000-000000000001';
select sweep_stale_matches();
select is((select status::text from matches where id = '77610000-0000-0000-0000-000000000003'), 'CANCELADO', 'C-1 8 días sin nada: se cierra');
select is((select status::text from matches where id = '77610000-0000-0000-0000-000000000004'), 'PENDIENTE', 'C-2 con un mensaje espera los 14 días');
select is((select status::text from matches where id = '77610000-0000-0000-0000-000000000001'), 'PENDIENTE', 'C-3 con una propuesta también');
select is((select status::text from matches where id = '77610000-0000-0000-0000-000000000005'), 'PENDIENTE', 'C-4 a los 6 días todavía no');
select matches((select body from notifications where type = 'PARTIDO_CANCELADO' and data->>'match_id' = '77610000-0000-0000-0000-000000000003' limit 1),
  '^Pasaron 7 días .*Buscan rival', 'C-5 el aviso dice 7 días y sugiere buscar rival');

select * from finish();
rollback;
