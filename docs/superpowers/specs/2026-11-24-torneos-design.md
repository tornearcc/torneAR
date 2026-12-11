# TORNEAR — MÓDULO DE TORNEOS PARA ORGANIZADORES (DISEÑO DEL MVP)

**Versión 3 · 11/12/2026 · Estado: aprobado por Agustín (v2 el 25/11; los cambios de la v3, el 11/12). La PARTE 3, al final, manda sobre lo anterior donde no coinciden.**

Definido por Agustín. Las propuestas de Claude que Agustín aceptó figuran como «Decisión». Los tres puntos que quedaban abiertos los cerró Agustín el 25/11 con las propuestas de Claude (ver 2.3, 2.4 y 1.6).

## OBJETIVO GENERAL DEL DOCUMENTO

Que cualquier organizador de torneos de fútbol amateur pueda **gestionar su torneo de punta a punta desde la app de TorneAR**: formato, equipos, fixture, resultados, sanciones, tablas y llaves. TorneAR solo lo habilita.

**Por qué lo hacemos.** Al 24/11 la app tiene 486 usuarios y 174 equipos, pero solo 16 equipos tienen 2 jugadores o más y no hubo partidos entre equipos reales. Un organizador trae equipos completos que juegan todas las semanas. Así hay partidos reales en la app y se mueven los rankings de equipos, de zona y de jugadores. El objetivo de fondo es **expandirnos a través de los organizadores**.

**Contra qué competimos.** Timbo ya gestiona torneos: el organizador trabaja en un panel web y los jugadores miran en una app. Nuestro diferencial tiene dos partes:
1. Todo pasa **dentro de la app**, tanto para el organizador como para los equipos.
2. Cada partido del torneo alimenta las **estadísticas y el ranking de TorneAR**, que siguen más allá del torneo. Además, el equipo puede seguir desafiando a cualquiera por el ranking normal.

**No hay fecha límite.** Hay que hacerlo bien, y se publica por OTA (sin pasar por Apple) a medida que cada parte esté lista.

---

# PARTE 1 — QUÉ ES Y CÓMO SE USA

## 1.1. Quiénes participan

| Rol | Quién es | Qué puede hacer |
|---|---|---|
| **Admin de TorneAR** | Agustín y Juani, desde la web de administración | Habilitar y deshabilitar organizadores. Corregir o anular cualquier partido o torneo. |
| **Organizador** | Una cuenta de la app habilitada por TorneAR, después de una charla | Crear torneos y configurarlos. Sumar administradores y árbitros. Todo lo que hacen los demás roles. |
| **Administrador del torneo** | Usuario que suma el organizador | Fixture, resultados, equipos y sanciones de ese torneo. |
| **Árbitro** | Usuario que suma el organizador (opcional) | Cargar el resultado oficial de los partidos que tiene asignados. |
| **Capitán / subcapitán** | El de siempre de cada equipo | Anotar al equipo. Si el torneo lo permite, hacer check-in y cargar el resultado para que lo validen. |
| **Jugador** | Cualquier integrante | Ver su torneo, su próximo partido y sus estadísticas. Recibir avisos. |
| **Cualquier usuario** | — | Ver los torneos públicos y pedir anotarse. |

Decisiones:
- El organizador **puede tener su propio equipo** en el torneo que organiza, pero **no carga los resultados de los partidos de su equipo**. Esos los carga otro administrador o un árbitro.
- Para empezar, TorneAR habilita a cada organizador a mano. Más adelante se puede abrir para que cualquiera lo pida.

## 1.2. El torneo y sus divisiones

Un **torneo** es la marca del organizador: nombre, escudo, zona, canchas, contacto, premios y sponsors. Adentro tiene una o más **divisiones**. Por ejemplo, «Liga de Barrio» tiene una división «Masculino» y otra «Femenino».

Cada división define:
- **Categoría:** masculino, femenino o mixto. Es la misma categoría de los equipos de la app, y solo entran equipos de esa categoría.
- **Formato de juego:** F5, F6, F7, F8, F9 u F11.
- **Formato de competencia**, entre todos los que existen:
  - **Liga**, todos contra todos a una rueda o ida y vuelta.
  - **Liga con playoffs**: los primeros de la tabla pasan a una llave.
  - **Zonas con llave**: grupos y después eliminación. El relámpago de un día es este formato con todo el mismo día.
  - **Eliminación directa.**
  - **Copa de Oro y Copa de Plata**: después de las zonas, los mejores van a una llave y el resto a otra.
- **Reglas:**
  - Puntos por partido: 3, 1 y 0 por defecto, editables.
  - Orden de desempate: diferencia de gol, goles a favor, resultado entre ellos, fair play y sorteo, en el orden que elija el organizador.
  - Cuántos clasifican por zona.
  - Partido por el tercer puesto (sí o no).
  - Un empate en eliminación se define por penales, que se cargan aparte.
- **Cómo se cargan los resultados** (lo elige el organizador):
  - **A. Carga central:** el organizador, un administrador o el árbitro carga el resultado y es oficial.
  - **B. Carga de los capitanes con validación:** cada capitán carga lo suyo y un administrador valida o pide corrección.
  - Además, **check-in de los equipos** opcional, con la geocerca de siempre.
  - Un resultado **pendiente de validar** no mueve tablas, estadísticas ni ranking.
- **Si suma al ranking de TorneAR:** sí o no para toda la división, y se puede cambiar partido por partido (por ejemplo, que solo sume la final).
- **Sanciones automáticas:** suspensión por acumular N amarillas (5 por defecto) y por roja directa (1 fecha por defecto).
- **Plantel mínimo:** cuántos jugadores con cuenta necesita un equipo para jugar. Por defecto, los del formato (5 en F5).

## 1.3. El perfil público del torneo

Cada torneo es **público dentro de la app** y tiene su perfil con:
- escudo, nombre y organizador;
- zona y canchas;
- descripción y reglamento en texto;
- Instagram o contacto («escribinos para anotarte»);
- **premios**;
- **sponsors del torneo**, con logo y link, gratis por ahora;
- divisiones, con su fixture, tabla, llave y estadísticas.

Cualquier usuario puede seguir un torneo y pedir anotar a su equipo.

## 1.4. Paso a paso del organizador

**1. Crear el torneo.** Datos del perfil, zona, canchas (del catálogo de 11.472) y divisiones con sus reglas. Queda en **borrador**.

**2. Sumar equipos.** Hay tres caminos:
- compartir un **link o código** del torneo: el capitán lo abre y anota a su equipo;
- **buscar e invitar** equipos de la app;
- aceptar los **pedidos** que llegan desde el perfil público.

El organizador acepta o rechaza cada equipo y lo ubica en su zona: a mano, por sorteo o por cabeza de serie.

**3. Revisar que estén completos.** La app muestra qué equipos llegan al plantel mínimo. Un jugador que se suma más tarde al equipo aparece igual. Decisión: **no hay restricciones** sobre jugadores en dos equipos del mismo torneo; lo cuida el organizador.

**4. Armar el fixture**, de dos maneras:
- **Automático:** el organizador indica los días que se juega, el horario de inicio, la duración de cada partido, las canchas disponibles y las fechas sin partidos. La app arma las fechas, los cruces y los horarios.
- **Manual:** crea y edita cada partido.

Siempre se puede editar después: mover un partido, cambiar la cancha, dejar una fecha libre o reprogramar. Cuando se reprograma, los dos equipos reciben un aviso.

**5. Publicar.** El torneo pasa a **en curso** y a todos los jugadores les llega el fixture.

**6. Cada fecha:**
- se cargan los resultados (según el modo de 1.2);
- se marcan los WO (el resultado por defecto es 3 a 0, editable);
- se cargan goles por jugador, amarillas, rojas y MVP;
- se aplican sanciones.

**7. Fase final.** Cuando termina la fase de zonas, la llave se arma sola según las reglas (por ejemplo, 1.º A contra 2.º B) y el organizador puede ajustar los cruces.

**8. Cerrar el torneo.** Se definen el campeón y los premios, y el torneo queda en el historial.

**Equipos que abandonan.** El organizador elige qué pasa con sus partidos: se anulan o se dan por perdidos. También puede **sumar un equipo de reemplazo**, que hereda sus partidos pendientes.

## 1.5. Panel del organizador (dentro de la app)

Desde Perfil › **Mis torneos** (solo lo ven los organizadores habilitados) entra a cada torneo, que tiene:
- **Resumen:** próximos partidos, resultados pendientes de validar, equipos incompletos, jugadores suspendidos que figuran en el próximo partido y pedidos de inscripción.
- **Fixture:** por fecha, para editar y reprogramar.
- **Resultados:** pantalla para cargar o validar.
- **Equipos:** inscripciones, zonas, reemplazos y bajas.
- **Sanciones:** las automáticas y las que carga el organizador (fechas de suspensión, quita de puntos, expulsión de un equipo).
- **Equipo de trabajo:** administradores y árbitros.
- **Configuración:** las reglas de cada división y el perfil del torneo.

## 1.6. Qué ven el equipo y el jugador

**La vista del equipo no cambia.** Lo que se suma:
- En la ficha del equipo, una sección **«Torneos»** con una tarjeta por torneo: posición, próximo partido y acceso al torneo.
- En **Partidos**, los del torneo aparecen junto a los demás con una etiqueta del torneo.
- El equipo sigue pudiendo **desafiar por el ranking normal** cuando quiera.

La **pantalla del torneo** (para todos) tiene:
- Fixture.
- Tabla, una por zona.
- **Llave** en forma de **bracket lindo**, con los cruces y los resultados.
- Estadísticas: goleadores, valla menos vencida, fair play, MVP de cada fecha y equipo de la fecha.
- Equipos.
- Información: reglamento, premios, sponsors y contacto.

Y en la app, una sección **«Torneos»** para descubrir los torneos de tu zona. Decisión (25/11): va en **Mercado**, como cuarta pestaña junto a «Buscan rival».

## 1.7. Avisos

Se avisa cuando:
- se publica el fixture;
- falta un día para el partido;
- se reprograma un partido;
- se carga o se valida un resultado;
- hay una sanción a un jugador o al equipo;
- el equipo pasa a la llave;
- termina el torneo (campeón).

## 1.8. Estadísticas y ranking

- **Tabla, goleadores y demás estadísticas del torneo** se calculan solo con los partidos de ese torneo.
- **Los goles, el MVP y los partidos jugados siempre suman a las estadísticas globales del jugador**, aunque el partido no sume al ranking de equipos. Son partidos reales.
- **El ELO del equipo** se mueve solo en los partidos que suman al ranking. Usa la misma fórmula y el mismo ranking de siempre: por formato, zona y temporada.
- **Sobre la ventaja de jugar un torneo:** el ELO sube por **ganar**, no por jugar más. El equipo que juega un torneo tiene más chances de subir, pero también de bajar. Para que los torneos no se vuelvan una forma de inflar el ranking:
  - solo TorneAR habilita organizadores, y les puede sacar el rol;
  - un admin de TorneAR puede anular cualquier partido;
  - los partidos de torneo quedan fuera de las reglas antiabuso de los desafíos (ver 2.4).
- Al terminar, el campeón recibe una **insignia o trofeo** en el perfil del equipo y en el de cada jugador.

## 1.9. Qué queda fuera de este MVP

- Inscripción paga y cobros.
- Un panel web para el organizador. Todo se hace en la app; si los organizadores lo piden, puede venir después.
- Exportar los datos del torneo a Excel. Va en una etapa siguiente, pero el diseño lo deja posible.
- Transmisiones, fotos y videos de partidos.

---

# PARTE 2 — CÓMO SE CONSTRUYE

## 2.1. Enfoques considerados

| Enfoque | A favor | En contra | ¿Elegido? |
|---|---|---|---|
| **Usar la tabla `matches` de hoy con una referencia al torneo** | El partido aparece solo en Partidos, historial, estadísticas, ELO y avisos. Es lo que pidió Agustín: «una ventana más de competencia». | Hay que excluir los partidos de torneo de los barridos, de las reglas antiabuso y del flujo de desafíos. | **Sí** |
| Tablas de partidos propias del torneo | Aislado: no toca nada de lo de hoy. | Habría que duplicar estadísticas, historial, ELO y avisos para que sumen al ranking. | No |
| Panel web para el organizador (como Timbo) | Armar el torneo en una compu es más cómodo. | No es lo que quiere Agustín, y son dos productos para mantener. | No (quizás después) |

## 2.2. Datos nuevos (propuesta; los nombres finales los decide quien construye)

- `tournament_organizers`: quién está habilitado, quién lo habilitó, cuándo, y si se le revocó el rol.
- `tournaments`: nombre, slug, escudo, descripción, zona, canchas, Instagram o contacto, premios, sponsors (lista de logo y link), estado (`BORRADOR`, `INSCRIPCION`, `EN_CURSO`, `FINALIZADO`, `CANCELADO`) y dueño.
- `tournament_staff`: usuario, torneo y rol (`ORGANIZADOR`, `ADMINISTRADOR`, `ARBITRO`).
- `tournament_divisions`: categoría, formato de juego, formato de competencia y reglas (puntos, desempates, clasificación, tercer puesto, oro y plata, modo de carga de resultados, check-in, si suma al ranking, sanciones automáticas, plantel mínimo y fecha de cierre de altas).
- `tournament_entries`: equipo inscripto en una división, con estado (`SOLICITADO`, `INVITADO`, `ACEPTADO`, `RETIRADO`, `REEMPLAZADO`), zona, cabeza de serie y reemplazo.
- `tournament_stages` y `tournament_rounds`: fases (zonas, liga, llave) y fechas (por ejemplo, «Fecha 3» o «Semifinal»).
- En `matches`: `tournament_id`, `division_id`, `round_id`, posición en la llave y si suma al ranking (`match_type` `RANKING` o `AMISTOSO`).
- `match_cards`: amarillas y rojas por jugador.
- `tournament_sanctions`: a un jugador o a un equipo, de tipo suspensión por N fechas, quita de puntos o expulsión; automática o manual, con motivo y autor.
- **Goles de jugadores que todavía no están en el equipo:** se guardan con un nombre provisorio y se asignan cuando esa persona se suma al equipo. Así «aparece de nuevo» con sus goles.

Las tablas, goleadores y llaves se **calculan** con RPCs a partir de los partidos y las sanciones, no se guardan a mano.

## 2.3. Partidos de torneo dentro del flujo de hoy

- Al publicar, se crean en `CONFIRMADO` con fecha, hora y cancha. Si todavía no tienen fecha, quedan en `PENDIENTE`, sin desafío ni propuesta.
- **No los tocan** los barridos de partidos viejos, el WO automático ni las votaciones de disputa. El WO lo marca el organizador.
- Si el torneo pide check-in, se usa el de siempre, con geocerca.
- **Resultado oficial:** en el modo A lo escribe el staff. En el modo B los capitanes cargan en `match_results` como hoy y el staff valida. Recién al pasar a `FINALIZADO` corren las mismas funciones de hoy (ELO si es `RANKING`, Fair Play y avisos).
- **Corrección:** el staff puede editar un resultado ya oficial. Decisión (25/11): **se revierte el cambio de ELO de ese partido y se vuelve a aplicar con el resultado nuevo.** Hoy esa operación no existe: hay que construirla (guardar el delta aplicado en `elo_history` y restarlo antes de recalcular).

## 2.4. Reglas antiabuso del ranking

Las reglas de los desafíos no aplican a los partidos de torneo, porque un torneo con ida y vuelta y playoffs las rompería sí o sí:
- enfriamiento de 30 días;
- tope de 3 partidos por temporada entre el mismo par;
- un solo partido sin resolver por par;
- un solo desafío activo por par;
- jugadores compartidos.

**Sí aplica** la cancha del catálogo para los partidos que suman al ranking.

La protección pasa a ser otra:
- el organizador lo habilita TorneAR;
- queda registrado quién cargó y quién validó cada resultado;
- un admin puede anular un partido.

Decisión (25/11): los partidos de torneo **no cuentan** para el tope de 3 partidos de ranking por temporada de los desafíos normales entre esos dos equipos.

## 2.5. Permisos y seguridad

- Todo se escribe por RPCs que verifican el rol en ese torneo (RLS más `SECURITY DEFINER`), igual que el resto de la app.
- El organizador no puede cargar los resultados de los partidos de su propio equipo.
- Cada cambio de resultado queda registrado, con quién lo hizo y cuándo.
- Lo que se publica en un torneo (nombre, descripción, sponsors) pasa por el filtro de contenido y se puede denunciar, como el resto de la app. Es un compromiso con Apple.

## 2.6. Orden de construcción (por fases, sin fechas)

1. **Base:** habilitar organizadores (desde la web de administración), crear el torneo con su perfil y divisiones, e inscribir equipos.
2. **Competencia:** fixture automático y manual, carga de resultados en modo A, tabla y estadísticas del torneo, y vista para equipos y jugadores.
3. **Fase final:** llaves para todos los formatos, bracket, penales, oro y plata.
4. **Control:** modo B con validación, check-in, árbitros y administradores, sanciones automáticas y manuales, WO, abandonos y reemplazos.
5. **Ranking y comunidad:** que sume al ranking y al ELO, las insignias de campeón, la sección «Torneos» para descubrir, y todos los avisos.
6. **Después:** exportar a Excel, panel web e inscripción paga.

Cada fase se publica por OTA y se prueba con un torneo de mentira antes de mostrársela a un organizador.

## 2.7. Lo que queda para quien construye

- Las pantallas exactas y la navegación, siguiendo el patrón de pantallas de la app (`profile.tsx`) y la paleta de siempre.
- El algoritmo del fixture automático (método del círculo para la liga; repartir horarios en canchas sin superponer a un mismo equipo).
- El orden exacto de las fases dentro de cada etapa.

---

## CONSIDERACIONES FINALES

El módulo tiene que lograr que el organizador piense tres cosas:

**Manejo todo mi torneo desde el celular, sin depender de nadie.**

**Mis jugadores tienen mucho más que una tabla: estadísticas, ranking y una comunidad.**

**Si algo sale mal, lo puedo corregir.**

---

# PARTE 3 — VERSIÓN 3 (11/12/2026): LO QUE CAMBIA

Aprobado por Agustín el 11/12, después de la charla con La Mano de D10S (01/12) y de D-81. Donde esta parte y las anteriores no coinciden, manda esta.

## 3.1. Un módulo general, con los pedidos de cada organizador como opciones

El módulo es para cualquier organizador. Lo que pide cada uno (empezando por La Mano de D10S) entra como **una opción o una plantilla nueva que después sirve para todos**, nunca como algo hecho a medida. Cada organizador nuevo deja una ficha con su formato y sus pedidos (`mvps/2-en-trabajo/01-torneos/organizadores/<nombre>.md`); si su formato no entra en las plantillas, se suma una.

**Fases encadenables.** Una división es una lista ordenada de fases. Cada fase es `LIGA` (todos contra todos, 1 o 2 ruedas, en uno o más grupos) o `LLAVE` (eliminación). Una llave puede partirse en dos (Oro y Plata) **después de cualquier ronda**, no solo después de los grupos. Plantillas iniciales: Liga · Liga con playoffs · Zonas con llave (incluye el relámpago) · Eliminación directa · Copa de Oro y Plata. Caso real: La Mano de D10S = 2 grupos de 9 → 8vos → ganadores a Oro, perdedores a Plata.

## 3.2. Equipos y jugadores sin cuenta (D-81)

- El organizador puede **crear los equipos de su torneo** (nombre, escudo, categoría) sin que nadie tenga cuenta. Son equipos de verdad de la app, marcados como **«solo torneo»**.
- Carga el **plantel** de cualquier equipo de su torneo: nombre y número, con o sin cuenta. Los jugadores con cuenta de un equipo de la app entran solos.
- Los goles, tarjetas y MVP se cargan **por jugador del plantel**. Los de un jugador con cuenta suman también a sus estadísticas de siempre.
- **Reclamar:** un capitán reclama un equipo «solo torneo» con un código y pasa a ser un equipo normal, con todo lo que sumó. Un jugador que se registra se une a su perfil cargado con sus estadísticas. (Desde la app: etapa 4. Mientras tanto, lo hacemos nosotros a mano.)
- **El DNI no se pide** (la planilla queda para después).

## 3.3. Ranking (puntaje)

En las pantallas **no se dice ELO: se dice «puntaje»**.
- **Los partidos de torneo mueven el puntaje desde la etapa 1**, con la misma fórmula, por formato y temporada. El organizador elige por división si suma, y lo puede cambiar partido por partido.
- **Equipos «solo torneo»:** su puntaje se mueve igual (si no, el rival ganaría puntos de la nada), pero **no aparecen** en el ranking, en las búsquedas, en sugeridos ni en el Mercado, y **no se los puede desafiar**. Cuando un capitán los reclama, aparecen con el puntaje que juntaron.
- **Corrección:** se deshace exactamente lo que ese partido movió (puntaje global y del formato, partidos, victorias, goles) y se vuelve a aplicar con el resultado nuevo. Los partidos posteriores no se recalculan.
- **Fechas ya jugadas:** se cargan con su resultado, suman al puntaje y **no mandan avisos**.
- Las reglas antiabuso de los desafíos no cuentan partidos de torneo (2.4) y un desafío no puede apuntar a un equipo «solo torneo».
- Los partidos que suman necesitan una cancha del catálogo (como hoy).

## 3.4. Que se vea bien en cualquier celular

Requisito de todas las pantallas, con ancho de referencia **360 dp** (Android chico) y **390 dp** (iPhone):
- Pestañas que se deslizan de costado cuando no entran.
- Tabla de posiciones con el equipo fijo a la izquierda y las columnas deslizables; nombres largos con «…».
- Llave (etapa 2) deslizable y con zoom.
- Áreas táctiles de 44 dp o más (el + y − del marcador incluidos); la acción principal abajo, al alcance del pulgar.
- El teclado nunca tapa el campo activo.
- Cargar un resultado no pierde nada si se corta la señal: el formulario queda armado y se reintenta.
- Funciona con la letra del sistema agrandada (hasta 1,3×) sin cortar textos importantes.
- Cada pantalla se revisa con captura a 360 y a 390 antes de darla por terminada.
- Nada nativo: todo sale por OTA.

## 3.5. Escondido detrás de cuentas habilitadas, con cuentas de prueba

- Los torneos solo los ven las cuentas habilitadas (`feature_access`, función `torneos`) hasta que se abra para todos (`app_settings.tournaments_public`).
- **Cuentas de prueba** (aparte de las de Apple): `org.demo@tornear.com` (organizador), `capitan.demo@tornear.com` (capitán de un equipo inscripto), `jugador.demo@tornear.com` (jugador con goles) y `usuario.demo@tornear.com` (sin equipo, descubre el torneo). Tienen cargada la «Copa del Oeste» de las láminas. Sus equipos son «solo torneo»: no aparecen para nadie más.

## 3.6. Etapas (reemplaza 2.6)

1. **Base y liga:** organizadores habilitados; torneo, divisiones y fases; equipos con y sin cuenta y planteles; inscripción por código, invitación y pedido; fixture automático y a mano; fechas ya jugadas; carga central de resultados (goles, tarjetas, MVP, WO); corrección; puntaje; tabla, goleadores y perfil del torneo; «Torneos» en la ficha del equipo, en Partidos y en Mercado; cuentas de prueba.
2. **Llaves:** todas las plantillas, Oro y Plata después de cualquier ronda, bracket, penales y tercer puesto. (La Mano de D10S llega a 8vos a fines de enero.)
3. **Control:** carga de capitanes con validación, árbitros y administradores, sanciones, check-in, bajas y reemplazos.
4. **Comunidad:** reclamar equipos y jugadores desde la app, insignias de campeón y todos los avisos.

Cada etapa sale por OTA y se prueba antes con las cuentas de prueba. Mientras Agustín no lo revise, nada se sube a producción.
