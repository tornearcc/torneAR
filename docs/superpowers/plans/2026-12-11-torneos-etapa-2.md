# Torneos · Etapa 2 (llaves) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Llaves de eliminación para todas las plantillas (Liga con playoffs, Zonas con llave, Eliminación directa, Copa de Oro y Plata), con penales, tercer puesto, bracket deslizable y una placa para compartir en Instagram.

**Architecture:** La llave guarda sus casilleros en `tournament_bracket_slots` (fase, llave PRINCIPAL/ORO/PLATA, ronda, casillero, equipos A y B, partido). Un partido de llave se crea recién cuando sus dos equipos se conocen (`matches.team_a_id/team_b_id` son NOT NULL). Al cargar, corregir o anular un resultado de llave, `advance_bracket` mueve al ganador (y al perdedor, si va al tercer puesto o a la Plata) al casillero siguiente. La app propone los cruces (`propose_bracket`), el organizador los ajusta intercambiando equipos y confirma (`create_bracket`).

**Tech Stack:** Supabase (PL/pgSQL, pgTAP), Expo 57 / RN 0.86, NativeWind, Zod 4, Vitest, `react-native-view-shot` + `expo-sharing` (ya instalados: sale por OTA).

**Spec:** `mvps/2-en-trabajo/01-torneos/diseno.md` (partes 1.2, 1.4 punto 7, 1.6 y parte 3); láminas `diseno-pantallas/pantallas/b3.png` (llave pública) y `g2.png` (armar llave).

## Global Constraints

- Todo detrás de `feature_access` 'torneos' (D-85). Nada va a producción hasta el lanzamiento: rama `feat/torneos-completo`, sin `db push` ni OTA (pedido de Agustín, 11/12).
- En la app se dice «puntaje», nunca «ELO».
- Pantallas probadas a 360×780 y 390×844 dp; botones de 44 dp o más.
- Nombres de ronda: 1 partido «Final», 2 «Semifinal», 4 «Cuartos», 8 «Octavos», 16 «16avos»; tercer puesto «3.er puesto».
- Errores de RPC como texto en mayúsculas (código) y traducidos en `TOURNAMENT_ERROR_MESSAGES`.
- Migraciones nuevas desde `20261212100000`; tests pgTAP desde `740`.

## Review Focus

- Cantidad de clasificados que no es potencia de 2 (6, 12, 18): los mejores sembrados pasan directo (bye) y la llave no se traba.
- Corregir el resultado de un partido de llave cuyo ganador ya jugó el siguiente: tiene que avisar (BRACKET_LOCKED), no romper la llave.
- Empate en llave sin penales: no se puede guardar (PENALTIES_REQUIRED); penales iguales tampoco.
- Volver a armar la llave cuando ya hay un resultado cargado en ella: no se puede (BRACKET_HAS_RESULTS).
- Cruces de equipos de la misma zona en la primera ronda con 2 zonas: la propuesta los evita (1.º A vs último clasificado de B).

---

### Task 1: Armar la llave (base de datos)

**Files:**
- Create: `supabase/migrations/20261212100000_torneos_llaves.sql`
- Test: `supabase/tests/740-torneos-llaves-armar.spec.sql`

**Interfaces:**
- Produces:
  - Tabla `tournament_bracket_slots (id, stage_id, bracket text check in ('PRINCIPAL','ORO','PLATA'), round_number smallint, slot smallint, is_third_place boolean default false, team_a_id uuid null, team_b_id uuid null, label_a text, label_b text, match_id uuid null references matches on delete set null)`, único por `(stage_id, bracket, round_number, slot, is_third_place)`. Sin acceso directo (RLS sin políticas).
  - `matches.penalties_a smallint`, `matches.penalties_b smallint`.
  - Config de la fase LLAVE en `tournament_stages.config`: `third_place boolean` (default false), `split` ('ORO_PLATA' o ausente), `split_after_round smallint` (default 1 si hay split).
  - `bracket_round_name(p_matches int) returns text`.
  - `bracket_seed_positions(p_size int) returns int[]`: orden estándar de cabezas de serie para un cuadro de `p_size` (potencia de 2), p. ej. 8 → `{1,8,4,5,2,7,3,6}`.
  - `propose_bracket(p_stage_id uuid) returns jsonb`: `{"size": n, "slots": [{"team_id","team_name","label"} | null, ...]}` en orden de cuadro (casillero 1 A, casillero 1 B, casillero 2 A…), con `null` = pasa directo. Fuente: fase LIGA anterior (`qualify_per_group` por zona; orden de siembra 1.º A, 1.º B, …, 2.º A, 2.º B…; etiquetas «1.º A»), o, si no hay fase anterior, los equipos ACEPTADOS ordenados por puntaje del formato (etiqueta «Cabeza de serie N»). Con `split_after_round = 0` (Oro/Plata directo desde las zonas) devuelve además `"plata": [...]` con los siguientes `plata_per_group` de cada zona.
  - `create_bracket(p_stage_id uuid, p_slots uuid[], p_plata uuid[] default null) returns int` (cantidad de partidos creados): valida ADMINISTRADOR, largo potencia de 2 y ≥ 2, equipos ACEPTADOS de la división y sin repetir; borra la llave anterior (si ningún partido tiene resultado: si no, BRACKET_HAS_RESULTS); crea casilleros de todas las rondas, las rondas (`tournament_rounds`, `group_label` = llave) y los partidos de la primera ronda; resuelve los byes avanzando al equipo solo.
  - `update_bracket_options(p_stage_id uuid, p_third_place boolean, p_split_after_round smallint)`.

- [ ] **Step 1: Write the failing test** (`740`, como organizador free_agent …10, división HOMBRES F5 con plantilla ZONAS_LLAVE, 2 zonas, `qualify_per_group` 2, 8 equipos sin cuenta, todos los partidos de zona cargados):
  - `bracket_round_name(1)='Final'`, `(2)='Semifinal'`, `(4)='Cuartos'`, `(8)='Octavos'`.
  - `bracket_seed_positions(8) = '{1,8,4,5,2,7,3,6}'`.
  - `propose_bracket`: size 4; casillero 1 = 1.º A vs 2.º B; casillero 2 = 1.º B vs 2.º A (etiquetas «1.º A», «2.º B»).
  - `create_bracket` con esa propuesta devuelve 2 y crea 2 partidos en la ronda «Semifinal» y un casillero de ronda 2 vacío.
  - Con `third_place` true se crea además el casillero `is_third_place`.
  - 6 equipos en ELIMINACION (sin fase anterior): size 8, los sembrados 1 y 2 pasan directo (2 partidos creados) y quedan ya ubicados en la ronda 2.
  - `create_bracket` con un equipo repetido → `DUPLICATE_TEAM`; con largo 6 → `INVALID_BRACKET_SIZE`; como capitán → `NOT_ALLOWED`.
  - `propose_bracket` con la fase de zonas sin terminar devuelve igual (provisorio) pero `create_bracket` → `STAGE_NOT_FINISHED`.
- [ ] **Step 2:** `bash …/pgt.sh supabase/tests/740-torneos-llaves-armar.spec.sql` → falla (funciones inexistentes).
- [ ] **Step 3:** Escribir la migración.
- [ ] **Step 4:** Aplicar en local y correr el test → sin salida (pasa). `npx supabase test db` → PASS.
- [ ] **Step 5:** Commit `feat(torneos): armar la llave (base de datos)`.

### Task 2: Resultados en la llave: penales y avance

**Files:**
- Create: `supabase/migrations/20261212101000_torneos_llaves_resultados.sql`
- Test: `supabase/tests/741-torneos-llaves-resultados.spec.sql`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `submit_tournament_result` y `correct_tournament_result` con dos parámetros más al final: `p_penalties_a int default null, p_penalties_b int default null` (se reemplazan las versiones de 5 parámetros).
  - `advance_bracket(p_match_id uuid)` (interna) y `revert_bracket_advance(p_match_id uuid)` (interna).
  - Reglas: en un partido de LLAVE empatado sin WO hacen falta penales distintos (`PENALTIES_REQUIRED`); en LIGA los penales se ignoran (se guardan null). Ganador: más goles, si no más penales; WO_A gana A. Al cerrar: ganador al casillero `ceil(slot/2)` de la ronda siguiente (lado A si `slot` impar). Si la ronda es la de `split_after_round` en PRINCIPAL: ganador a ORO y perdedor a PLATA en la ronda siguiente, mismo casillero. Si es semifinal y hay tercer puesto: perdedor al casillero de 3.er puesto. Cuando un casillero tiene los dos equipos se crea su partido (`match_type` según `counts_for_ranking`, sin horario). Corregir o anular: si el partido siguiente ya tiene resultado → `BRACKET_LOCKED`; si no, se saca al equipo del casillero siguiente (y se borra ese partido si existía) antes de volver a avanzar.
- [ ] **Step 1: Write the failing test** (`741`, llave de 4 armada como en 740 con tercer puesto):
  - Semifinal 1 2–2 sin penales → `PENALTIES_REQUIRED`; 2–2 con penales 4–4 → `PENALTIES_REQUIRED`.
  - Semifinal 1 2–2 (4–3): el local queda en la final (lado A); `matches.penalties_a = 4`.
  - Semifinal 2 1–0: la final tiene partido con los dos equipos; el 3.er puesto también.
  - Corregir la semifinal 1 a 0–1: el visitante pasa a la final en lugar del local y el 3.er puesto se actualiza.
  - Cargar la final y después corregir la semifinal 1 → `BRACKET_LOCKED`.
  - Oro y Plata: llave de 8 con `split_after_round` 1; al cerrar los 4 cuartos, ORO ronda 2 tiene 2 partidos con los ganadores y PLATA ronda 2 con los perdedores.
  - WO en llave: el que gana por WO avanza.
- [ ] **Step 2:** Correr 741 → falla.
- [ ] **Step 3:** Escribir la migración (reemplaza `submit/correct/annul_tournament_result` llamando a `advance_bracket` / `revert_bracket_advance`).
- [ ] **Step 4:** 741 y `npx supabase test db` → PASS (los tests 734 de resultados siguen verdes).
- [ ] **Step 5:** Commit `feat(torneos): penales y avance en la llave`.

### Task 3: Lecturas de la llave

**Files:**
- Create: `supabase/migrations/20261212102000_torneos_llaves_lecturas.sql`
- Test: `supabase/tests/742-torneos-llaves-lecturas.spec.sql`

**Interfaces:**
- Produces:
  - `get_division_bracket(p_division_id uuid) returns jsonb`: `{"stage_id", "third_place", "split_after_round", "brackets": [{"bracket": "PRINCIPAL"|"ORO"|"PLATA", "champion": {"team_id","name"}|null, "rounds": [{"number","name","is_third_place","slots": [{"slot","match_id","status","scheduled_at","team_a": {"id","name","shield_url","label"}|null,"team_b": …,"goals_a","goals_b","penalties_a","penalties_b","winner": "A"|"B"|null}]}]}]}`, o `null` si la división no tiene fase LLAVE o no está armada. Mismo permiso de vista que `get_division_fixture`.
  - `get_division_fixture`: suma columnas `penalties_a int, penalties_b int, stage_kind text` (drop y recreate).
  - `get_tournament_match`: suma `stage_kind`, `penalties_a`, `penalties_b` dentro de `match`.
- [ ] **Step 1:** Test 742: después de armar y jugar una semifinal, `get_division_bracket` trae 1 llave PRINCIPAL con rondas «Semifinal», «Final» y «3.er puesto»; el casillero jugado tiene `winner` y penales; un usuario sin acceso → `NOT_ALLOWED`; `get_division_fixture` devuelve `stage_kind = 'LLAVE'` en esos partidos; al jugar la final, `champion` es el ganador.
- [ ] **Step 2–4:** rojo → migración → verde + suite.
- [ ] **Step 5:** Regenerar `types/supabase.ts` (conservar `__InternalSupabase`). Commit `feat(torneos): lecturas de la llave`.

### Task 4: Capa de datos de la app

**Files:**
- Modify: `lib/tournaments-api.ts`, `lib/schemas/tournament.ts`, `lib/tournament-helpers.ts`, `lib/tournament-helpers.test.ts`

**Interfaces:**
- Produces:
  - Zod `divisionBracketSchema` / tipo `DivisionBracket`; `bracketProposalSchema` / `BracketProposal`.
  - API: `getDivisionBracket(divisionId)`, `proposeBracket(stageId)`, `createBracket(stageId, slots: (string | null)[], plata?: (string | null)[])`, `updateBracketOptions(stageId, thirdPlace, splitAfterRound)`; `ResultInput` suma `penaltiesA?: number | null; penaltiesB?: number | null`.
  - Helpers: `formatScore` muestra penales «2 (4) – 2 (3)» cuando hay; `needsPenalties(stageKind, goalsA, goalsB, wo)`; `swapBracketSlots(slots, i, j)`; `bracketLabel(bracket)` → «Copa de Oro» / «Copa de Plata» / «Llave».
  - Mensajes nuevos: `PENALTIES_REQUIRED`, `BRACKET_LOCKED`, `BRACKET_HAS_RESULTS`, `STAGE_NOT_FINISHED`, `DUPLICATE_TEAM`, `INVALID_BRACKET_SIZE`, `QUALIFY_NOT_SET`.
- [ ] **Step 1:** Tests Vitest: `needsPenalties('LLAVE',2,2,null)` true, `('LIGA',2,2,null)` false, `('LLAVE',2,2,'A')` false; `formatScore` con penales; `swapBracketSlots` intercambia y no muta.
- [ ] **Step 2–4:** rojo → código → verde.
- [ ] **Step 5:** Commit `feat(torneos): capa de datos de la llave`.

### Task 5: La llave en la app (pública y organizador)

**Files:**
- Create: `components/tournaments/BracketView.tsx`, `app/organizer/[id]/bracket.tsx`
- Modify: `app/tournament/[id].tsx` (pestaña «Llave»), `app/organizer/[id]/index.tsx` (botón «Armar llave» en Fixture/Resumen), `app/organizer/[id]/result/[matchId].tsx` (penales), `app/organizer/create.tsx` y `components/tournaments/organizer/SettingsTab.tsx` (plantillas ELIMINACION y ORO_PLATA habilitadas; opciones tercer puesto y «partir después de la ronda»), `components/tournaments/FixtureList.tsx` (marcador con penales, etiqueta Oro/Plata).

- **BracketView:** columnas por ronda en un `ScrollView` horizontal (ancho de tarjeta 164 dp, se ve una columna y media en 360 dp), selector Oro/Plata cuando hay split, tarjeta de campeón cuando hay; tocar un partido abre `/tournament/match/[id]`.
- **Armar llave (`bracket.tsx`, param `divisionId`):** `proposeBracket`; tarjeta verde «Armamos la llave: 1.º A vs 2.º B…»; lista de cruces de la primera ronda; «Ajustar cruces» = tocar un equipo y después otro para intercambiarlos; opciones tercer puesto y Oro/Plata; «Confirmar llave» → `createBracket`. Si ya está armada, muestra la llave y «Volver a armar» (solo sin resultados).
- **Resultado:** si `stage_kind = 'LLAVE'` y el marcador está empatado, aparecen dos `ScoreStepper` de penales; sin penales distintos, «Guardar oficial» queda deshabilitado con el texto «En la llave, un empate se define por penales».
- [ ] **Step 1:** `npx tsc --noEmit && npm run lint && npm test` → verde.
- [ ] **Step 2:** Commit `feat(torneos): llave en la app`.

### Task 6: Placa para compartir

**Files:**
- Create: `components/tournaments/ShareCard.tsx`, `lib/share-image.ts`
- Modify: `app/tournament/[id].tsx` (botón compartir arriba a la derecha: comparte la tabla de la zona elegida o la llave), `app/tournament/match/[matchId].tsx` (compartir resultado).

- **ShareCard:** 1080×1350 (4:5, se dibuja a 360×450 y se captura con `pixelRatio` 3): escudo y nombre del torneo, división, contenido (resultado con goleadores, o tabla de la zona, o la ronda de la llave), pie «Seguilo en TorneAR».
- **share-image.ts:** `captureAndShare(ref, fileName)` con `captureRef` (`format: 'png'`) y `Sharing.shareAsync`; si `Sharing.isAvailableAsync()` es false (web) muestra el error con `useCustomAlert`.
- [ ] **Step 1:** `npx tsc --noEmit && npm run lint` → verde; captura en web de la placa.
- [ ] **Step 2:** Commit `feat(torneos): placa para compartir resultados, tabla y llave`.

### Task 7: Datos de prueba, revisión en celulares y docs

**Files:**
- Modify: `supabase/seeds/torneos_demo.sql` (segundo torneo de prueba: «Relámpago de Verano», ELIMINACION F5 de 8 equipos con cuartos jugados y una semifinal empatada definida por penales; y la «Copa del Oeste» con la plantilla ORO_PLATA no cambia), `knowledge/borradores/torneos-demo-prender.sql` (mismo agregado, idempotente para correr sobre lo que ya hay en prod).
- Docs: `mvps/2-en-trabajo/01-torneos/estado.md`, `knowledge/planes/00-ESTADO-ACTUAL.md`, capturas en `capturas-etapa-2/`.

- [ ] **Step 1:** `npx supabase db reset` → seed carga; capturas a 360 y 390 de: llave pública (Oro/Plata y principal), armar llave, carga con penales, placa.
- [ ] **Step 2:** `npx supabase test db && npx tsc --noEmit && npm run lint && npm test` → todo verde.
- [ ] **Step 3:** Commit, push de `feat/torneos-completo` (sin PR a develop hasta terminar las etapas 3 y 4).
