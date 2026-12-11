-- ============================================================
-- 736-torneos-ranking-oculto — los equipos «solo torneo» no aparecen en
-- las fotos de ranking (pgTAP)
-- ============================================================
-- Decisión de Agustín (11/12): un equipo sin cuenta mueve su puntaje por
-- dentro, pero no aparece en ningún ranking hasta que un capitán lo reclame.
-- 1) El cierre de temporada (transition_season) le deja la posición en NULL.
-- 2) Los destacados semanales del panel (content_weekly_highlights) no lo
--    eligen ni como «mayor salto» ni entre los líderes de su zona.
-- Alfa (…a0) pasa a ser «solo torneo»; Beta (…b0) queda como testigo.
-- ============================================================

begin;
select plan(4);

update teams set tournament_only = true where id = '0c000000-0000-0000-0000-0000000000a0';

-- Un salto enorme de Alfa en la semana: sin el filtro, sería el destacado.
insert into matches (id, team_a_id, team_b_id, status, finished_at)
values ('0d736000-0000-0000-0000-000000000001', '0c000000-0000-0000-0000-0000000000a0',
        '0c000000-0000-0000-0000-0000000000b0', 'FINALIZADO', now());
insert into elo_history (team_id, season_id, match_id, elo_before, elo_after, delta, created_at)
select '0c000000-0000-0000-0000-0000000000a0', s.id, '0d736000-0000-0000-0000-000000000001', 1000, 1900, 900, now()
from seasons s where s.is_active;
insert into team_rankings (team_id, format, elo_score)
select t.id, t.preferred_format, 5000 from teams t where t.id = '0c000000-0000-0000-0000-0000000000a0'
on conflict (team_id, format) do update set elo_score = 5000;

create temp table t_old on commit drop as select id from seasons where is_active;
grant select on t_old to authenticated;

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');

select isnt(
  (select content_weekly_highlights() -> 'elo_jump' ->> 'team_id'),
  '0c000000-0000-0000-0000-0000000000a0',
  'Destacados: un equipo «solo torneo» no es el mayor salto de la semana');

select ok(
  not coalesce((select content_weekly_highlights() -> 'zone_leaders' -> 'teams') @> '[{"team_id":"0c000000-0000-0000-0000-0000000000a0"}]', false),
  'Destacados: un equipo «solo torneo» no está entre los líderes de su zona');

create temp table t_new on commit drop as
select transition_season('__TEST 736 Nueva', '2027-01-01', '2027-06-30') as id;

select tests.clear_auth();

select is(
  (select rank_category from season_standings ss
    where ss.team_id = '0c000000-0000-0000-0000-0000000000a0'
      and ss.season_id = (select id from t_old)),
  null,
  'Cierre de temporada: el equipo «solo torneo» queda sin posición');

select isnt(
  (select rank_category from season_standings ss
    where ss.team_id = '0c000000-0000-0000-0000-0000000000b0'
      and ss.season_id = (select id from t_old)),
  null,
  'Cierre de temporada: el equipo común sigue con su posición');

select * from finish();
rollback;
