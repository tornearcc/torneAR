# «Sumar una cancha»: pedidos de canchas y ciudades con cola de revisión

**Fecha:** 10/12/2026 · **Estado:** diseño para aprobar · **Punto 3 del plan del 10/12**

## Por qué

Hoy, si falta una cancha o una ciudad, el atajo «¿No está tu cancha / tu ciudad?» copia un texto y abre el DM de Instagram (`lib/place-request.ts`, D-75). Desde el 03/12 se tocó 98 veces (`app_logs`, `event: place_request`), y el export de IG del 10/12 tenía 18 pedidos de zonas y canchas. Casi todos llegan incompletos (sin dirección, «Se llama:» y nada más), hay que repreguntar y cargarlos a mano, y varios ya estaban cargados con otro nombre.

El objetivo es que el pedido llegue **completo y ordenado**, que se resuelva **rápido** desde el panel web con un botón, y que quien lo pidió **se entere solo** por push. Todo apunta a lo mismo que el punto 2: que los partidos se concreten.

## Objetivos

- Formulario en la app para pedir una **cancha** (nombre, formatos, zona, ubicación actual o link de Google Maps) o una **ciudad** (ciudad y provincia).
- Cola en el panel web (`dashboard/`) con tres salidas por pedido de cancha: **Aprobar** (crea la cancha), **Ya existe** (la vincula a una cargada) y **Rechazar** (con motivo).
- Push automático a quien la pidió con el resultado, y un resumen diario a los admins con los pedidos pendientes.
- Quien pidió ve sus pedidos y su estado en la app.

## No objetivos

- **El pin en un mapa** dentro de la app: necesita `react-native-maps`, que es nativo y va con la próxima build de las tiendas. Esta versión sale por OTA.
- Cargar ciudades automáticamente: una ciudad aprobada se sigue cargando como hoy (migración + scraper). El panel solo la marca como cargada y avisa.
- Editar o borrar canchas existentes desde el panel.

## Anti-objetivos (fallaría aunque funcione)

- **Que un usuario pueda crear una cancha que entre al catálogo sin revisión.** El check-in de ranking valida estar a menos de 500 m de la cancha (`20260728140000_geofence_hardening.sql`). Una cancha con coordenadas a elección permitiría partidos falsos desde la casa. Ningún camino de este diseño escribe en `venues` salvo las funciones de admin.
- Que el catálogo se llene de duplicados o nombres mal escritos.
- Que la clave `service_role` se use desde el panel (regla del panel: las acciones de admin van con la sesión del admin y RPCs `admin_*`).

## Restricciones

- **App:** solo JS (OTA, runtime 1.2.0). `expo-location` ya está en las builds (lo usa el check-in, `lib/checkin-location.ts`), así que la ubicación actual se puede pedir.
- **Base:** single-project (prod). Migración validada en CI con pgTAP antes del `db push`.
- **Panel:** repo `torneAR-web`, Next.js; la migración se aplica antes del merge a `main` (si no, el panel falla en prod). `types/supabase.ts` del panel se actualiza a mano.
- PostGIS está instalado en prod (para «canchas a menos de 300 m»).

## Enfoques considerados

1. **Todo en la base con RPCs `admin_*` (elegido).** Tabla de pedidos con RLS para el usuario; funciones SECURITY DEFINER que validan `is_admin`, crean o vinculan la cancha y mandan el push en una sola transacción. Es el patrón que ya usa el panel y queda probado con pgTAP.
2. **Lógica en el panel con `service_role`.** Base más simple, pero rompe la regla del panel y deja la lógica sin tests de base. Descartado.
3. **Sin tabla, seguir con `app_logs` + carga manual.** Casi sin trabajo, pero no hay cola, botón ni push. No resuelve el pedido. Descartado.

## Diseño

### Base (una migración en `tornear/supabase/migrations/`)

**Tabla `venue_requests`**

| Columna | Tipo | Nota |
|---|---|---|
| `id` | uuid pk | |
| `profile_id` | uuid → profiles | quien pide |
| `kind` | text `'CANCHA' \| 'CIUDAD'` | check |
| `name` | text | cancha: nombre; ciudad: nombre de la ciudad. 2–80 caracteres |
| `province` | text null | solo ciudad |
| `zone_id` | uuid → zones null | cancha: zona elegida (obligatoria para cancha) |
| `formats` | `team_format[]` | cancha: al menos uno |
| `lat`, `lng` | numeric null | de la ubicación actual, o las que resuelve el panel desde el link |
| `location_source` | text `'GPS' \| 'MAPS_LINK' \| null` | |
| `maps_url` | text null | link pegado; solo dominios de Google Maps (check en la base) |
| `notes` | text null | opcional, ≤ 300 caracteres («del lado de la plaza que da a Núñez») |
| `status` | text `'PENDIENTE' \| 'APROBADO' \| 'YA_EXISTIA' \| 'RECHAZADO'` | default PENDIENTE |
| `venue_id` | uuid → venues null | la creada o la vinculada |
| `reject_reason` | text null | |
| `resolved_by` | uuid → profiles null | admin |
| `resolved_at`, `created_at` | timestamptz | |

Checks: cancha exige `zone_id`, ≥1 formato y (`lat`/`lng` o `maps_url`); ciudad exige `province`.

**RLS**
- `INSERT`: solo con `profile_id` = el propio perfil, `status = 'PENDIENTE'` y columnas de resolución en NULL. Límite: **5 pedidos PENDIENTE por persona** (trigger BEFORE INSERT que rechaza con `VENUE_REQUEST_LIMIT`).
- `SELECT`: el dueño ve los suyos. Los admins leen todo a través de las RPCs.
- Sin `UPDATE`/`DELETE` para `authenticated`. Las resoluciones van solo por RPC.

**Funciones (SECURITY DEFINER, `search_path = ''`, validan `is_admin` del que llama, sin execute para anon)**
- `admin_list_venue_requests(p_status text default 'PENDIENTE')`: pedidos con nombre y usuario de quien pidió, nombre de la zona y, si hay coordenadas, las **canchas a menos de 300 m** (id, nombre, dirección, distancia), con PostGIS sobre `venues.lat/lng`.
- `admin_set_venue_request_location(p_id, p_lat, p_lng)`: guarda las coordenadas que el panel sacó del link (valida rango de Argentina aproximado: lat −56..−21, lng −74..−53).
- `admin_approve_venue_request(p_id, p_name, p_address, p_zone_id, p_formats)`: exige PENDIENTE y coordenadas; inserta en `venues` (con lo que el admin corrigió); marca APROBADO con `venue_id`; manda el push.
- `admin_link_venue_request(p_id, p_venue_id)`: marca YA_EXISTIA con `venue_id` y manda el push.
- `admin_reject_venue_request(p_id, p_reason)`: marca RECHAZADO; manda el push con el motivo.
- Para **ciudades**: `admin_approve_venue_request` no aplica; se usa `admin_resolve_city_request(p_id, p_zone_id)` (marca APROBADO cuando la zona ya está cargada por migración y avisa) y `admin_reject_venue_request`.

**Avisos** (insert en `notifications`, el push sale solo por `trg_dispatch_push`)
- A quien pidió, tipo `ANUNCIO` (las apps de la calle ya lo muestran), con `data.kind = 'venue_request_result'`, `data.request_id`:
  - Aprobado: «Ya está «{nombre}» en {zona} 🙌 Buscala por nombre cuando armes el partido.»
  - Ya existía: «La cancha ya estaba como «{nombre}» en {zona}.»
  - Rechazado: «No pudimos sumar «{nombre}»: {motivo}.»
  - Ciudad aprobada: «Ya está {ciudad} en TorneAR con {n} canchas.»
- A los admins (`is_admin = true`): **resumen diario a las 11 h (Argentina, 14:00 UTC)** por pg_cron, función `notify_admins_venue_requests()` (SECURITY DEFINER, sin execute para public/anon/authenticated). Si hay pedidos PENDIENTE, manda `ANUNCIO` «Tenés {n} pedidos de canchas para revisar» con `data.kind = 'venue_requests_digest'`. Si no hay ninguno, no manda nada. Sin `url` (la revisión se hace en el panel). Decidido por Agustín el 10/12 (≈14 pedidos/día haría un push por pedido demasiado ruidoso).

### App (`tornear/`, OTA)

- **Pantalla nueva `app/(modals)/place-request.tsx`** (param `kind`: `cancha` | `ciudad`; `zone` y `query` opcionales para precargar).
  - Cancha: nombre; formatos (chips F5…F11, multi); zona (`ZoneSelectField`, precargada con la zona que venía o la del perfil); ubicación con dos opciones: **«Usar mi ubicación»** (expo-location, mismo manejo de permiso y timeout que el check-in; muestra «Ubicación tomada ✓») o **«Pegar link de Google Maps»** (valida el dominio en el cliente); notas opcionales.
  - Ciudad: ciudad y provincia (lista fija de las 24).
  - Enviar → insert en `venue_requests` → confirmación «Listo, lo revisamos y te avisamos por notificación». Errores con `useCustomAlert` + mensaje claro para `VENUE_REQUEST_LIMIT`.
  - Abajo, **«Mis pedidos»**: los del usuario con su estado (pendiente, sumada como X, ya estaba como X, no se pudo: motivo).
- **`MissingPlaceLink`** deja de abrir Instagram y navega a esta pantalla con el `kind`, la `zone` y lo que la persona buscó. Se mantiene el `Logger.info('Pedido de zona o cancha')` para seguir midiendo. Los 5 lugares que lo usan no cambian.
- **Data layer** `lib/venue-requests-api.ts`: `createVenueRequest`, `fetchMyVenueRequests`, validación con Zod en `lib/schemas/venueRequestSchema.ts` (incluye el validador de link de Maps, con tests).
- Mientras espera, quien quiere jugar ya puede arreglar un **amistoso** escribiendo el lugar a mano (comportamiento actual). Se lo decimos en la confirmación.

### Panel web (`dashboard/`)

- **Página nueva `app/(admin)/dashboard/venue-requests/page.tsx`** + ítem en `nav-items.ts` («Pedidos de canchas», con contador de pendientes).
- Cada pedido de cancha muestra: nombre, formatos, zona, quién lo pidió y cuándo, notas, link «Abrir en Google Maps» (con las coordenadas o el link original) y la lista de **canchas cercanas** (< 300 m) con botón «Es esta» al lado de cada una.
- **Resolución del link de Maps (server-side, al cargar la página):** para pedidos con `maps_url` y sin coordenadas, el servidor sigue el link corto con `redirect: 'manual'`, hasta 5 saltos, **solo a hosts permitidos** (`maps.app.goo.gl`, `goo.gl`, `www.google.com`, `google.com`, `maps.google.com`, `www.google.com.ar`) para evitar SSRF, con timeout de 5 s. Extrae lat/lng de `@lat,lng`, `!3dlat!4dlng` o `q=lat,lng`, y llama a `admin_set_venue_request_location`. Si no puede, el admin ve el link y carga las coordenadas a mano (dos inputs).
- **Aprobar** abre un formulario corto con nombre, dirección, zona y formatos precargados y editables → `admin_approve_venue_request`.
- **Rechazar** pide motivo, con opciones rápidas («No es una cancha de fútbol», «No encontramos la ubicación», «Pedido duplicado») o texto libre.
- Ciudades: lista aparte en la misma página con «Marcar cargada» (elige la zona) y «Rechazar».
- Server Actions en `lib/admin-queues-actions.ts` con `requireAdminAction()` y `ActionResult`, como el resto.

## Pruebas

- **pgTAP:** insert propio ok / ajeno rechazado; límite de 5; sin update/delete del usuario; cada RPC exige admin; aprobar crea la cancha y manda el aviso; vincular y rechazar mandan su aviso; cercanas a 300 m; el resumen diario avisa a los admins solo si hay pendientes.
- **Vitest (app):** schema (cancha/ciudad, link de Maps válido e inválido), `MissingPlaceLink` navega a la pantalla, armado del insert.
- **Panel:** parser de links de Maps con los formatos reales de los DMs (los 3 de Alejo, el de nazareno) y el allowlist de hosts.

## Qué queda a criterio del que construye

- Textos finos de la pantalla y del panel (tono rioplatense, sin «ELO»).
- Orden y estilo de la cola (más viejos primero).
- Si la página del panel se refresca sola o con un botón.

## Decisiones tomadas por Claude (para revisar)

- Tipo de aviso `ANUNCIO` en vez de un tipo nuevo: las apps de la calle ya lo muestran y no hace falta tocar el enum.
- Límite de 5 pedidos pendientes por persona.
- 300 m para «canchas cercanas».
- Ciudades en la misma tabla y la misma pantalla, con la carga real todavía manual.
- (Resuelto con Agustín) Los admins reciben un resumen diario a las 11 h, no un push por pedido.
