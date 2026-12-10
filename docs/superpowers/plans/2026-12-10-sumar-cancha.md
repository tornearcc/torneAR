# «Sumar una cancha» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar el DM de Instagram de «¿No está tu cancha / tu ciudad?» por un formulario en la app que crea pedidos en una cola, resuelta desde el panel web con Aprobar / Ya existe / Rechazar, con aviso push a quien pidió y resumen diario a los admins.

**Architecture:** Tabla `venue_requests` con RLS (el usuario solo inserta y lee lo suyo); toda resolución va por RPCs `admin_*` SECURITY DEFINER que son las únicas que escriben en `venues`. La app (OTA) inserta y lista; el panel (`dashboard/`, Server Actions con la sesión del admin) resuelve, y además convierte links cortos de Google Maps en coordenadas del lado del servidor.

**Tech Stack:** Postgres + PostGIS + pg_cron + pgTAP (Supabase); Expo Router, React Hook Form + Zod 4, NativeWind, Vitest; Next.js 16 Server Actions, `node --test`.

**Spec:** `tornear/docs/superpowers/specs/2026-12-10-sumar-cancha-design.md`

## Global Constraints

- Ningún camino escribe en `venues` salvo las RPCs `admin_*` (anti-objetivo: geofence de 500 m del check-in).
- El panel nunca usa `service_role`: Server Actions con `requireAdminAction()` → `ActionResult`, RPCs con la sesión del admin.
- RPCs: `SECURITY DEFINER`, `SET search_path TO ''`, exigen `profiles.is_admin` de `auth.uid()` (error `NOT_AUTHORIZED`), `REVOKE ALL … FROM PUBLIC, anon` y `GRANT EXECUTE … TO authenticated`. Funciones de cron: `REVOKE ALL … FROM PUBLIC, anon, authenticated`.
- Avisos: insert en `public.notifications` tipo `ANUNCIO` (el push sale por `trg_dispatch_push`); a quien pidió `data.kind = 'venue_request_result'`, `data.request_id`; resumen a admins `data.kind = 'venue_requests_digest'`, sin `url`.
- Límite: 5 pedidos `PENDIENTE` por persona → error `VENUE_REQUEST_LIMIT`.
- «Canchas cercanas»: radio 300 m. Coordenadas válidas: lat −56..−21, lng −74..−53.
- Hosts de Maps permitidos: `maps.app.goo.gl`, `goo.gl`, `www.google.com`, `google.com`, `maps.google.com`, `www.google.com.ar`. Resolución: `redirect: 'manual'`, máx. 5 saltos, timeout 5 s.
- `notes` ≤ 300 caracteres; `name` 2–80.
- App: solo JS (OTA, runtime 1.2.0). Sin `any`, solo NativeWind, errores con `useCustomAlert` + `getGenericSupabaseErrorMessage`, imports `@/`.
- Copia rioplatense, sin «ELO».
- Prod es la única base: migración probada en CI (pgTAP) antes de `db push`; la migración va a prod antes de mergear el panel a `main`.

## Review Focus

1. **Tocar el atajo desde el selector de zonas** (`ZoneSelectSheet` es un `<Modal>`): navegar a otra pantalla con el sheet abierto deja la pantalla nueva tapada o el sheet colgado. Se espera que el sheet se cierre y la pantalla de pedido se vea. → test en Task 4.
2. **Link de Maps que no es corto ni tiene coordenadas** (p. ej. `https://www.google.com/maps/place/Club+X/`): el parser devuelve `null` y el admin carga a mano; nunca coordenadas inventadas. → test en Task 5.
3. **Redirect a un host fuera de la lista** (link corto que salta a `evil.com`): se corta sin pedirlo. → test en Task 5.
4. **Dos admins resuelven el mismo pedido a la vez:** el segundo recibe `NOT_PENDING` y no se crea una segunda cancha. → test en Task 2.
5. **Zona escrita a mano que no matchea un `zones.name`** al armar el pedido: error claro «Elegí una zona de la lista», no un error de base. → test en Task 3.

---

### Task 1: Tabla `venue_requests` con RLS y límite

**Files:**
- Create: `tornear/supabase/migrations/20261210190000_venue_requests.sql`
- Test: `tornear/supabase/tests/710-venue-requests.spec.sql`

**Interfaces:**
- Produces: tabla `public.venue_requests` con las columnas de la tabla del spec (§Base), `status` default `'PENDIENTE'`, `created_at` default `now()`, `profile_id` default `public.current_profile_id()`.

- [ ] **Step 1: Write the failing test** (pgTAP, `BEGIN … ROLLBACK`, como `700-challenge-reminder.spec.sql`). Actuar como usuario con `set local role authenticated; select set_config('request.jwt.claims', '{"sub":"0a000000-0000-0000-0000-000000000002","role":"authenticated"}', true);` (cap_alfa, perfil `0b…02`). Zona: `(select id from zones limit 1)`.
  - V-1 `lives_ok`: insert de CANCHA propia con zona, `{FUTBOL_5}`, lat/lng.
  - V-2 `throws_ok`: insert con `profile_id` = `0b…03` → `42501`.
  - V-3 `throws_ok`: CANCHA sin `zone_id` → `23514`; CANCHA sin lat/lng ni maps_url → `23514`; CIUDAD sin `province` → `23514`.
  - V-4 `throws_ok`: `maps_url = 'https://evil.com/maps'` → `23514`; `'https://maps.app.goo.gl/abc'` pasa.
  - V-5 `throws_ok`: insert con `status = 'APROBADO'` o `venue_id` no nulo → `42501`.
  - V-6 `throws_like`: el 6.º PENDIENTE → `%VENUE_REQUEST_LIMIT%`.
  - V-7 `is`: como `0b…03`, `select count(*) from venue_requests` = 0 (no ve los ajenos).
  - V-8 `is`: `update`/`delete` como authenticated afectan 0 filas (no hay policy).
- [ ] **Step 2: Run** — CI only (Docker no corre local): push de la rama y mirar el job pgTAP. Expected: FAIL «relation venue_requests does not exist».
- [ ] **Step 3: Implement the migration.** Checks: `kind in ('CANCHA','CIUDAD')`, `status in ('PENDIENTE','APROBADO','YA_EXISTIA','RECHAZADO')`, `location_source in ('GPS','MAPS_LINK')`, `char_length(btrim(name)) between 2 and 80`, `char_length(notes) <= 300`, `maps_url ~ '^https://(maps\.app\.goo\.gl|goo\.gl|(www\.)?google\.com(\.ar)?|maps\.google\.com)/'`, cancha ⇒ `zone_id is not null and cardinality(formats) >= 1 and ((lat is not null and lng is not null) or maps_url is not null)`, ciudad ⇒ `province is not null`. Índice `(profile_id, status)` y `(status, created_at)`. RLS: `INSERT to authenticated with check (profile_id = public.current_profile_id() and status = 'PENDIENTE' and venue_id is null and reject_reason is null and resolved_by is null and resolved_at is null)`; `SELECT to authenticated using (profile_id = public.current_profile_id())`. `GRANT insert, select` a authenticated. Trigger BEFORE INSERT que cuenta PENDIENTE del `profile_id` y hace `RAISE EXCEPTION 'VENUE_REQUEST_LIMIT: ya tenés 5 pedidos pendientes'` si son ≥ 5. Header de comentario como en 20261210170000.
- [ ] **Step 4: Run** — CI pgTAP. Expected: PASS 710.
- [ ] **Step 5: Commit** `feat(db): tabla venue_requests con RLS y límite de 5 pendientes`

### Task 2: RPCs de admin, avisos y resumen diario

**Files:**
- Create: `tornear/supabase/migrations/20261210190100_venue_requests_admin.sql`
- Test: `tornear/supabase/tests/711-venue-requests-admin.spec.sql`

**Interfaces:**
- Consumes: `venue_requests` (Task 1).
- Produces (todas `authenticated` + `is_admin`):
  - `admin_list_venue_requests(p_status text default 'PENDIENTE') returns jsonb` — array de `{id, kind, name, province, zone_id, zone_name, formats, lat, lng, location_source, maps_url, notes, status, venue_id, reject_reason, created_at, requester: {profile_id, username, full_name}, nearby: [{id, name, address, distance_m}]}`, más viejos primero; `nearby` = venues activas a < 300 m (`extensions.ST_DWithin` sobre `geography(ST_MakePoint(lng,lat))`), orden por distancia, vacío si no hay coordenadas.
  - `admin_count_pending_venue_requests() returns integer`.
  - `admin_set_venue_request_location(p_id uuid, p_lat numeric, p_lng numeric) returns void` (`location_source` queda como estaba; error `OUT_OF_RANGE` fuera de Argentina).
  - `admin_approve_venue_request(p_id uuid, p_name text, p_address text, p_zone_id uuid, p_formats team_format[]) returns uuid` (id de la venue creada).
  - `admin_link_venue_request(p_id uuid, p_venue_id uuid) returns void`.
  - `admin_reject_venue_request(p_id uuid, p_reason text) returns void` (motivo obligatorio, `REASON_REQUIRED`).
  - `admin_resolve_city_request(p_id uuid, p_zone_id uuid) returns void`.
  - `notify_admins_venue_requests() returns integer` (cron, sin execute para authenticated) + `cron.schedule('notify-admins-venue-requests', '0 14 * * *', …)`.
- Errores: `NOT_AUTHORIZED`, `NOT_FOUND`, `NOT_PENDING`, `WRONG_KIND`, `LOCATION_REQUIRED`, `OUT_OF_RANGE`, `REASON_REQUIRED`.

- [ ] **Step 1: Write the failing test.** Admin = auth `0a…01`; usuario = `0a…02`. Pedidos insertados como owner (antes de `set local role`).
  - A-1 cada RPC como cap_alfa → `throws_like '%NOT_AUTHORIZED%'` (las 7).
  - A-2 `admin_list_venue_requests()` trae el pedido con `requester.username = 'cap_alfa'` y en `nearby` una venue insertada a ~100 m, pero no una a ~500 m.
  - A-3 aprobar: devuelve uuid; existe `venues` con ese id, nombre/zona/formatos corregidos y lat/lng del pedido, `is_active`; pedido `APROBADO`, `venue_id`, `resolved_by = 0b…01`, `resolved_at` no nulo; 1 notificación `ANUNCIO` a `0b…02` con `data->>'kind' = 'venue_request_result'` y `data->>'request_id'`.
  - A-4 aprobar de nuevo el mismo → `NOT_PENDING` y `venues` no suma filas (Review Focus 4).
  - A-5 aprobar pedido con solo `maps_url` → `LOCATION_REQUIRED`; tras `admin_set_venue_request_location(-34.6, -58.4)` aprueba; `(-10, -58)` → `OUT_OF_RANGE`.
  - A-6 vincular → `YA_EXISTIA` + aviso; rechazar sin motivo → `REASON_REQUIRED`; con motivo → `RECHAZADO`, `reject_reason`, el body del aviso contiene el motivo.
  - A-7 `admin_resolve_city_request` sobre CANCHA → `WRONG_KIND`; `admin_approve_venue_request` sobre CIUDAD → `WRONG_KIND`; sobre CIUDAD → `APROBADO` + aviso.
  - A-8 `notify_admins_venue_requests()` con 2 PENDIENTE → 1 `ANUNCIO` por admin con «2» en el título y `data->>'kind' = 'venue_requests_digest'`; sin pendientes → devuelve 0 y no inserta.
  - A-9 `notify_admins_venue_requests` no ejecutable por authenticated; cron `0 14 * * *` existe.
- [ ] **Step 2: Run** — CI pgTAP. Expected: FAIL «function … does not exist».
- [ ] **Step 3: Implement.** Las resoluciones hacen `SELECT … FOR UPDATE` del pedido y verifican `status = 'PENDIENTE'` antes de tocar nada. Copia exacta de los avisos (spec §Avisos):
  - Aprobado: título «Ya está tu cancha ✅», body `'Ya está «' || name || '» en ' || zona || ' 🙌 Buscala por nombre cuando armes el partido.'`
  - Ya existía: título «Tu cancha ya estaba», body `'La cancha ya estaba como «' || venue.name || '» en ' || zona || '.'`
  - Rechazado: título «No pudimos sumar tu pedido», body `'No pudimos sumar «' || name || '»: ' || reason || '.'`
  - Ciudad aprobada: título «Ya está tu ciudad ✅», body `'Ya está ' || zona || ' en TorneAR con ' || n || ' canchas.'` (n = venues activas de esa zona).
  - Resumen: título `'Tenés ' || n || ' pedidos de canchas para revisar'` (singular «1 pedido»), body «Entrá al panel, en Pedidos de canchas.»
- [ ] **Step 4: Run** — CI pgTAP. Expected: PASS 710 y 711.
- [ ] **Step 5: Regenerate `tornear/types/supabase.ts`** a mano con la tabla y las 8 funciones (bloque Functions de `public`, orden alfabético) y `npx tsc --noEmit` limpio.
- [ ] **Step 6: Commit** `feat(db): RPCs admin de pedidos de canchas, avisos y resumen diario`

### Task 3: Capa de datos de la app

**Files:**
- Create: `tornear/lib/schemas/venueRequestSchema.ts`, `tornear/lib/venue-requests-api.ts`
- Test: `tornear/lib/schemas/venueRequestSchema.test.ts`, `tornear/lib/venue-requests-api.test.ts`

**Interfaces:**
- Consumes: tabla de Task 1, tipos de Task 2 Step 5.
- Produces:
  - `isGoogleMapsUrl(url: string): boolean` (mismos hosts que la base, solo `https`).
  - `venueRequestSchema` (Zod, `discriminatedUnion('kind')`): `CANCHA` → `{ name, formats: TeamFormat[] (min 1), zone: string, location: { source: 'GPS', lat, lng } | { source: 'MAPS_LINK', mapsUrl }, notes?: string }`; `CIUDAD` → `{ name, province: Province, notes? }`. Tipo `VenueRequestInput = z.infer<…>`.
  - `PROVINCES: readonly Province[]` (las 24, con «CABA»).
  - `buildVenueRequestInsert(input: VenueRequestInput, zoneId: string | null): TablesInsert<'venue_requests'>` (sin `profile_id`, lo pone el default).
  - `createVenueRequest(input: VenueRequestInput): Promise<{ ok: true } | { ok: false; message: string }>` — resuelve `zone` → `zones.id` por nombre; si no existe → `'Elegí una zona de la lista.'`; `VENUE_REQUEST_LIMIT` → `'Ya tenés 5 pedidos esperando revisión. Te avisamos apenas los resolvamos.'`; otros con `getGenericSupabaseErrorMessage`.
  - `fetchMyVenueRequests(): Promise<MyVenueRequest[]>` con `{ id, kind, name, status, rejectReason, venueName, zoneName, createdAt }`, más nuevos primero.

- [ ] **Step 1: Write the failing tests.** Schema: CANCHA válida con GPS y con link; sin formatos falla; `notes` de 301 falla; nombre de 1 letra falla; CIUDAD sin provincia falla. `isGoogleMapsUrl`: true para `https://maps.app.goo.gl/AbC123`, `https://www.google.com/maps/@-34.6,-58.4,17z`, `https://www.google.com.ar/maps/place/x`; false para `http://maps.app.goo.gl/x`, `https://evil.com/maps.app.goo.gl`, `https://maps.app.goo.gl.evil.com/x`. `buildVenueRequestInsert`: GPS → `location_source 'GPS'`, lat/lng, `maps_url null`; link → `'MAPS_LINK'`, lat/lng null; CIUDAD → `zone_id null`, `formats []`, `province`. `createVenueRequest` (supabase mockeado como en otros `*-api.test.ts`): zona inexistente → mensaje de Review Focus 5; error de base con `VENUE_REQUEST_LIMIT` → mensaje del límite.
- [ ] **Step 2: Run** `powershell -NoProfile -Command "Set-Location C:\Users\aguss\Documents\Projects\torneAR\tornear; npx vitest run venueRequest venue-requests"` — Expected: FAIL (módulos inexistentes).
- [ ] **Step 3: Implement** las firmas de arriba.
- [ ] **Step 4: Run** el mismo comando. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): capa de datos de pedidos de canchas y ciudades`

### Task 4: Pantalla de pedido y nuevo destino del atajo

**Files:**
- Create: `tornear/app/(modals)/place-request.tsx`, `tornear/components/place-request/CourtRequestForm.tsx`, `tornear/components/place-request/CityRequestForm.tsx`, `tornear/components/place-request/MyRequestsList.tsx`
- Modify: `tornear/components/ui/MissingPlaceLink.tsx`, `tornear/lib/place-request.ts` (+ `place-request.test.ts`), `tornear/components/ui/ZoneSelect.tsx` (solo si hace falta cerrar el sheet)

**Interfaces:**
- Consumes: Task 3 entero; `getCheckinLocation()` de `lib/checkin-location.ts`; `ZoneSelectField`.
- Produces: ruta `/(modals)/place-request` con params `{ kind: 'cancha' | 'zona'; zone?: string; query?: string; surface: PlaceRequestSurface }`; `buildPlaceRequestRoute(input: PlaceRequestInput): { pathname: '/(modals)/place-request'; params: Record<string, string> }` en `lib/place-request.ts`.

- [ ] **Step 1: Write the failing test** en `place-request.test.ts`: `buildPlaceRequestRoute({ kind: 'cancha', zone: 'Palermo', query: 'El Predio', surface: 'proposal' })` → params `{ kind: 'cancha', zone: 'Palermo', query: 'El Predio', surface: 'proposal' }`; sin zone/query los omite (no manda `''`). Borrar los tests de `buildPlaceRequestMessage`/`requestMissingPlace`.
- [ ] **Step 2: Run** `npx vitest run place-request` (vía PowerShell, ver Task 3). Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `lib/place-request.ts`: queda `PlaceKind`, `PlaceRequestSurface`, `PlaceRequestInput`, `buildPlaceRequestRoute` y `logPlaceRequest(input)` con el mismo `Logger.info('Pedido de zona o cancha', { event: 'place_request', … })`. Se va lo de Instagram y `expo-clipboard` (verificar que nadie más lo importe).
  - `MissingPlaceLink`: `onPress` → `logPlaceRequest` + `router.push(buildPlaceRequestRoute(…))`; nueva prop opcional `onBeforeNavigate?: () => void`; ícono `chevron-right` en vez de `instagram`. Copia: zona «¿No está tu ciudad?» / «Pedila y te avisamos cuando esté.»; cancha «¿Falta tu cancha?» / «Pedila y la sumamos.»
  - `ZoneSelect.tsx`: el `MissingPlaceLink` dentro del sheet pasa `onBeforeNavigate={onClose}` (Review Focus 1).
  - Pantalla: `useLocalSearchParams`, React Hook Form + `zodResolver(venueRequestSchema)`. Cancha: nombre (precargado con `query`), chips F5…F11, `ZoneSelectField` (precargado con `zone` o `profile.zone`), «Usar mi ubicación» (llama `getCheckinLocation`; si `ok: false` muestra su `message`; ok → «Ubicación tomada ✓») o «Pegar link de Google Maps», notas. Ciudad: nombre (precargado con `query`) y provincia (`PROVINCES`). Enviar → `createVenueRequest` → alerta «Listo, lo revisamos y te avisamos por notificación. Mientras tanto podés arreglar un amistoso escribiendo el lugar a mano.» y recarga `MyRequestsList`. Errores con `useCustomAlert`.
  - `MyRequestsList`: estado por fila — «Pendiente», «Sumada como {venueName}», «Ya estaba como {venueName}», «No se pudo: {rejectReason}».
- [ ] **Step 4: Run** `npx vitest run`, `npx tsc --noEmit`, `npm run lint`. Expected: todo verde.
- [ ] **Step 5: Manual check** en Expo Go/dev build: los 5 lugares abren la pantalla con lo precargado; desde el selector de zonas el sheet se cierra; un pedido de cancha con GPS y uno con link aparecen en «Mis pedidos».
- [ ] **Step 6: Commit** `feat(app): formulario «Sumar una cancha o ciudad» en vez del DM de Instagram`

### Task 5: Parser y resolución de links de Maps (panel)

**Files:**
- Create: `dashboard/lib/maps-link.ts`
- Test: `dashboard/lib/maps-link.test.mjs` (corre con `node --test`; Node 22.18 quita los tipos de `.ts`, así que el módulo usa solo sintaxis TS borrable: sin `enum`, sin `namespace`, sin parameter properties)

**Interfaces:**
- Produces:
  - `ALLOWED_MAPS_HOSTS: readonly string[]`.
  - `parseMapsCoords(url: string): { lat: number; lng: number } | null` — en orden: `!3d{lat}!4d{lng}`, `@{lat},{lng}`, `q=` / `query=` / `ll=` `{lat},{lng}`; descarta fuera de lat −56..−21 / lng −74..−53.
  - `resolveMapsLink(url: string, fetchImpl?: typeof fetch): Promise<{ lat: number; lng: number } | null>` — si el link ya trae coordenadas, no hace pedidos; si no, sigue `Location` con `redirect: 'manual'`, `AbortSignal.timeout(5000)`, máx. 5 saltos, y corta (devuelve `null`) ante un host fuera de la lista. Nunca lanza.

- [ ] **Step 1: Write the failing tests** (`node:test` + `node:assert/strict`, `import { … } from './maps-link.ts'`):
  - `@-34.5870,-58.4330,17z` → `{ lat: -34.587, lng: -58.433 }`.
  - `…/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-34.6037!4d-58.3816` → esas coordenadas (gana `!3d!4d` sobre un `@` distinto en la misma URL).
  - `https://www.google.com/maps?q=-31.42,-64.18` → coordenadas.
  - `https://www.google.com/maps/place/Club+X/` → `null` (Review Focus 2).
  - `@40.7,-74.0` (Nueva York) → `null`.
  - `resolveMapsLink` con fetch falso: `maps.app.goo.gl/x` → 302 a `https://www.google.com/maps/@-34.6,-58.4,17z` → coordenadas, 1 fetch.
  - 302 a `https://evil.com/…` → `null` y nunca se pide `evil.com` (Review Focus 3).
  - 6 redirects encadenados → `null`.
  - fetch que lanza → `null`.
  - Link que ya trae coordenadas → 0 fetch.
  - Agregar los links reales de los DMs del 10/12 (los 3 de Alejo y el de nazareno, ver `archivo/scraping-canchas/sql/venues_pedidas_2026-12-10.sql` y el Excel «Pedidos zonas y canchas») como casos de `parseMapsCoords` sobre la URL larga ya resuelta.
- [ ] **Step 2: Run** `cd dashboard && node --test lib/maps-link.test.mjs`. Expected: FAIL (módulo inexistente).
- [ ] **Step 3: Implement** las firmas de arriba.
- [ ] **Step 4: Run** el mismo comando + `npx tsc --noEmit` en `dashboard/`. Expected: PASS y tsc limpio. Agregar `"test": "node --test lib/*.test.mjs"` a `dashboard/package.json`.
- [ ] **Step 5: Commit** (repo torneAR-web, rama `feat/sumar-cancha` desde `develop`) `feat(panel): parser y resolución segura de links de Google Maps`

### Task 6: Página «Pedidos de canchas» en el panel

**Files:**
- Create: `dashboard/app/(admin)/dashboard/venue-requests/page.tsx`, `…/venue-requests/loading.tsx`, `dashboard/components/admin/VenueRequestsQueue.tsx`, `dashboard/lib/venue-requests-data.ts`
- Modify: `dashboard/lib/admin-queues-actions.ts`, `dashboard/lib/admin-queues-data.ts` (`QueueCounts` + `fetchQueueCounts`), `dashboard/components/admin/nav-items.ts`, `dashboard/types/supabase.ts`

**Interfaces:**
- Consumes: RPCs de Task 2; `resolveMapsLink` de Task 5.
- Produces:
  - `fetchVenueRequests(status?: 'PENDIENTE' | 'RESUELTOS'): Promise<{ requests: VenueRequestRow[]; error: string | null }>` — tras leer, para cada pedido con `maps_url` y sin lat/lng llama `resolveMapsLink` (en paralelo, máx. 10 por carga) y, si resuelve, `admin_set_venue_request_location` y actualiza la fila en memoria (incluye volver a pedir `nearby` con una segunda llamada a la lista si alguno se resolvió).
  - Server Actions: `approveVenueRequestAction({ id, name, address, zoneId, formats })`, `linkVenueRequestAction({ id, venueId })`, `rejectVenueRequestAction({ id, reason })`, `resolveCityRequestAction({ id, zoneId })`, `setVenueRequestLocationAction({ id, lat, lng })` → `ActionResult`, `revalidatePath('/dashboard/venue-requests')`, mensajes en castellano para cada código de error de Task 2.
  - `QueueCounts.venueRequests` (de `admin_count_pending_venue_requests`), ítem `{ href: "/dashboard/venue-requests", label: "Pedidos de canchas", icon: MapPinPlus, badge: "venueRequests" }` en el grupo «Hoy».
- [ ] **Step 1: Implement** data + actions + página siguiendo `wo-claims/page.tsx` (`requireAdminAuth()` propio, `PageHeader`, `PageTransition`). Cola: canchas primero, ciudades en sección aparte; cada tarjeta con nombre, formatos, zona, quién y cuándo, notas, «Abrir en Google Maps» (coordenadas o link), cercanas con «Es esta», «Aprobar» (form precargado editable: nombre, dirección, zona, formatos), «Rechazar» (rápidos: «No es una cancha de fútbol», «No encontramos la ubicación», «Pedido duplicado» o texto libre), y dos inputs lat/lng cuando no hay coordenadas. Ciudades: «Marcar cargada» (select de zona) y «Rechazar».
- [ ] **Step 2: Run** `npm run lint`, `npx tsc --noEmit`, `npm run test`, `npm run build` en `dashboard/`. Expected: verdes.
- [ ] **Step 3: Manual check** con `npm run dev` y sesión de admin, contra prod **después** del `db push` (Task 7 Step 1): ver un pedido real; resolver uno de prueba propio (crearlo desde la app con la cuenta de Agustín, no con cuentas demo de Apple) con Rechazar y confirmar el push.
- [ ] **Step 4: Commit** `feat(panel): cola «Pedidos de canchas» con aprobar, vincular y rechazar`

### Task 7: Salida a producción

- [ ] **Step 1:** PR app `feat/sumar-cancha → develop` con CI verde (`gh pr checks`), descripción terminada en «Pendientes fuera de este PR» y la línea 🤖. Tras el merge (lo aprueba Agustín): `npx supabase db push --linked --dry-run` (solo las 2 migraciones nuevas) → `--yes`. Verificar con `execute_sql`: tabla, 8 funciones, cron `notify-admins-venue-requests`.
- [ ] **Step 2:** PR panel `feat/sumar-cancha → develop` (torneAR-web), CI verde, merge; `develop → main` (el panel se publica directo, regla de la web).
- [ ] **Step 3:** OTA: `node scripts/check-native-fingerprint.mjs` (y `--platform android`) sin cambios nativos; `npx eas update --channel production --environment production --rollout-percentage 10 --message "Sumar una cancha" --non-interactive`. Es una OTA grande: 10 % (CLAUDE.md).
- [ ] **Step 4:** Al otro día: `app_logs` sin errores nuevos, pedidos entrando en `venue_requests`, resumen de las 11 h recibido → proponer subir al 100 % y el PR `develop → main` de la app (con OK de Agustín).
- [ ] **Step 5:** Actualizar `knowledge/planes/00-ESTADO-ACTUAL.md` y D-75 (el DM de Instagram deja de ser el canal de pedidos).
