# Torneos · Etapa 1 (base y liga) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un organizador habilitado arme y lleve un torneo de liga completo desde la app (equipos con y sin cuenta, planteles, fixture, resultados que mueven el puntaje y se pueden corregir, tabla y goleadores), visible solo para cuentas habilitadas, con cuentas de prueba cargadas.

**Architecture:** Los partidos de torneo son filas de `matches` con `tournament_id`, así reutilizan Partidos, historial, estadísticas y el motor de puntaje (`apply_match_outcome`). Todo lo nuevo se escribe por RPCs `SECURITY DEFINER` que validan el rol del usuario en ese torneo; las lecturas también son RPCs, y todas pasan por `can_see_tournaments()`. La app suma pantallas nuevas bajo `app/tournament/` y `app/organizer/`, con componentes en `components/tournaments/`.

**Tech Stack:** Postgres (Supabase) + pgTAP; Expo 57 / React Native 0.86 / Expo Router; NativeWind; Zod 4; Vitest.

**Spec:** `docs/superpowers/specs/2026-11-24-torneos-design.md` (v3: la PARTE 3 manda). Copia de trabajo para Juani: `mvps/2-en-trabajo/01-torneos/diseno.md`.

## Global Constraints

- **Nada a producción** sin que Agustín lo revise: ni `supabase db push`, ni `eas update`. Cada tarea termina en commit sobre la rama `feat/torneos-etapa-1` (desde `develop`); PR a `develop` cuando la etapa esté completa.
- **Solo JS:** ninguna dependencia nativa nueva ni cambios en `app.json` (sale por OTA sobre el runtime 1.3.0). El check de fingerprint del CI tiene que dar igual.
- **Texto en pantalla:** español rioplatense; **nunca «ELO»: «puntaje»**. Sin «torneo» genérico en botones: verbos concretos («Crear torneo», «Cargar resultado»).
- **Celulares:** cada pantalla se ve bien a **360 dp y 390 dp** de ancho; áreas táctiles ≥ 44 dp; pestañas deslizables; tabla con equipo fijo; teclado que no tape; letra del sistema hasta 1,3×.
- **Reglas del repo:** `tornear/CLAUDE.md` (sin `any`, NativeWind sin `StyleSheet.create`, `@/` imports, errores con `getGenericSupabaseErrorMessage` + `useCustomAlert`, consultas solo en `lib/`).
- **Funciones SQL:** `SECURITY DEFINER`, `SET search_path = ''`, nombres calificados con `public.`, `REVOKE ... FROM PUBLIC, anon` y `GRANT EXECUTE ... TO authenticated` solo en las que llama la app. Tablas nuevas con RLS activado y sin políticas de escritura (todo por RPC).
- **Visibilidad:** `public.can_see_tournaments()` = `public.has_feature('torneos') OR app_settings.tournaments_public = 1`. Un torneo `is_demo` solo lo ve quien tiene `has_feature('torneos')`.
- **Equipos «solo torneo»** (`teams.tournament_only = true`): mueven puntaje, pero no aparecen en ranking, búsquedas, sugeridos, «Buscan rival», ni se los puede desafiar.
- **Puntaje:** los partidos de torneo usan `apply_match_outcome` sin cambios; las reglas antiabuso (`is_ranking_match_allowed`, tope de 3 en `send_challenge`) ignoran partidos con `tournament_id`.
- **Migraciones:** una por tarea de base, con prefijo `20261211` + hora creciente (`160000`, `161000`, …). Tests pgTAP en `supabase/tests/730-*.spec.sql` en adelante.

## Review Focus

1. **Corregir un resultado dos veces seguidas** → el puntaje termina igual que si se hubiera cargado directo el último resultado (test en Tarea 5: `T6-corregir-dos-veces`).
2. **Equipo de la app con un integrante que también está en otro equipo del mismo torneo** → no se bloquea (decisión 1.4 paso 3), pero sus goles cuentan solo para el equipo donde se cargaron (test en Tarea 5: `T6-jugador-en-dos-equipos`).
3. **Número impar de equipos en el fixture** → cada fecha deja un equipo libre y nadie juega dos veces el mismo día (test en Tarea 4: `T5-impar`).
4. **El organizador también es capitán de un equipo del torneo** → no puede cargar ni corregir los partidos de su equipo (test en Tarea 5: `T6-organizador-propio-equipo`).
5. **Cargar el resultado de una fecha de hace 10 días** → suma puntaje y no crea ninguna notificación (test en Tarea 5: `T6-fecha-vieja-silenciosa`).

---

## Mapa de archivos

**Base (`tornear/supabase/`)**
- `migrations/20261211160000_torneos_acceso.sql` — `feature_access`, `has_feature`, organizadores, `can_see_tournaments`.
- `migrations/20261211161000_torneos_estructura.sql` — enums, `tournaments`, `tournament_staff`, `tournament_divisions`, `tournament_stages`, RPCs de alta y edición.
- `migrations/20261211162000_torneos_equipos.sql` — `teams.tournament_only`, ocultamiento, `tournament_entries`, `tournament_players`, inscripción.
- `migrations/20261211163000_torneos_fixture.sql` — columnas en `matches`, `tournament_rounds`, generador de liga, alta/edición de partidos, exclusiones de barridos y antiabuso.
- `migrations/20261211164000_torneos_resultados.sql` — eventos, libro de cambios, carga, corrección y anulación.
- `migrations/20261211165000_torneos_lecturas.sql` — tabla, goleadores, fixture, perfil, listados.
- `seeds/torneos_demo.sql` + entrada en `config.toml` `sql_paths` — cuentas y «Copa del Oeste» locales.
- `tests/730-torneos-acceso.spec.sql` … `735-torneos-lecturas.spec.sql`.

**Producción (solo el script, no se corre):** `knowledge/borradores/torneos-demo-prender.sql` (con corrida en seco).

**App (`tornear/`)**
- `lib/tournaments-api.ts` — wrappers de RPC (uno por RPC). `lib/schemas/tournament.ts` — Zod. `lib/tournament-helpers.ts` — funciones puras (+ `lib/tournament-helpers.test.ts`).
- `hooks/useTournamentsAccess.ts` — `{ canSee: boolean; isOrganizer: boolean; loading: boolean }`.
- `components/tournaments/` — `ScrollTabs.tsx`, `StandingsTable.tsx`, `FixtureList.tsx`, `ScorersList.tsx`, `TournamentHeader.tsx`, `TournamentInfo.tsx`, `DivisionSelector.tsx`, `TournamentCard.tsx`, `ScoreStepper.tsx`, `ResultEventsEditor.tsx`, `RosterEditor.tsx`, `types.ts`.
- `app/tournament/[id].tsx`, `app/tournament-join.tsx`.
- `app/organizer/index.tsx`, `app/organizer/create.tsx`, `app/organizer/[id]/index.tsx`, `app/organizer/[id]/entry/[entryId].tsx`, `app/organizer/[id]/fixture.tsx`, `app/organizer/[id]/result/[matchId].tsx`.
- Modificar: `app/(tabs)/market.tsx` (pestaña Torneos), `app/team-stats.tsx` (sección Torneos), `components/matches/MatchCard.tsx` (etiqueta), `app/(tabs)/profile.tsx` (entrada «Mis torneos»), `lib/deep-linking.ts` (ruta `tournament-join`), `types/supabase.ts` (regenerado).

---

### Task 1: Acceso, organizadores y visibilidad

**Files:**
- Create: `supabase/migrations/20261211160000_torneos_acceso.sql`
- Test: `supabase/tests/730-torneos-acceso.spec.sql`

**Interfaces:**
- Produces:
  - tabla `public.feature_access(profile_id uuid → profiles, feature text, granted_by uuid, granted_at timestamptz, PK(profile_id, feature))`
  - tabla `public.tournament_organizers(profile_id uuid PK → profiles, enabled_by uuid, enabled_at timestamptz, revoked_at timestamptz)`
  - `public.has_feature(p_feature text) returns boolean` (de `auth.uid()`)
  - `public.can_see_tournaments() returns boolean`
  - `public.is_tournament_organizer() returns boolean` (fila sin `revoked_at`)
  - `public.admin_set_tournament_organizer(p_profile_id uuid, p_enabled boolean) returns void` — solo `profiles.is_admin`; al habilitar también da `feature_access('torneos')`.
  - `app_settings` fila `tournaments_public` = 0.

- [ ] **Step 1: Escribir el test** con fixtures del seed de testing (un admin y dos perfiles comunes):
  - `has_feature('torneos')` es false para un perfil común; true después de `admin_set_tournament_organizer(perfil, true)`.
  - Un no admin que llama `admin_set_tournament_organizer` → `throws_ok` con `'NOT_ADMIN'`.
  - `is_tournament_organizer()` false después de `admin_set_tournament_organizer(perfil, false)` (queda `revoked_at`).
  - `can_see_tournaments()` true para todos con `tournaments_public = 1`.
  - Privilegios: `anon` no puede ejecutar ninguna; `authenticated` no puede insertar en `feature_access`.
- [ ] **Step 2:** `npx supabase test db` → falla (no existen).
- [ ] **Step 3:** Escribir la migración.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` → PASS completo.
- [ ] **Step 5:** Commit `feat(torneos): acceso por cuenta y organizadores habilitados`.

### Task 2: Torneo, divisiones y fases

**Files:**
- Create: `supabase/migrations/20261211161000_torneos_estructura.sql`
- Test: `supabase/tests/731-torneos-estructura.spec.sql`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - enums `tournament_status` (`BORRADOR`,`INSCRIPCION`,`EN_CURSO`,`FINALIZADO`,`CANCELADO`), `tournament_staff_role` (`ORGANIZADOR`,`ADMINISTRADOR`,`ARBITRO`), `tournament_stage_kind` (`LIGA`,`LLAVE`).
  - `tournaments(id, owner_id, name, slug unique, shield_url, description, rules_text, zone text → zones, venue_ids uuid[], contact text, instagram text, prizes text, sponsors jsonb default '[]', status default 'BORRADOR', is_demo bool default false, join_code text unique, created_at, updated_at)`. `join_code` = 6 caracteres sin ambiguos (sin 0/O/1/I).
  - `tournament_staff(tournament_id, profile_id, role, PK(tournament_id, profile_id))`.
  - `tournament_divisions(id, tournament_id, name, category team_category, format team_format, points_win int default 3, points_draw int default 1, points_loss int default 0, tiebreakers text[] default '{DG,GF,ENTRE_ELLOS,FAIR_PLAY,SORTEO}', counts_for_ranking bool default true, min_roster int, position int)`.
  - `tournament_stages(id, division_id, position, kind, name, legs smallint default 1 check (legs in (1,2)), group_count smallint default 1, qualify_per_group smallint)`.
  - `public.tournament_role(p_tournament_id uuid) returns tournament_staff_role` (null si no es staff; admin de TorneAR cuenta como `ORGANIZADOR`).
  - `public.create_tournament(p_name text, p_zone text, p_description text default null) returns uuid` — requiere `is_tournament_organizer()`; crea staff `ORGANIZADOR`; pasa por `enforce_clean_text` (mismo filtro que `teams.name`).
  - `public.update_tournament(p_tournament_id uuid, p_patch jsonb) returns void` — claves permitidas: `name, shield_url, description, rules_text, venue_ids, contact, instagram, prizes, sponsors`; otras → `'INVALID_FIELD'`.
  - `public.upsert_tournament_division(p_tournament_id uuid, p_division jsonb, p_template text default 'LIGA') returns uuid` — plantillas `LIGA`, `LIGA_PLAYOFFS`, `ZONAS_LLAVE`, `ELIMINACION`, `ORO_PLATA`: crea las fases correspondientes (en esta etapa solo la fase `LIGA` se puede jugar; las `LLAVE` quedan creadas para la etapa 2).
  - `public.set_tournament_status(p_tournament_id uuid, p_status tournament_status) returns void` — transiciones válidas: BORRADOR→INSCRIPCION→EN_CURSO→FINALIZADO; cualquiera→CANCELADO.

- [ ] **Step 1: Test:**
  - Un no organizador que llama `create_tournament` → `'NOT_ORGANIZER'`.
  - Organizador crea «Copa Test» → existe fila de staff `ORGANIZADOR` y `join_code` de 6 caracteres.
  - Nombre con insulto → el mismo error que `teams.name`.
  - `upsert_tournament_division(..., 'ZONAS_LLAVE')` crea 2 fases (`LIGA` posición 1, `LLAVE` posición 2).
  - Otro usuario no staff llama `update_tournament` → `'NOT_STAFF'`.
  - `set_tournament_status` de BORRADOR a FINALIZADO → `'INVALID_TRANSITION'`.
- [ ] **Step 2:** correr → falla.
- [ ] **Step 3:** migración.
- [ ] **Step 4:** reset + test → PASS.
- [ ] **Step 5:** Commit `feat(torneos): torneo, divisiones y fases`.

### Task 3: Equipos «solo torneo», inscripción y planteles

**Files:**
- Create: `supabase/migrations/20261211162000_torneos_equipos.sql`
- Test: `supabase/tests/732-torneos-equipos.spec.sql`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `teams.tournament_only boolean not null default false`.
  - Redefinir para excluir `tournament_only`: `get_team_ranking`, `search_teams`, `get_suggested_rivals`, `get_rival_posts`, `publish_rival_post` (rechaza `'TOURNAMENT_ONLY_TEAM'`), `get_player_leaderboard` (excluye jugadores cuyo único equipo es `tournament_only`), y `send_challenge` (rechaza si cualquiera de los dos equipos es `tournament_only` → `'TOURNAMENT_ONLY_TEAM'`). Cada redefinición parte del cuerpo actual de producción, exportado de local (`pg_get_functiondef`), con el filtro agregado y nada más.
  - enum `tournament_entry_status` (`SOLICITADO`,`INVITADO`,`ACEPTADO`,`RECHAZADO`,`RETIRADO`).
  - `tournament_entries(id, division_id, team_id, status, group_label text, seed int, requested_by uuid, created_at, updated_at, unique(division_id, team_id))`.
  - `tournament_players(id, entry_id, profile_id uuid null, display_name text not null, shirt_number smallint null, created_at, unique(entry_id, profile_id))`.
  - `public.create_tournament_team(p_division_id uuid, p_name text, p_shield_url text default null) returns uuid` (team_id) — crea el equipo con `tournament_only = true`, categoría y formato de la división, zona del torneo, sin integrantes; entrada `ACEPTADO`.
  - `public.add_tournament_player(p_entry_id uuid, p_display_name text, p_shirt_number smallint default null) returns uuid`; `public.update_tournament_player(p_player_id uuid, p_display_name text, p_shirt_number smallint) returns void`; `public.remove_tournament_player(p_player_id uuid) returns void` (`'PLAYER_HAS_EVENTS'` si ya tiene goles o tarjetas).
  - `public.invite_team_to_tournament(p_division_id uuid, p_team_id uuid) returns uuid` — entrada `INVITADO` + notificación `ANUNCIO` a capitán y subcapitán con `data.kind = 'tournament_invite'`, `url = 'tornear://tournament/<id>'`.
  - `public.request_tournament_entry(p_join_code text, p_division_id uuid, p_team_id uuid) returns uuid` — solo capitán/subcapitán; categoría distinta → `'CATEGORY_MISMATCH'`; entrada `SOLICITADO`.
  - `public.respond_tournament_entry(p_entry_id uuid, p_accept boolean) returns void` — staff responde `SOLICITADO`; capitán responde `INVITADO`.
  - `public.set_entry_group(p_entry_id uuid, p_group_label text) returns void`.
  - Al pasar una entrada de un equipo de la app a `ACEPTADO`: se crean `tournament_players` para cada integrante (con `profile_id` y `full_name`). Trigger en `team_members` (insert) que suma al jugador a las entradas `ACEPTADO` activas de ese equipo.

- [ ] **Step 1: Test:**
  - `create_tournament_team` → el equipo no aparece en `get_team_ranking(null,null,null)` ni en `search_teams`.
  - `send_challenge` hacia ese equipo → `'TOURNAMENT_ONLY_TEAM'`.
  - Equipo de la app con 3 integrantes aceptado → 3 `tournament_players` con `profile_id`.
  - Un integrante nuevo en ese equipo → 4.
  - `request_tournament_entry` con código equivocado → `'INVALID_CODE'`; con categoría distinta → `'CATEGORY_MISMATCH'`; un jugador (no capitán) → `'NOT_CAPTAIN'`.
  - `remove_tournament_player` de alguien con goles → `'PLAYER_HAS_EVENTS'` (se completa en la Tarea 5, que agrega los eventos: dejar el test acá con `todo` hasta entonces).
- [ ] **Step 2:** correr → falla.
- [ ] **Step 3:** migración.
- [ ] **Step 4:** reset + **suite completa** → PASS (las redefiniciones no rompen 1031 tests existentes).
- [ ] **Step 5:** Commit `feat(torneos): equipos solo torneo, inscripción y planteles`.

### Task 4: Partidos del torneo, fechas y fixture automático

**Files:**
- Create: `supabase/migrations/20261211163000_torneos_fixture.sql`
- Test: `supabase/tests/733-torneos-fixture.spec.sql`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces:
  - `matches`: `tournament_id uuid null → tournaments`, `division_id uuid null`, `round_id uuid null`; índice `(tournament_id)`.
  - `tournament_rounds(id, stage_id, number smallint, name text, group_label text null)`.
  - `public.generate_league_fixture(p_stage_id uuid, p_options jsonb) returns integer` (partidos creados). Opciones: `legs` (1|2), `start_date` (date), `weekdays` (int[], 0=domingo), `start_time` ('HH:MM'), `match_minutes` (int), `venue_ids` (uuid[]), `skip_dates` (date[]). Si la fase ya tiene un partido con resultado → `'FIXTURE_HAS_RESULTS'`; si no, borra los partidos y fechas de la fase y vuelve a generar.
    - Algoritmo: método del círculo por grupo (`group_label` de las entradas `ACEPTADO`; sin grupo = un solo grupo). Con cantidad impar se agrega un «libre». Segunda rueda = mismas fechas con local y visitante invertidos. Cada fecha cae en el siguiente día permitido que no esté en `skip_dates`; dentro del día, los partidos se reparten en turnos de `match_minutes` desde `start_time`, rotando por `venue_ids` (un turno usa todas las canchas antes de pasar al siguiente). Todos los grupos comparten la misma fecha.
  - `public.create_tournament_match(p_round_id uuid, p_team_a uuid, p_team_b uuid, p_scheduled_at timestamptz default null, p_venue_id uuid default null) returns uuid`.
  - `public.update_tournament_match(p_match_id uuid, p_scheduled_at timestamptz, p_venue_id uuid, p_match_type match_type) returns void` — si cambia `scheduled_at` de un partido futuro, notifica `PARTIDO_CONFIRMADO` con título «📅 Cambió el horario de tu partido» a los integrantes de los dos equipos.
  - `public.delete_tournament_match(p_match_id uuid) returns void` (`'MATCH_HAS_RESULT'`).
  - Partidos creados: `status = 'CONFIRMADO'` si tienen fecha y hora, `'PENDIENTE'` si no; `match_type = 'RANKING'` si `counts_for_ranking`, si no `'AMISTOSO'`; `format` = el de la división; `season_id` = temporada activa; `challenge_id` null. Un partido `RANKING` sin cancha del catálogo → `'VENUE_REQUIRED'`.
  - Excluir `tournament_id IS NOT NULL` en: todas las ramas de `sweep_stale_matches` y `sweep_disputed_matches`, `is_ranking_match_allowed` y el conteo de temporada de `send_challenge`. (Cuerpos partiendo del actual, solo con el filtro.)

- [ ] **Step 1: Test:**
  - 6 equipos, 1 rueda → 15 partidos en 5 fechas; cada equipo juega una vez por fecha. **`T5-impar`:** 5 equipos → 10 partidos en 5 fechas, cada fecha con un libre y nadie dos veces el mismo día.
  - 2 ruedas → 30 partidos y cada cruce aparece una vez de local y una de visitante.
  - Con `weekdays = '{0}'` y `skip_dates` = el segundo domingo → la fecha 2 cae el tercer domingo.
  - 2 canchas, 4 partidos por fecha, `match_minutes = 60`, `start_time = '14:00'` → dos a las 14 y dos a las 15, en canchas distintas.
  - Regenerar con un resultado cargado → `'FIXTURE_HAS_RESULTS'`.
  - `sweep_stale_matches()` con un partido de torneo CONFIRMADO de hace 3 días sin check-in → sigue CONFIRMADO.
  - `is_ranking_match_allowed` entre dos equipos con 3 partidos de torneo esta temporada → true.
- [ ] **Step 2:** correr → falla.
- [ ] **Step 3:** migración.
- [ ] **Step 4:** reset + suite completa → PASS.
- [ ] **Step 5:** Commit `feat(torneos): fechas, fixture automático y partidos fuera de los barridos`.

### Task 5: Resultados, puntaje y corrección

**Files:**
- Create: `supabase/migrations/20261211164000_torneos_resultados.sql`
- Test: `supabase/tests/734-torneos-resultados.spec.sql`

**Interfaces:**
- Consumes: Tasks 3–4; `apply_match_outcome`, `resolve_match`, triggers de `matches`.
- Produces:
  - enum `tournament_event_kind` (`JUGO`,`GOL`,`AMARILLA`,`ROJA`,`MVP`).
  - `tournament_match_events(id, match_id, player_id → tournament_players, team_id, kind, quantity smallint default 1, created_by, created_at)`.
  - `tournament_match_ledger(match_id, team_id, format team_format, global_delta int, format_delta int, played int, wins int, draws int, losses int, goals_for int, goals_against int, PK(match_id, team_id))` — lo que el partido le movió a cada equipo.
  - `tournament_result_log(id, match_id, action text check in ('CARGA','CORRECCION','ANULACION'), payload jsonb, actor uuid, created_at)`.
  - `public.submit_tournament_result(p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb default '[]', p_wo text default null) returns void`.
    - `p_events`: `[{ "player_id": uuid, "kind": "GOL"|"AMARILLA"|"ROJA"|"MVP"|"JUGO", "quantity": int }]`. La suma de `GOL` de cada equipo no puede superar sus goles (`'GOALS_MISMATCH'`); un solo `MVP` por partido.
    - `p_wo` = `'A'` o `'B'` (gana ese equipo): estado `WO_A`/`WO_B`, ignora goles.
    - Solo staff con rol; si el usuario es integrante de cualquiera de los dos equipos → `'OWN_TEAM_MATCH'`. Partido ya terminado → `'ALREADY_FINISHED'` (se usa corregir).
    - Mecánica: si estaba `PENDIENTE` pasa a `CONFIRMADO`. Fotografía de `teams` y `team_rankings` de los dos equipos; inserta `match_results` espejados para A y B (`submitted_by = auth.uid()`, `scorers` = goles de jugadores con `profile_id`, `mvp_id` = el MVP si tiene cuenta) y `match_participants` para los jugadores con cuenta que tengan evento; `resolve_match` lo pasa a `FINALIZADO` y el motor aplica el puntaje. Fotografía de nuevo y guarda la diferencia en el libro.
    - **Silencio:** si `scheduled_at < now() - interval '24 hours'`, la carga se hace con `set_config('tornear.silent_match_notifications', 'on', true)`, y `notify_match_status_change` (redefinida) no inserta nada cuando esa variable está en `'on'`.
  - `public.correct_tournament_result(p_match_id uuid, p_goals_a int, p_goals_b int, p_events jsonb default '[]', p_wo text default null) returns void` — resta lo del libro (puntaje global y del formato, partidos, victorias, empates, derrotas, goles), borra el libro, `elo_history`, `match_results`, `match_participants` y eventos de ese partido, vuelve el estado a `CONFIRMADO` y carga de nuevo, siempre en silencio. Registra `CORRECCION`.
  - `public.annul_tournament_match(p_match_id uuid, p_reason text) returns void` — resta lo del libro, borra lo mismo y deja `CANCELADO`. Staff o admin de TorneAR.

- [ ] **Step 1: Test:**
  - Carga 3–1 en un partido `RANKING` → `FINALIZADO`, el puntaje de A sube y el de B baja en `teams.elo_rating` y `team_rankings`, hay 2 filas en el libro.
  - **`T6-corregir-dos-veces`:** cargar 3–1, corregir a 0–2, corregir a 1–1 → puntaje y estadísticas idénticos a una base nueva donde se cargó 1–1 directo.
  - Anular → puntajes vuelven a los de antes de la carga y el partido queda `CANCELADO`.
  - Partido `AMISTOSO` → partidos y goles suman, puntaje no.
  - WO `'B'` → estado `WO_B`, 0–3 en estadísticas.
  - **`T6-fecha-vieja-silenciosa`:** partido de hace 10 días → suma puntaje y `notifications` no cambia; uno de hoy sí notifica `PARTIDO_FINALIZADO`.
  - **`T6-organizador-propio-equipo`:** organizador que es capitán de A → `'OWN_TEAM_MATCH'`.
  - **`T6-jugador-en-dos-equipos`:** un perfil en dos planteles; su gol cargado para A aparece en `match_goals` con `team_id` de A y no de B.
  - Goles de jugadores sin cuenta → quedan en eventos, no en `match_goals`.
  - 3 goles cargados en un 2–0 → `'GOALS_MISMATCH'`. Se completa el `todo` de la Tarea 3 (ver arriba).
- [ ] **Step 2:** correr → falla.
- [ ] **Step 3:** migración.
- [ ] **Step 4:** reset + suite completa → PASS.
- [ ] **Step 5:** Commit `feat(torneos): carga, corrección y anulación de resultados con puntaje`.

### Task 6: Lecturas (perfil, fixture, tabla, goleadores, listados)

**Files:**
- Create: `supabase/migrations/20261211165000_torneos_lecturas.sql`
- Test: `supabase/tests/735-torneos-lecturas.spec.sql`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces (todas: `can_see_tournaments()` o `'NOT_ALLOWED'`; torneos `is_demo` solo con `has_feature('torneos')`; `BORRADOR` solo para staff):
  - `get_tournament(p_tournament_id uuid) returns jsonb` — `{ tournament: {...}, divisions: [{ id, name, category, format, stages: [...] , team_count }], my_role, my_team_ids }`.
  - `get_division_fixture(p_division_id uuid) returns table(round_id, round_number, round_name, group_label, match_id, scheduled_at, venue_name, status, team_a_id, team_a_name, team_a_shield, team_b_id, team_b_name, team_b_shield, goals_a, goals_b, match_type)` ordenado por fecha y hora.
  - `get_division_standings(p_division_id uuid) returns table(group_label, position, team_id, team_name, shield_url, played, won, drawn, lost, goals_for, goals_against, goal_diff, points, fair_play)` — solo partidos de fases `LIGA` terminados. Desempates en el orden de `tiebreakers`: `DG`, `GF`, `ENTRE_ELLOS` (puntos solo entre los empatados), `FAIR_PLAY` (amarilla = 1, roja = 3; menos es mejor), `SORTEO` (`md5(team_id::text || division_id::text)`, estable). WO cuenta 3–0 (los goles del WO van a la tabla).
  - `get_division_scorers(p_division_id uuid, p_limit int default 20) returns table(position, player_id, display_name, team_id, team_name, goals, profile_id)`.
  - `get_tournament_match(p_match_id uuid) returns jsonb` — partido + planteles de los dos equipos (`player_id, display_name, shirt_number, profile_id`) + eventos actuales.
  - `list_tournaments(p_zone text default null) returns table(id, name, shield_url, zone, status, team_count, division_names text[])` — excluye `BORRADOR`; ordena por zona igual a la del usuario primero.
  - `get_my_tournaments() returns table(id, name, shield_url, status, my_role)` — los que organiza o administra.
  - `get_team_tournaments(p_team_id uuid) returns table(tournament_id, tournament_name, shield_url, division_id, division_name, position int, next_match_at timestamptz, next_rival_name text)`.
  - `get_division_entries(p_division_id uuid) returns table(entry_id, team_id, team_name, shield_url, status, group_label, player_count, players_with_account, tournament_only)` — staff ve todas; el resto solo `ACEPTADO`.

- [ ] **Step 1: Test:**
  - Tabla con 4 equipos y resultados conocidos → puntos y posiciones exactos; dos empatados en puntos con distinta DG → ordena por DG; empatados en todo menos el partido entre ellos → gana el del partido.
  - Goleadores ordenados por goles con jugadores sin cuenta incluidos.
  - Un usuario sin acceso → `'NOT_ALLOWED'`.
  - Torneo demo invisible con `tournaments_public = 1` para alguien sin `has_feature`.
  - `BORRADOR` no aparece en `list_tournaments`.
- [ ] **Step 2:** correr → falla.
- [ ] **Step 3:** migración.
- [ ] **Step 4:** reset + suite completa → PASS.
- [ ] **Step 5:** Commit `feat(torneos): lecturas de torneo, fixture, tabla y goleadores`.

### Task 7: Cuentas de prueba y «Copa del Oeste»

**Files:**
- Create: `supabase/seeds/torneos_demo.sql`; Modify: `supabase/config.toml` (`sql_paths` suma `./seeds/torneos_demo.sql` al final).
- Create: `knowledge/borradores/torneos-demo-prender.sql` (fuera de `tornear/`).

**Interfaces:**
- Consumes: Tasks 1–6 (usa las RPCs, no inserts directos, salvo `auth.users`).
- Produces: 4 cuentas `org.demo@tornear.com`, `capitan.demo@tornear.com`, `jugador.demo@tornear.com`, `usuario.demo@tornear.com` (contraseña local `Demo2026!`), todas con `feature_access('torneos')`; la de organizador habilitada. «Copa del Oeste» (`is_demo = true`, zona de La Matanza o la que use el seed), división «Masculino» F7, plantilla `ZONAS_LLAVE`, 2 zonas de 4 equipos (nombres de las láminas: Galácticos FC, Tercer Tiempo, La Banda FC, Los Pibes FC, Real Asado, Dep. Potrero, Sporting Esquina, Atl. Tablón), 7 «solo torneo» + el equipo del capitán demo (equipo de la app, también `tournament_only`), planteles de 7, 3 fechas jugadas con goles y tarjetas, el resto programado.

- [ ] **Step 1:** Escribir el seed y `npx supabase db reset` → sin errores; `select count(*) from matches where tournament_id is not null` = 24.
- [ ] **Step 2:** Escribir el script de producción con el mismo contenido en una transacción, con `\set dry_run` al principio (`ROLLBACK` al final si es corrida en seco), creando los usuarios de `auth` como indica `knowledge/borradores/demo-apple-prender-apagar.sql` (o, si ese script no los crea, con una nota para crearlos desde el panel de Supabase con «Auto confirm» antes de correrlo).
- [ ] **Step 3:** Commit `chore(torneos): cuentas de prueba y Copa del Oeste`.

### Task 8: Capa de datos de la app

**Files:**
- Create: `lib/tournaments-api.ts`, `lib/schemas/tournament.ts`, `lib/tournament-helpers.ts`, `lib/tournament-helpers.test.ts`, `hooks/useTournamentsAccess.ts`.
- Modify: `types/supabase.ts` (regenerar con `npx supabase gen types typescript --local > types/supabase.ts`), `lib/deep-linking.ts` (`tournament` y `tournament-join` como rutas protegidas).

**Interfaces:**
- Produces:
  - En `tournaments-api.ts` una función por RPC de las Tareas 1–6, con nombre en camelCase (`createTournament`, `submitTournamentResult`, `getDivisionStandings`, …), que devuelve `{ data, error }` con `error` formateado por `getGenericSupabaseErrorMessage`, y un mapa `TOURNAMENT_ERROR_MESSAGES` de los códigos (`'OWN_TEAM_MATCH'` → «No podés cargar resultados de un partido de tu propio equipo», etc.).
  - En `tournament-helpers.ts`: `leagueRoundCount(teamCount: number, legs: 1 | 2): number`, `leagueMatchCount(teamCount: number, legs: 1 | 2): number`, `groupFixtureByRound(rows: DivisionFixtureRow[]): FixtureRound[]`, `currentRoundIndex(rounds: FixtureRound[], now: Date): number`, `formatScore(row): string` («2 – 1», «WO» o «–»), `eventsPayload(form: ResultForm): TournamentEventInput[]`.
  - `useTournamentsAccess(): { canSee: boolean; isOrganizer: boolean; loading: boolean }` — llama `has_feature`, `can_see_tournaments` e `is_tournament_organizer` una vez por sesión.
- [ ] **Step 1:** Tests de Vitest: `leagueRoundCount(6,1) = 5`, `(5,1) = 5`, `(6,2) = 10`; `leagueMatchCount(5,1) = 10`; `groupFixtureByRound` agrupa y ordena; `currentRoundIndex` devuelve la primera fecha con partidos sin terminar; `eventsPayload` arma los eventos y omite cantidades en 0.
- [ ] **Step 2:** `npm test` → falla. **Step 3:** implementar. **Step 4:** `npx tsc --noEmit && npm run lint && npm test` → verde.
- [ ] **Step 5:** Commit `feat(torneos): capa de datos de la app`.

### Task 9: Componentes que se adaptan al celular

**Files:**
- Create: `components/tournaments/ScrollTabs.tsx`, `StandingsTable.tsx`, `ScoreStepper.tsx`, `TournamentHeader.tsx`, `DivisionSelector.tsx`, `TournamentCard.tsx`, `FixtureList.tsx`, `ScorersList.tsx`, `TournamentInfo.tsx`, `types.ts`.

**Interfaces:**
- `ScrollTabs({ tabs: { key: string; label: string; badge?: number }[]; active: string; onChange(key: string): void })` — `ScrollView` horizontal; el activo siempre se lleva a la vista.
- `StandingsTable({ rows: StandingRow[]; highlightTeamIds?: string[]; qualifyCount?: number })` — columna fija (posición, escudo, nombre con `numberOfLines={1}`) y columnas PJ G E P GF GC DG Pts deslizables; ancho de columna 36 dp.
- `ScoreStepper({ value: number; onChange(v: number): void; label: string })` — botones de 48 dp con `accessibilityLabel`.
- `FixtureList({ rounds: FixtureRound[]; initialRoundIndex: number; onPressMatch(matchId: string): void })` — selector de fechas con `ScrollTabs`.
- El resto, según las láminas 1 y 2 (`mvps/2-en-trabajo/01-torneos/diseno-pantallas/`).
- [ ] **Step 1:** Implementar siguiendo las láminas y el patrón de `components/team-stats/`.
- [ ] **Step 2:** `npx tsc --noEmit && npm run lint` → verde.
- [ ] **Step 3:** Commit `feat(torneos): componentes de torneo`.

### Task 10: Pantalla del torneo y cómo se llega

**Files:**
- Create: `app/tournament/[id].tsx`.
- Modify: `app/(tabs)/market.tsx` (cuarta pestaña «Torneos» solo si `canSee`, lista de `list_tournaments` con `TournamentCard`), `app/team-stats.tsx` (sección «Torneos» con `get_team_tournaments`, solo si `canSee` y hay filas), `components/matches/MatchCard.tsx` (etiqueta con el nombre del torneo cuando el partido tiene `tournament_id`; agregar `tournament_name` a la consulta de Partidos en su `lib/`), `app/notifications.tsx` (`kind: 'tournament_invite'` abre `url`).

- [ ] **Step 1:** Pantalla del torneo: encabezado, `DivisionSelector`, pestañas Fixture · Tabla · Goleadores · Equipos · Info (la Llave llega en la etapa 2). Carga con `useFocusEffect`; estados de carga, vacío y error como `profile.tsx`.
- [ ] **Step 2:** Entradas desde Mercado, ficha del equipo y Partidos.
- [ ] **Step 3:** `npx tsc --noEmit && npm run lint && npm test` → verde.
- [ ] **Step 4:** Commit `feat(torneos): pantalla del torneo y accesos`.

### Task 11: Organizador · Mis torneos, crear y equipos

**Files:**
- Create: `app/organizer/index.tsx`, `app/organizer/create.tsx`, `app/organizer/[id]/index.tsx` (panel con pestañas Resumen · Fixture · Resultados · Equipos · Torneo), `app/organizer/[id]/entry/[entryId].tsx`, `components/tournaments/RosterEditor.tsx`.
- Modify: `app/(tabs)/profile.tsx` (fila «Mis torneos» solo si `isOrganizer`).

- [ ] **Step 1:** Crear en pasos (láminas 4 y 5): datos y escudo (reutilizar la subida de escudos de `team-create`), zona y canchas (selector del catálogo), división con plantilla, puntos, desempates y si suma al puntaje.
- [ ] **Step 2:** Equipos: crear sin cuenta, invitar a uno de la app (buscador), compartir código (`Share` con `tornear://tournament-join?code=XXXXXX`), pedidos para aceptar o rechazar, zona de cada uno.
- [ ] **Step 3:** Plantel: `RosterEditor` con alta rápida (nombre + número, el teclado pasa al siguiente) y marca de quién tiene cuenta.
- [ ] **Step 4:** Resumen: resultados para cargar, pedidos, equipos con plantel corto, próximos partidos (lámina 6, primera pantalla).
- [ ] **Step 5:** `npx tsc --noEmit && npm run lint && npm test` → verde. Commit `feat(torneos): organizador, crear torneo y equipos`.

### Task 12: Organizador · Fixture y resultados

**Files:**
- Create: `app/organizer/[id]/fixture.tsx`, `app/organizer/[id]/result/[matchId].tsx`, `components/tournaments/ResultEventsEditor.tsx`.

- [ ] **Step 1:** Fixture: formulario del automático (ruedas, primer día, días, hora, duración, canchas, fechas sin partido) con vista previa de cuántas fechas y partidos salen (`leagueRoundCount`/`leagueMatchCount`) antes de confirmar; lista por fecha para mover día, hora y cancha, sumar o borrar un partido.
- [ ] **Step 2:** Cargar resultado (lámina 6): `ScoreStepper` por equipo, goles por jugador (elegir del plantel, + y −), tarjetas, MVP, «Marcar WO», «Guardar oficial» abajo y fijo. Si el partido ya terminó, el mismo formulario corrige (`correct_tournament_result`) con confirmación «Se recalcula el puntaje de los dos equipos». Si falla la red, el formulario queda armado y aparece «Reintentar». Anular desde el menú del partido.
- [ ] **Step 3:** `npx tsc --noEmit && npm run lint && npm test` → verde. Commit `feat(torneos): fixture y carga de resultados del organizador`.

### Task 13: Anotarse con código

**Files:**
- Create: `app/tournament-join.tsx`.

- [ ] **Step 1:** Abre con `?code=`; muestra el torneo y sus divisiones; el capitán elige su equipo (solo los que gestiona y de la misma categoría) y manda el pedido; mensajes para cada error de `request_tournament_entry`.
- [ ] **Step 2:** `npx tsc --noEmit && npm run lint` → verde. Commit `feat(torneos): anotarse con código`.

### Task 14: Revisión en celulares y documentación

**Files:**
- Create: `knowledge/` decisión D-85 (en `04-decisiones.md`), `mvps/2-en-trabajo/01-torneos/organizadores/la-mano-de-d10s.md` (ficha con su formato y pedidos) y `mvps/2-en-trabajo/01-torneos/organizadores/00-como-sumar-un-pedido.md`.
- Modify: `mvps/2-en-trabajo/01-torneos/estado.md`, `knowledge/planes/00-ESTADO-ACTUAL.md`.

- [ ] **Step 1:** Con `npm run web` y el skill `playwright-cli`, entrar con cada cuenta de prueba local y sacar captura de cada pantalla nueva a 360×780 y 390×844; guardarlas en `mvps/2-en-trabajo/01-torneos/capturas-etapa-1/`. Corregir lo que se corte o se superponga.
- [ ] **Step 2:** `npx supabase test db` + `npx tsc --noEmit && npm run lint && npm test` → todo verde.
- [ ] **Step 3:** Documentos y commit. Push y PR a `develop` con «Pendientes fuera de este PR» (db push, script de cuentas en prod, OTA): **no mergear sin Agustín**.
