# Torneos · Etapa 3 (Control) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el organizador pueda delegar y controlar su torneo: capitanes que cargan el resultado y staff que lo valida, administradores y árbitros, sanciones automáticas y manuales, check-in y bajas con reemplazo.

**Architecture:** Todo vive en la base (RPCs `security definer` con `assert_tournament_staff`), igual que las etapas 1 y 2. Las propuestas de los capitanes quedan en una tabla aparte y recién al validarse pasan por el mismo camino de carga que usa el staff (`apply_tournament_result` + llave + log), así lo pendiente no mueve tablas ni ranking. Las sanciones automáticas se regeneran por partido al cargar, corregir o anular. La app suma pantallas al panel del organizador y botones en la ficha del partido.

**Tech Stack:** Supabase Postgres + pgTAP, Expo Router, NativeWind, Zod 4, Vitest.

**Spec:** `../mvps/2-en-trabajo/01-torneos/diseno.md` (§1.2, §1.4, §1.5, §2.3) y los criterios que se le propusieron a Agustín el 11/12 (sin objeciones).

## Global Constraints

- Nada a producción: rama `feat/torneos-completo`, sin `db push`, sin OTA, sin PR a `develop` hasta terminar la etapa 4.
- Errores con códigos en mayúsculas (`NOT_STAFF`, `NOT_ALLOWED`, …) y mensaje en castellano en `lib/tournament-helpers.ts`.
- Modo de carga por división: `STAFF` (cargo yo, el de hoy) o `CAPITANES` (cargan los capitanes y valida el staff).
- En modo `CAPITANES`, si las dos cargas coinciden en marcador, WO y penales, el resultado queda oficial solo; si no, lo resuelve el staff.
- Sanciones por defecto: 5 amarillas = 1 fecha; roja = 1 fecha; ajustables por división (amarillas 2–20 o apagado; roja 0–10).
- Sanciones manuales: fechas de suspensión, quita de puntos, expulsión del equipo.
- Bajas: los partidos pendientes se anulan, se pierden (WO del rival) o los hereda un equipo de reemplazo.
- Queda registrado quién cargó y quién validó cada resultado.
- Pantallas en 360 y 390 dp sin cortes; sólo NativeWind; nada de `any`.

## Review Focus

- Un capitán que es capitán de los dos equipos del partido: no puede validar solo (se rechaza `BOTH_TEAMS`).
- Una propuesta que trae eventos de jugadores del rival: se rechaza (`PLAYER_NOT_IN_TEAM`).
- Corregir un partido que generó una suspensión: la sanción automática se regenera, no se duplica.
- Reemplazar un equipo en una llave: los cruces no jugados pasan al reemplazo.
- Un integrante del staff (no organizador) entra al panel desde el perfil.

---

### Task 1: Reglas de control y equipo de trabajo (DB)

**Files:** Create `supabase/migrations/20261212110000_torneos_control_reglas_staff.sql`, `supabase/tests/744-torneos-control-staff.spec.sql`.

**Interfaces — Produces:**
- `tournament_divisions.result_mode text 'STAFF'|'CAPITANES'`, `checkin_required boolean`, `yellow_limit smallint null` (null = apagado), `red_suspension smallint`.
- `upsert_tournament_division` acepta esas claves; `get_tournament` las devuelve en cada división.
- `add_tournament_staff(p_tournament_id uuid, p_username text, p_role tournament_staff_role) returns uuid` (ORGANIZADOR; `USER_NOT_FOUND`, `ALREADY_STAFF`, `INVALID_ROLE` si piden ORGANIZADOR).
- `remove_tournament_staff(p_tournament_id uuid, p_profile_id uuid)` (ORGANIZADOR; `CANNOT_REMOVE_OWNER`).
- `get_tournament_staff(p_tournament_id uuid) returns table(profile_id, username, full_name, avatar_url, role)` (staff).
- `is_tournament_staff_anywhere() returns boolean`.

Tests: defaults 'STAFF'/false/5/1; upsert cambia las cuatro; admin agregado por username ve el panel (`tournament_role` = ADMINISTRADOR) y no puede agregar a otro (`NOT_STAFF`); no se puede sacar al dueño; árbitro puede cargar resultados; `is_tournament_staff_anywhere` true para el árbitro.

### Task 2: Carga de los capitanes y validación (DB)

**Files:** Create `supabase/migrations/20261212111000_torneos_control_validacion.sql`, `supabase/tests/745-torneos-control-validacion.spec.sql`.

**Interfaces — Produces:**
- Tabla `tournament_result_proposals(match_id, team_id, submitted_by, goals_a, goals_b, wo, penalties_a, penalties_b, events jsonb, created_at, pk(match_id, team_id))`, RLS sin políticas.
- `load_tournament_result(p_match_id, p_goals_a, p_goals_b, p_events, p_wo, p_pen_a, p_pen_b, p_payload jsonb)` interna (sin permisos): lo que hacía `submit_tournament_result` después del permiso. `submit_tournament_result` = permiso + esta, y borra propuestas.
- `propose_tournament_result(p_match_id, p_goals_a, p_goals_b, p_events, p_wo, p_penalties_a, p_penalties_b) returns text` → `'PENDIENTE'` | `'OFICIAL'` | `'DIFERENTE'`. Capitán o subcapitán de uno de los equipos; división en modo `CAPITANES` (`CAPTAINS_DISABLED`); eventos sólo de su equipo (`PLAYER_NOT_IN_TEAM`); `BOTH_TEAMS` si es capitán de los dos.
- `accept_tournament_proposal(p_match_id, p_team_id)` (ARBITRO, no su equipo): oficializa el marcador de esa propuesta con los eventos de cada equipo tomados de su propia propuesta.
- `reject_tournament_proposals(p_match_id)` (ARBITRO): borra las propuestas.
- `get_match_proposals(p_match_id)` → filas con team_id, team_name, submitted_by_name, marcador, wo, penales, events (staff o capitanes del partido).
- `get_division_pending_validations(p_division_id)` → match_id, propuestas (cantidad), `differs boolean` (staff).
- Log: `tournament_result_log.action` suma `'VALIDACION'`; el payload guarda `proposals` (quién cargó) y el actor es quien validó (null si se validó solo).

Tests: una sola propuesta no cambia el estado del partido ni la tabla; dos iguales → FINALIZADO con los goles de ambos equipos; distintas → `DIFERENTE` y sigue pendiente; aceptar la de A; rechazar; staff que carga directo borra propuestas; capitán con jugador rival → error; modo STAFF → `CAPTAINS_DISABLED`; en llave, empate sin penales → `PENALTIES_REQUIRED`.

### Task 3: Sanciones (DB)

**Files:** Create `supabase/migrations/20261212112000_torneos_control_sanciones.sql`, `supabase/tests/746-torneos-control-sanciones.spec.sql`.

**Interfaces — Produces:**
- Tabla `tournament_sanctions(id, division_id, kind 'SUSPENSION'|'PUNTOS'|'EXPULSION', source 'AUTO'|'MANUAL', team_id, player_id null, matches smallint, points smallint, reason text, source_match_id null, starts_at timestamptz, created_by, created_at)`.
- `sync_auto_sanctions(p_match_id)` interna, llamada al final de `load_tournament_result`, de `correct_tournament_result` y de `annul_tournament_match` (borra las AUTO de ese partido y las vuelve a crear si el partido tiene resultado). Amarillas: `floor(total_div/limit) - floor(total_sin_este/limit)` fechas; roja: `red_suspension` por cada roja.
- Una suspensión se cumple con los partidos del equipo en la división que tienen resultado y cuya fecha (`coalesce(scheduled_at, finished_at)`) es posterior a `starts_at`.
- `add_tournament_sanction(p_division_id, p_kind, p_team_id, p_player_id, p_matches, p_points, p_reason) returns uuid` (ADMINISTRADOR). EXPULSION llama a `withdraw_tournament_entry(..., 'PERDER')` (Task 5) y queda registrada.
- `delete_tournament_sanction(p_sanction_id)` (ADMINISTRADOR; `AUTO_SANCTION` si es automática).
- `get_division_sanctions(p_division_id)` → id, kind, source, team, player, matches, served, remaining, points, reason, created_at (cualquiera que vea el torneo).
- `get_match_suspended_players(p_match_id)` → player_id, team_id, remaining (suspendidos para ese partido).
- `get_division_standings` resta los PUNTOS de cada equipo.

Tests: 5 amarillas en dos partidos → 1 suspensión; corregir el partido → no se duplica; anular → desaparece; roja → suspendido en el partido siguiente y no en el posterior; quita de 3 puntos baja la tabla; borrar manual; borrar automática → error.

### Task 4: Check-in (DB)

**Files:** Create `supabase/migrations/20261212113000_torneos_control_checkin.sql`, `supabase/tests/747-torneos-control-checkin.spec.sql`.

**Interfaces — Produces:**
- Tabla `tournament_checkins(match_id, team_id, profile_id, lat, lng, distance_m, created_at, pk(match_id, team_id))`.
- `tournament_checkin(p_match_id, p_team_id, p_lat numeric, p_lng numeric)`: capitán, subcapitán o DT; división con `checkin_required` (`CHECKIN_DISABLED`); ventana de 60 min antes a 30 min después de `scheduled_at` (`CHECKIN_WINDOW`); si la cancha tiene coordenadas, dentro de `app_settings.checkin_geofence_radius_m` (500 m, el de siempre; `TOO_FAR`). Idempotente.
- `get_match_checkins(p_match_id)` → team_id, created_at, distance_m.

Tests: fuera de ventana; lejos; ok; deshabilitado; jugador común → `NOT_TEAM_ADMIN`.

### Task 5: Bajas y reemplazos (DB)

**Files:** Create `supabase/migrations/20261212114000_torneos_control_bajas.sql`, `supabase/tests/748-torneos-control-bajas.spec.sql`.

**Interfaces — Produces:**
- Enum `tournament_entry_status` + `'REEMPLAZADO'`; `tournament_entries.replaced_by uuid`.
- `withdraw_tournament_entry(p_entry_id uuid, p_mode text default 'ANULAR', p_replacement_entry_id uuid default null, p_reason text default null)` (ADMINISTRADOR) reemplaza a la de 1 parámetro. ANULAR → pendientes a CANCELADO; PERDER → WO del rival en cada pendiente (silencioso, sin llave si el rival es «por definir»); REEMPLAZAR → la entrada de reemplazo (ACEPTADA, misma división, sin partidos) toma la zona y los partidos pendientes y los cupos de la llave; la vieja queda REEMPLAZADO con `replaced_by`.

Tests: los tres modos; reemplazo con partidos → `REPLACEMENT_HAS_MATCHES`; reemplazo en la llave mueve el cupo.

### Task 6: Capa de datos de la app

**Files:** Modify `lib/schemas/tournament.ts`, `lib/tournaments-api.ts`, `lib/tournament-helpers.ts` (+ tests), `hooks/useTournamentsAccess.ts`.

Schemas y funciones para todo lo de arriba; helpers `proposalsDiffer`, `suspendedIds`, `checkinWindow(scheduledAt, now)`; mensajes de error nuevos; `isStaff` en el hook de acceso.

### Task 7: Pantallas

- Perfil → «Mis torneos» también para el staff.
- Pestaña Torneo: «Reglas de control» (modo de carga, check-in, amarillas, roja) y botones «Equipo de trabajo» y «Sanciones».
- `app/organizer/[id]/staff.tsx`, `app/organizer/[id]/sanctions.tsx`, `app/organizer/[id]/validate/[matchId].tsx`.
- Resumen y Resultados: «Para validar».
- Carga del resultado: jugadores suspendidos marcados.
- Ficha del partido: «Cargar resultado» para el capitán (modo CAPITANES) y check-in.
- Equipos: «Dar de baja» con las tres opciones.

### Task 8: Semilla, capturas y documentación

Copa del Oeste en modo CAPITANES con una propuesta pendiente y una sanción; capturas en `mvps/2-en-trabajo/01-torneos/capturas-etapa-3/`; `estado.md` y `00-ESTADO-ACTUAL.md`; suites completas.
