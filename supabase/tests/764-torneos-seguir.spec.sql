-- ============================================================
-- 764-torneos-seguir — seguir un torneo (pgTAP)
-- ============================================================
-- Organizador …10. Alfa FC (…a0): capitán …02, jugador …04 (en el plantel).
-- Beta United (…b0): capitán …03. Sigue desde afuera: …08 y …09.
-- ============================================================
begin;
select plan(36);

update app_settings set value = 1 where key = 'tournaments_public';
select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);
select tests.clear_auth();
delete from notifications; -- los que ya hubiera en la base local (rollback)
delete from tournament_follows;
create temp table t_ids (k text primary key, id uuid) on commit drop;
grant all on t_ids to authenticated;
create or replace function pg_temp.i(p text) returns uuid language sql as $$ select id from pg_temp.t_ids where k = p $$;
create or replace function pg_temp.soy(p text) returns void language sql as $$ select tests.authenticate_as_profile(('0a000000-0000-0000-0000-0000000000' || p)::uuid) $$;
create or replace function pg_temp.n(p_title text, p_who text default null) returns int language sql security definer as $$
  select count(*)::int from public.notifications
   where title like p_title and (p_who is null or profile_id = ('0b000000-0000-0000-0000-0000000000' || p_who)::uuid) $$;
create or replace function pg_temp.campo(p_title text, p_who text, p_campo text) returns text language sql security definer as $$
  select case p_campo when 'url' then data->>'url' when 'body' then body else title end from public.notifications
   where title like p_title and profile_id = ('0b000000-0000-0000-0000-0000000000' || p_who)::uuid order by created_at desc limit 1 $$;
create or replace function pg_temp.vinculo() returns text language sql as $$ select link from public.get_tournament_follow(pg_temp.i('t')) $$;

select pg_temp.soy('10');
insert into t_ids values ('t', public.create_tournament('Copa Seguida', 'Palermo'));
insert into t_ids values ('d', public.upsert_tournament_division(pg_temp.i('t'),
  '{"name":"Libre","category":"HOMBRES","format":"FUTBOL_5","counts_for_ranking":false}'::jsonb, 'LIGA'));

-- ── Seguir y dejar de seguir ────────────────────────────────────────────────
select pg_temp.soy('08');
select throws_ok(format('select public.set_tournament_follow(%L, true)', pg_temp.i('t')), 'NOT_ALLOWED', 'S-1 un borrador no se puede seguir');
select pg_temp.soy('10');
select public.set_tournament_status(pg_temp.i('t'), 'INSCRIPCION');
insert into t_ids values ('eA', public.invite_team_to_tournament(pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000a0'));
insert into t_ids values ('eB', public.invite_team_to_tournament(pg_temp.i('d'), '0c000000-0000-0000-0000-0000000000b0'));
select pg_temp.soy('02');
select public.respond_tournament_entry(pg_temp.i('eA'), true);
select pg_temp.soy('03');
select public.respond_tournament_entry(pg_temp.i('eB'), true);
select tests.clear_auth();
delete from tournament_players where entry_id in (pg_temp.i('eA'), pg_temp.i('eB')) and profile_id is distinct from '0b000000-0000-0000-0000-000000000004';

select pg_temp.soy('08');
select is(pg_temp.vinculo(), null, 'S-2 sin seguir no hay vínculo');
select lives_ok(format('select public.set_tournament_follow(%L, true)', pg_temp.i('t')), 'S-3 se sigue');
select lives_ok(format('select public.set_tournament_follow(%L, true)', pg_temp.i('t')), 'S-4 dos veces no falla');
select is(pg_temp.vinculo(), 'SIGUE', 'S-5 queda «Siguiendo»');
select is((select followers from public.get_tournament_follow(pg_temp.i('t'))), null, 'S-6 un usuario común no ve cuántos son');
select is((select link from public.get_my_tournament_links() where tournament_id = pg_temp.i('t')), 'SIGUE', 'S-7 sale en «Tus torneos»');
select public.set_tournament_follow(pg_temp.i('t'), false);
select is(pg_temp.vinculo(), null, 'S-8 se deja de seguir');
select public.set_tournament_follow(pg_temp.i('t'), true);

select pg_temp.soy('04');
select is(pg_temp.vinculo(), 'JUEGA', 'S-9 el del plantel ya lo tiene');
select public.set_tournament_follow(pg_temp.i('t'), true);
select is(pg_temp.vinculo(), 'JUEGA', 'S-10 aunque lo siga, figura como que juega');
select pg_temp.soy('02');
select is(pg_temp.vinculo(), 'JUEGA', 'S-11 el capitán también');
select pg_temp.soy('10');
select is(pg_temp.vinculo(), 'STAFF', 'S-12 el organizador, como organizador');
select is((select followers from public.get_tournament_follow(pg_temp.i('t'))), 1, 'S-13 y ve uno solo: el que juega no cuenta');

-- ── Arranca ─────────────────────────────────────────────────────────────────
select tests.clear_auth();
insert into t_ids select 'liga', id from tournament_stages where division_id = pg_temp.i('d');
select pg_temp.soy('10');
insert into t_ids values ('r1', public.create_tournament_round(pg_temp.i('liga')));
insert into t_ids values ('r2', public.create_tournament_round(pg_temp.i('liga')));
insert into t_ids values ('m1', public.create_tournament_match(pg_temp.i('r1'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '2 hours'));
insert into t_ids values ('m2', public.create_tournament_match(pg_temp.i('r2'), '0c000000-0000-0000-0000-0000000000a0', '0c000000-0000-0000-0000-0000000000b0', now() - interval '1 hour'));
select public.set_tournament_status(pg_temp.i('t'), 'EN_CURSO');
select is(pg_temp.n('%Arrancó Copa Seguida', '08'), 1, 'A-1 al que sigue le llega que arrancó');
select is(pg_temp.campo('%Arrancó%', '08', 'body'), 'Ya podés ver el fixture.', 'A-2 sin hablarle de «tus partidos»');
select is(pg_temp.n('%Arrancó%', '04'), 1, 'A-3 al que juega y sigue, uno solo');
select is(pg_temp.n('%Arrancó%', '09'), 0, 'A-4 al que no lo sigue, ninguno');

-- ── Resultados nuevos ───────────────────────────────────────────────────────
select tests.clear_auth();
select is(public.notify_tournament_followers_results(), 0, 'R-1 sin resultados no avisa');
select pg_temp.soy('10');
select public.submit_tournament_result(pg_temp.i('m1'), 1, 0, '[]'::jsonb);
select tests.clear_auth();
-- En la prueba now() no avanza: se corre para atrás el momento de seguir.
update tournament_follows set created_at = now() - interval '5 hours';
insert into tournament_follows (tournament_id, profile_id) values (pg_temp.i('t'), '0b000000-0000-0000-0000-000000000009');
select is(public.notify_tournament_followers_results(), 1, 'R-2 con un resultado avisa a uno');
select is(pg_temp.campo('Hay resultados%', '08', 'title'), 'Hay resultados nuevos: Fecha 1', 'R-3 dice qué fecha');
select is(pg_temp.campo('Hay resultados%', '08', 'url'), 'tornear://tournament/' || pg_temp.i('t') || '?division=' || pg_temp.i('d') || '&round=' || pg_temp.i('r1'), 'R-4 abre esa fecha');
select is(pg_temp.n('Hay resultados%', '04'), 0, 'R-5 al que juega no');
select is(pg_temp.n('Hay resultados%', '09'), 0, 'R-6 ni al que lo siguió después');
select is(public.notify_tournament_followers_results(), 0, 'R-7 correrla de nuevo no repite');

-- Ayer se mandó el resumen; hoy se carga otro partido y se corrige el anterior.
update tournament_notices set created_at = now() - interval '1 day', ref = 'ayer' where kind = 'SIGUEN_RESULTADOS' and tournament_id = pg_temp.i('t');
update tournament_result_log set created_at = now() - interval '25 hours' where match_id = pg_temp.i('m1');
update tournament_follows set created_at = now() - interval '2 days';
select pg_temp.soy('10');
select public.correct_tournament_result(pg_temp.i('m1'), 2, 0, '[]'::jsonb);
select tests.clear_auth();
select is(public.notify_tournament_followers_results(), 0, 'R-8 una corrección no avisa');
select pg_temp.soy('10');
select public.submit_tournament_result(pg_temp.i('m2'), 3, 0, '[]'::jsonb);
select tests.clear_auth();
select is(public.notify_tournament_followers_results(), 2, 'R-9 otro día, otro aviso a los dos');
select is(pg_temp.campo('Hay resultados%: Fecha 2', '08', 'title'), 'Hay resultados nuevos: Fecha 2', 'R-10 solo con la fecha nueva');

-- ── Termina y se cancela ────────────────────────────────────────────────────
select pg_temp.soy('10');
select public.set_tournament_status(pg_temp.i('t'), 'FINALIZADO');
select is(pg_temp.n('🏆 Terminó Copa Seguida', '08'), 1, 'F-1 al que sigue le llega el final');
select ok(pg_temp.campo('🏆 Terminó%', '08', 'body') like 'Campeón: Alfa%', 'F-2 con el campeón');
select is(pg_temp.n('🏆 Terminó%', '04'), 0, 'F-3 el que juega recibe solo el suyo');
select pg_temp.soy('11');
select throws_ok(format('select public.set_tournament_follow(%L, true)', pg_temp.i('t')), 'FOLLOW_NOT_AVAILABLE', 'F-4 terminado ya no se puede seguir');
select pg_temp.soy('10');
select public.set_tournament_status(pg_temp.i('t'), 'EN_CURSO');
select public.set_tournament_status(pg_temp.i('t'), 'FINALIZADO');
select is(pg_temp.n('%Arrancó%', '08') || ':' || pg_temp.n('🏆 Terminó%', '08'), '1:1', 'F-5 reabrir y terminar no repite');
select public.set_tournament_status(pg_temp.i('t'), 'CANCELADO');
select is(pg_temp.n('Se canceló Copa Seguida', '08'), 1, 'F-6 la cancelación avisa');

-- ── Permisos y borrado de cuenta ────────────────────────────────────────────
select throws_ok('select * from public.tournament_follows', '42501', null, 'X-1 la tabla no se lee');
select throws_ok(format('select public.tournament_follower_ids(%L)', pg_temp.i('t')), '42501', null, 'X-2 ni quiénes siguen');
select pg_temp.soy('08');
select public.delete_own_account();
select tests.clear_auth();
select is((select count(*)::int from tournament_follows where profile_id = '0b000000-0000-0000-0000-000000000008'), 0, 'X-3 borrar la cuenta borra lo que seguía');

select * from finish();
rollback;
