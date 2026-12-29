import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import type { Database } from '@/types/supabase';

/**
 * Cálculos puros del módulo de torneos: fixture, marcador, carga de
 * resultados y mensajes de error. Sin Supabase, para poder testearlos con
 * Vitest (ver `tournament-helpers.test.ts`).
 */

export type DivisionFixtureRow = Database['public']['Functions']['get_division_fixture']['Returns'][number];
export type MatchStatus = Database['public']['Enums']['match_status'];
export type TournamentEventKind = Database['public']['Enums']['tournament_event_kind'];

export interface FixtureRound {
  roundId: string;
  number: number;
  name: string;
  stageName: string;
  matches: DivisionFixtureRow[];
}

/** Fechas de un todos contra todos: con cantidad impar, una fecha más (uno libre). */
export function leagueRoundCount(teamCount: number, legs: 1 | 2): number {
  if (teamCount < 2) return 0;
  const perLeg = teamCount % 2 === 0 ? teamCount - 1 : teamCount;
  return perLeg * legs;
}

/** Partidos de un todos contra todos: n·(n−1)/2 por rueda. */
export function leagueMatchCount(teamCount: number, legs: 1 | 2): number {
  if (teamCount < 2) return 0;
  return ((teamCount * (teamCount - 1)) / 2) * legs;
}

function scheduleKey(value: string | null): number {
  return value ? new Date(value).getTime() : Number.POSITIVE_INFINITY;
}

/** Agrupa el fixture por fecha: fechas por número, partidos por horario (sin horario al final). */
/**
 * Agrupa por fecha. El fixture por zonas guarda una ronda por zona con el mismo número
 * («Fecha 1» de la A y de la B): se muestran juntas como una sola fecha de la fase.
 * En la llave con Oro y Plata cada copa tiene sus rondas: van separadas («Semifinal · Plata»).
 * Las fases van en el orden en que llegan (la base las ordena) y, dentro de cada una, por número.
 * `roundId` queda como el de la primera ronda encontrada (sumar un partido va ahí).
 */
export function groupFixtureByRound(rows: DivisionFixtureRow[]): FixtureRound[] {
  const byRound = new Map<string, FixtureRound & { stageOrder: number }>();
  const stageOrder = new Map<string, number>();
  for (const r of rows) {
    if (!stageOrder.has(r.stage_name)) stageOrder.set(r.stage_name, stageOrder.size);
    const cup = r.stage_kind === 'LLAVE' && (r.group_label === 'ORO' || r.group_label === 'PLATA') ? r.group_label : null;
    const key = `${r.stage_name}|${r.round_number}|${cup ?? ''}`;
    let round = byRound.get(key);
    if (!round) {
      round = {
        roundId: r.round_id,
        number: r.round_number,
        name: cup ? `${r.round_name} · ${cup === 'ORO' ? 'Oro' : 'Plata'}` : r.round_name,
        stageName: r.stage_name,
        matches: [],
        stageOrder: stageOrder.get(r.stage_name) ?? 0,
      };
      byRound.set(key, round);
    }
    round.matches.push(r);
  }
  const rounds = [...byRound.values()].sort(
    (a, b) => a.stageOrder - b.stageOrder || a.number - b.number || a.name.localeCompare(b.name)
  );
  for (const round of rounds) {
    round.matches.sort(
      (a, b) => scheduleKey(a.scheduled_at) - scheduleKey(b.scheduled_at) || a.match_id.localeCompare(b.match_id)
    );
  }
  return rounds.map(({ stageOrder: _order, ...round }) => round);
}

const CLOSED_STATUSES: readonly MatchStatus[] = ['FINALIZADO', 'WO_A', 'WO_B', 'CANCELADO'];

export function isMatchClosed(status: MatchStatus): boolean {
  return CLOSED_STATUSES.includes(status);
}

/** La fecha que se muestra al abrir el fixture: la primera con algo por jugar; si está todo jugado, la última. */
export function currentRoundIndex(rounds: FixtureRound[]): number {
  if (rounds.length === 0) return 0;
  const index = rounds.findIndex((r) => r.matches.some((m) => !isMatchClosed(m.status)));
  return index === -1 ? rounds.length - 1 : index;
}

interface ScoreLike {
  status: MatchStatus;
  goals_a: number | null;
  goals_b: number | null;
  penalties_a?: number | null;
  penalties_b?: number | null;
}

/** «2 – 1», «2 (4) – 2 (3)» con penales, «WO» o «–» si todavía no hay resultado. */
export function formatScore(row: ScoreLike): string {
  if (row.status === 'WO_A' || row.status === 'WO_B') return 'WO';
  if (row.status === 'FINALIZADO' && row.goals_a !== null && row.goals_b !== null) {
    if (row.penalties_a != null && row.penalties_b != null) {
      return `${row.goals_a} (${row.penalties_a}) – ${row.goals_b} (${row.penalties_b})`;
    }
    return `${row.goals_a} – ${row.goals_b}`;
  }
  return '–';
}

export interface ResultForm {
  /** Jugadores que estuvieron en el partido (de los dos equipos). */
  played: string[];
  goals: Record<string, number>;
  yellows: Record<string, number>;
  reds: Record<string, number>;
  mvpId: string | null;
}

export interface TournamentEventInput {
  player_id: string;
  kind: TournamentEventKind;
  quantity: number;
}

/** El arreglo `p_events` de `submit_tournament_result`: omite cantidades en 0. */
export function eventsPayload(form: ResultForm): TournamentEventInput[] {
  const events: TournamentEventInput[] = form.played.map((id) => ({ player_id: id, kind: 'JUGO', quantity: 1 }));
  const counted: [TournamentEventKind, Record<string, number>][] = [
    ['GOL', form.goals],
    ['AMARILLA', form.yellows],
    ['ROJA', form.reds],
  ];
  for (const [kind, map] of counted) {
    for (const [id, quantity] of Object.entries(map)) {
      if (quantity > 0) events.push({ player_id: id, kind, quantity });
    }
  }
  if (form.mvpId) events.push({ player_id: form.mvpId, kind: 'MVP', quantity: 1 });
  return events;
}

/** El formulario de carga a partir de los eventos ya guardados (para corregir). */
export function resultFormFromEvents(events: readonly { player_id: string; kind: TournamentEventKind; quantity: number }[]): ResultForm {
  const form: ResultForm = { played: [], goals: {}, yellows: {}, reds: {}, mvpId: null };
  const maps: Partial<Record<TournamentEventKind, Record<string, number>>> = { GOL: form.goals, AMARILLA: form.yellows, ROJA: form.reds };
  for (const e of events) {
    // Quien tiene un gol, una tarjeta o el MVP estuvo en el partido aunque falte el JUGO.
    if (!form.played.includes(e.player_id)) form.played.push(e.player_id);
    if (e.kind === 'JUGO') continue;
    if (e.kind === 'MVP') form.mvpId = e.player_id;
    else {
      const map = maps[e.kind];
      if (map) map[e.player_id] = (map[e.player_id] ?? 0) + e.quantity;
    }
  }
  return form;
}

/** Goles cargados a jugadores de un equipo: el marcador no puede ser menor. */
export function teamGoalSum(goals: Record<string, number>, playerIds: readonly string[]): number {
  return playerIds.reduce((sum, id) => sum + (goals[id] ?? 0), 0);
}

/** Códigos que levantan las RPC de torneos (migraciones 20261211160000–166000). */
// ── Control (etapa 3) ────────────────────────────────────────────────────

export type CheckinWindow = 'SIN_HORARIO' | 'ANTES' | 'ABIERTO' | 'CERRADO';

/** Igual que tournament_checkin: de 60 minutos antes a 30 después del horario. */
export function checkinWindow(scheduledAt: string | null | undefined, now: Date): CheckinWindow {
  if (!scheduledAt) return 'SIN_HORARIO';
  const at = new Date(scheduledAt).getTime();
  const t = now.getTime();
  if (t < at - 60 * 60_000) return 'ANTES';
  if (t > at + 30 * 60_000) return 'CERRADO';
  return 'ABIERTO';
}

export interface SanctionLike {
  kind: string;
  matches: number | null;
  remaining: number | null;
  points: number | null;
}

export function sanctionText(s: SanctionLike): string {
  if (s.kind === 'PUNTOS') return `Quita de ${s.points ?? 0} ${s.points === 1 ? 'punto' : 'puntos'}`;
  if (s.kind === 'EXPULSION') return 'Expulsado del torneo';
  const n = s.matches ?? 0;
  const base = `Suspendido ${n} ${n === 1 ? 'fecha' : 'fechas'}`;
  return (s.remaining ?? 0) > 0 ? `${base} · le queda ${s.remaining}` : `${base} · cumplida`;
}

// ── Llave ────────────────────────────────────────────────────────────────

export type BracketName = 'PRINCIPAL' | 'ORO' | 'PLATA';

/** En la llave un empate sin WO se define por penales. */
export function needsPenalties(stageKind: string | null | undefined, goalsA: number, goalsB: number, wo: 'A' | 'B' | null | undefined): boolean {
  return stageKind === 'LLAVE' && !wo && goalsA === goalsB;
}

/** Intercambia dos casilleros de la propuesta (devuelve una copia). */
export function swapBracketSlots<T>(slots: readonly T[], i: number, j: number): T[] {
  const next = [...slots];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Igual que `bracket_round_name` en la base: el nombre de una ronda con N partidos. */
export function bracketRoundName(matches: number): string {
  if (matches === 1) return 'Final';
  if (matches === 2) return 'Semifinal';
  if (matches === 4) return 'Cuartos';
  if (matches === 8) return 'Octavos';
  return `${matches * 2}avos`;
}

export function bracketLabel(bracket: BracketName): string {
  if (bracket === 'ORO') return 'Copa de Oro';
  if (bracket === 'PLATA') return 'Copa de Plata';
  return 'Llave';
}

type Cut = { qualify_per_group: number | null; plata_per_group?: number | null } | undefined;

/** Con la Plata desde la tabla, a qué copa va cada puesto. Null si las copas no salen de la tabla. */
export function cupForPosition(position: number, qualify: number | null, plata: number | null): 'ORO' | 'PLATA' | null {
  if (!qualify || !plata) return null;
  if (position <= qualify) return 'ORO';
  return position <= qualify + plata ? 'PLATA' : null;
}

/** El último puesto de la tabla que lleva a la llave, contando las dos copas. */
export const lastQualifyingPosition = (league: Cut): number | null =>
  league?.qualify_per_group == null ? null : league.qualify_per_group + (league.plata_per_group ?? 0);

/** «Del 5.º al 8.º», o «El 5.º» si es uno solo. */
export const positionRange = (from: number, count: number) => (count === 1 ? `El ${from}.º` : `Del ${from}.º al ${from + count - 1}.º`);

export const CUP_COLOR = { ORO: '#E9B949', PLATA: '#B9C6CF' } as const;

export const TOURNAMENT_ERROR_MESSAGES: Record<string, string> = {
  ALREADY_ENTERED: 'Ese equipo ya está anotado en esta división.',
  ALREADY_STAFF: 'Esa persona ya está en el equipo de trabajo.',
  AUTO_SANCTION: 'Las sanciones automáticas no se borran: cambiá sus fechas o corregí las tarjetas del partido.',
  TEAM_HAS_OWNER: 'Ese equipo ya está en TorneAR: lo edita su capitán.',
  INVALID_SHIELD: 'Elegí un escudo de TorneAR o subí una foto.',
  INVALID_NAME: 'El nombre tiene que tener entre 2 y 40 letras.',
  INVALID_DOCUMENT: 'El DNI tiene que tener entre 6 y 9 números.',
  DOCUMENT_MAYBE_MINOR: 'Ese DNI puede ser de un menor de 18: no se carga. Dejalo vacío.',
  DOCUMENTS_DISABLED: 'Este torneo no usa DNI.',
  INVALID_CLAIM_CODE:
    'No encontramos un equipo con ese código. Se usa una sola vez: si ya reclamaste tu equipo, está en Inicio, en «Mis equipos». Si no, revisalo con el organizador.',
  ALREADY_LINKED: 'Ese jugador ya está unido a una cuenta.',
  ALREADY_IN_TEAM: 'Ya figurás en el plantel de este equipo con otro nombre.',
  CLAIM_PENDING: 'Ya pediste ser otro jugador de este equipo: esperá la respuesta.',
  CLAIM_NOT_FOUND: 'Ese pedido ya se resolvió.',
  ALREADY_LIVE: 'El partido ya está en vivo.',
  NOT_LIVE: 'El partido no está en vivo.',
  TEAMS_MISSING: 'Faltan los equipos del partido.',
  NOT_AUTHENTICATED: 'Iniciá sesión de nuevo.',
  NOT_AUTO_SANCTION: 'Solo se ajustan las fechas de las sanciones automáticas.',
  INVALID_MATCHES: 'Elegí una cantidad de fechas válida.',
  SANCTION_NOT_FOUND: 'Esa sanción ya no existe.',
  BOTH_TEAMS: 'Sos capitán de los dos equipos: este resultado lo tiene que cargar el organizador.',
  CANNOT_REMOVE_OWNER: 'Al organizador no se lo puede sacar del torneo.',
  CAPTAINS_DISABLED: 'En este torneo los resultados los carga el organizador.',
  CHECKIN_DISABLED: 'Este torneo no usa check-in.',
  CHECKIN_WINDOW: 'El check-in se hace desde 1 hora antes hasta 30 minutos después del horario del partido.',
  INVALID_ROLE: 'Elegí administrador o árbitro.',
  LOCATION_REQUIRED: 'Necesitamos tu ubicación para el check-in.',
  NOT_TEAM_ADMIN: 'Solo el capitán, el subcapitán o el DT puede hacer el check-in.',
  PLAYER_NOT_FOUND: 'No encontramos ese jugador en la división.',
  PLAYER_NOT_IN_TEAM: 'Solo podés cargar goles y tarjetas de jugadores de tu equipo.',
  PROPOSAL_NOT_FOUND: 'Esa carga ya no está: actualizá la pantalla.',
  REPLACEMENT_HAS_MATCHES: 'El equipo de reemplazo ya tiene partidos en esta división.',
  REPLACEMENT_INVALID: 'Elegí un equipo anotado en esta división para reemplazarlo.',
  REPLACEMENT_REQUIRED: 'Elegí el equipo que lo reemplaza.',
  TOO_FAR: 'Estás lejos de la cancha: el check-in se hace desde la cancha.',
  USER_NOT_FOUND: 'No encontramos un usuario con ese nombre.',
  BRACKET_HAS_RESULTS: 'La llave ya tiene resultados cargados: no se puede volver a armar.',
  BRACKET_MATCH: 'Los partidos de la llave no se borran sueltos: si hay que rehacerla, volvé a armar la llave.',
  BRACKET_LOCKED: 'El partido siguiente de la llave ya se jugó: corregí primero ese resultado.',
  ALREADY_FINISHED: 'Ese partido ya tiene resultado. Si hay que cambiarlo, usá «Corregir».',
  CATEGORY_MISMATCH: 'El equipo no es de la categoría de esta división.',
  DIVISION_NOT_FOUND: 'No encontramos esa división.',
  ENTRY_NOT_FOUND: 'No encontramos esa inscripción.',
  ENTRY_NOT_PENDING: 'Esa inscripción ya se respondió.',
  DUPLICATE_TEAM: 'Un equipo aparece dos veces en la llave.',
  FIXTURE_HAS_RESULTS: 'El fixture ya tiene resultados cargados: no se puede volver a generar.',
  GOALS_MISMATCH: 'Los goles de los jugadores suman más que el resultado.',
  INVALID_LEGS: 'Elegí una o dos ruedas.',
  INVALID_MINUTES: 'La duración del partido tiene que estar entre 20 y 240 minutos.',
  INVALID_BRACKET_SIZE: 'La llave tiene que ser de 2, 4, 8, 16 o 32 lugares.',
  INVALID_SPLIT_ROUND: 'Elegí una ronda anterior a la final para partir en Oro y Plata.',
  INVALID_COLOR: 'Elegí un color de la lista o uno propio.',
  INVALID_CODE: 'Ese código no corresponde a ningún torneo.',
  INVALID_SCORE: 'El resultado no es válido.',
  INVALID_TRANSITION: 'El torneo no puede pasar a ese estado.',
  INVALID_ZONE: 'Elegí una zona de la lista.',
  MATCH_CANCELLED: 'Ese partido está anulado.',
  MATCH_HAS_RESULT: 'Ese partido ya tiene resultado.',
  MATCH_NOT_FOUND: 'No encontramos ese partido.',
  MATCH_NOT_STARTED: 'El resultado se carga cuando empieza el partido.',
  NOT_ALLOWED: 'Este torneo no está disponible.',
  FOLLOW_NOT_AVAILABLE: 'Este torneo ya terminó: no se puede seguir.',
  NOT_CAPTAIN: 'Solo el capitán puede hacer esto.',
  NOT_ENOUGH_TEAMS: 'Hacen falta al menos 2 equipos por zona para armar el fixture.',
  NOT_FINISHED: 'Ese partido todavía no tiene resultado.',
  NOT_ORGANIZER: 'Tu cuenta todavía no está habilitada para organizar torneos.',
  NOT_STAFF: 'No tenés permiso para administrar este torneo.',
  NO_WEEKDAYS: 'Elegí al menos un día de la semana.',
  ONE_MVP: 'Elegí un solo jugador del partido.',
  OWN_TEAM_MATCH: 'No podés cargar resultados de un partido de tu propio equipo.',
  PENALTIES_REQUIRED: 'En la llave un empate se define por penales: cargá los penales de cada equipo (no pueden empatar).',
  PLATA_REQUIRED: 'No quedan equipos en la tabla para la Copa de Plata: bajá los que clasifican a la Oro.',
  PLAYER_NAME_LOCKED: 'Ese jugador ya tiene cuenta o partidos: su nombre no se cambia. Si es otra persona, agregala aparte.',
  ROSTER_CLOSED: 'El plantel está cerrado. Si necesitás un cambio, hablá con el organizador.',
  ROSTER_FULL: 'El plantel ya llegó al máximo de jugadores. Dá de baja a uno para sumar a otro.',
  NOT_TEAM_MEMBER: 'Esa persona ya no está en tu equipo.',
  ALREADY_IN_ROSTER: 'Ese jugador ya está en el plantel.',
  PLAYER_NOT_IN_MATCH: 'Uno de los jugadores no es de los equipos del partido.',
  QUALIFY_NOT_SET: 'Definí cuántos equipos clasifican por zona antes de armar la llave.',
  SAME_TEAM: 'Un equipo no puede jugar contra sí mismo.',
  SPLIT_NEEDS_FULL_BRACKET: 'Para partir en Oro y Plata la llave tiene que estar completa (sin pases directos).',
  STAGE_NOT_FINISHED: 'Todavía hay partidos de la fase anterior sin resultado.',
  STAGE_NOT_FOUND: 'No encontramos esa fase.',
  STAGE_NOT_LEAGUE: 'Esta fase no es de liga.',
  TEAM_NOT_IN_DIVISION: 'El equipo no está anotado en esta división.',
  TIE_CHANGED: 'La tabla cambió y ese empate ya no es el mismo. Actualizá y volvé a elegir.',
  TOURNAMENT_CANCELLED: 'El torneo está cancelado: sus partidos ya no se pueden cambiar.',
  VENUE_REQUIRED: 'Elegí al menos una cancha.',
};

function errorText(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return '';
}

export function getTournamentErrorMessage(error: unknown, fallback?: string): string {
  const text = errorText(error);
  const code = Object.keys(TOURNAMENT_ERROR_MESSAGES).find((c) => new RegExp(`\\b${c}\\b`).test(text));
  return code ? TOURNAMENT_ERROR_MESSAGES[code] : getGenericSupabaseErrorMessage(error, fallback);
}

/** Aviso para quien pone un código de reclamo que ya se usó. */
export function usedClaimCodeAlert(used: { team_name: string; is_member: boolean }): { title: string; message: string } {
  return used.is_member
    ? {
        title: 'Ese equipo ya es tuyo',
        message: `Ya estás en ${used.team_name}. El código se usa una sola vez: no hace falta volver a ponerlo.`,
      }
    : {
        title: 'Ese código ya se usó',
        message: `${used.team_name} ya tiene capitán en TorneAR. Pedile que te pase el link para sumarte al equipo.`,
      };
}

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** «Sábado 12/12», en la hora del teléfono. */
export function formatMatchDay(iso: string | null): string {
  if (!iso) return 'Sin fecha';
  const d = new Date(iso);
  return `${DAY_NAMES[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}

/** «14:05», en la hora del teléfono. */
/** Número de camiseta de 0 a 999; null si está vacío o no sirve. */
export function parseShirtNumber(value: string): number | null {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 && n <= 999 ? n : null;
}

/** DNI solo con números; '' si está vacío, null si está mal. Mismo criterio que `set_tournament_player_document`. */
export function parseDocument(value: string): string | null {
  if (value.trim() === '') return '';
  const digits = value.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 9 ? digits : null;
}

/**
 * Código de error del DNI, o null si está bien o vacío. De 48,5 a 89,9 millones
 * puede ser un menor (D-86). Mismo criterio que `set_tournament_player_document`.
 */
export function documentErrorCode(value: string): 'INVALID_DOCUMENT' | 'DOCUMENT_MAYBE_MINOR' | null {
  const digits = parseDocument(value);
  if (digits === null) return 'INVALID_DOCUMENT';
  const n = Number(digits);
  return n >= 48_500_000 && n <= 89_999_999 ? 'DOCUMENT_MAYBE_MINOR' : null;
}

export function formatMatchTime(iso: string | null): string {
  if (!iso) return 'A conf.';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

type DivisionEntry = Database['public']['Functions']['get_division_entries']['Returns'][number];

export interface OrganizerSummary {
  /** Partidos que ya se jugaron (por horario) y no tienen resultado. */
  toLoad: DivisionFixtureRow[];
  /** Pedidos de inscripción por responder. */
  requests: DivisionEntry[];
  /** Equipos aceptados que no llegan al plantel mínimo. */
  shortRosters: DivisionEntry[];
  /** Los próximos 3 partidos por jugar. */
  upcoming: DivisionFixtureRow[];
}

/** Lo urgente del panel del organizador (lámina 6, «Resumen»). */
export function organizerSummary(
  rows: DivisionFixtureRow[],
  entries: DivisionEntry[],
  minRoster: number | null,
  now: Date
): OrganizerSummary {
  const t = now.getTime();
  const open = rows.filter((m) => !isMatchClosed(m.status) && m.scheduled_at);
  const byTime = (a: DivisionFixtureRow, b: DivisionFixtureRow) => scheduleKey(a.scheduled_at) - scheduleKey(b.scheduled_at);
  return {
    toLoad: open.filter((m) => scheduleKey(m.scheduled_at) <= t).sort(byTime),
    requests: entries.filter((e) => e.status === 'SOLICITADO'),
    shortRosters: minRoster ? entries.filter((e) => e.status === 'ACEPTADO' && e.player_count < minRoster) : [],
    upcoming: open.filter((m) => scheduleKey(m.scheduled_at) > t).sort(byTime).slice(0, 3),
  };
}

/**
 * Vista previa del fixture automático: las fechas las marca la zona más
 * grande (igual que `generate_league_fixture`) y los partidos son la suma de
 * cada zona. Solo cuentan los equipos aceptados.
 */
export function fixturePreview(
  entries: { group_label: string | null; status: string }[],
  legs: 1 | 2
): { rounds: number; matches: number; teams: number } {
  const sizes = new Map<string, number>();
  for (const e of entries) {
    if (e.status !== 'ACEPTADO') continue;
    const key = e.group_label ?? '';
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  let rounds = 0;
  let matches = 0;
  let teams = 0;
  for (const n of sizes.values()) {
    rounds = Math.max(rounds, leagueRoundCount(n, legs));
    matches += leagueMatchCount(n, legs);
    teams += n;
  }
  return { rounds, matches, teams };
}

/** El día de `date` con la hora de `time`, como ISO (hora del teléfono). */
export function combineDateAndTime(date: Date, time: Date): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.getHours(), time.getMinutes());
  return d.toISOString();
}

/** Buscar › Torneos: los míos arriba y el resto abajo, sin cambiar el orden. Sin ninguno mío, una lista sin títulos. */
export function splitMyTournaments<T extends { id: string }>(rows: T[], links: Record<string, unknown>): { title: string; data: T[] }[] {
  const mine = rows.filter((r) => links[r.id]);
  const rest = rows.filter((r) => !links[r.id]);
  if (mine.length === 0) return rest.length > 0 ? [{ title: '', data: rest }] : [];
  return [{ title: 'Tus torneos', data: mine }, ...(rest.length > 0 ? [{ title: 'Más torneos', data: rest }] : [])];
}

// ── Avisos al organizador ───────────────────────────────────────────────
interface TieRow {
  group_label: string | null;
  position: number;
  team_id: string;
  team_name: string;
  shield_url: string | null;
  tie_from: number | null;
  tie_resolved: boolean;
}

/** Equipos iguales en todos los criterios, con el puesto desde el que empatan. */
export interface TableTie {
  zone: string | null;
  from: number;
  resolved: boolean;
  teams: { team_id: string; team_name: string; shield_url: string | null }[];
}

export function tableTies(rows: TieRow[]): TableTie[] {
  const ties = new Map<string, TableTie>();
  for (const r of [...rows].sort((a, b) => a.position - b.position)) {
    if (r.tie_from == null) continue;
    const zone = r.group_label ?? null;
    const key = `${zone ?? ''}|${r.tie_from}`;
    const tie = ties.get(key) ?? { zone, from: r.tie_from, resolved: r.tie_resolved, teams: [] };
    tie.teams.push({ team_id: r.team_id, team_name: r.team_name, shield_url: r.shield_url });
    ties.set(key, tie);
  }
  return [...ties.values()].sort((a, b) => (a.zone ?? '').localeCompare(b.zone ?? '') || a.from - b.from);
}

/** Los empates que deciden algo: quién clasifica o, sin corte, los dos primeros puestos. */
export function tiesThatMatter(ties: TableTie[], qualify: number | null): TableTie[] {
  return ties.filter((t) => t.from <= (qualify ?? 2));
}

/** Clave para volver a montar el editor cuando cambian los empatados. */
export const tieKey = (t: TableTie) => `${t.zone ?? ''}-${t.from}-${t.teams.map((x) => x.team_id).sort().join()}`;

export const tieTitle = (t: TableTie) =>
  `Empate sin definir en el ${t.from}.º puesto${t.zone ? ` de la Zona ${t.zone}` : ''}`;

/** El último se completa solo. Null si todavía falta elegir. */
export function completeTieOrder(teamIds: string[], picked: string[]): string[] | null {
  const rest = teamIds.filter((id) => !picked.includes(id));
  return rest.length > 1 ? null : [...picked, ...rest];
}

/** Qué queda sin definir si el torneo se termina ahora. Null si está todo. */
export function closeCheckWarning(c: { pending_matches: number; brackets_missing: number; undefined_ties: number }): string | null {
  const parts: string[] = [];
  if (c.pending_matches > 0) parts.push(c.pending_matches === 1 ? 'Falta 1 partido por jugar o cargar.' : `Faltan ${c.pending_matches} partidos por jugar o cargar.`);
  if (c.brackets_missing > 0) parts.push(c.brackets_missing === 1 ? 'La llave no está armada.' : `Hay ${c.brackets_missing} llaves sin armar.`);
  if (c.undefined_ties > 0) parts.push(c.undefined_ties === 1 ? 'Hay un empate sin definir en los primeros puestos.' : `Hay ${c.undefined_ties} empates sin definir en los primeros puestos.`);
  return parts.length > 0 ? parts.join(' ') : null;
}
