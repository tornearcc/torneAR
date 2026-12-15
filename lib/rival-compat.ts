import type { RivalPost } from '@/lib/rival-posts-api';
import { filterRivalPostsByDay, type MatchTypePref, type TeamFormat, type TimeSlot } from '@/lib/rival-posts-utils';

/**
 * Buscar › Rival (rediseño de Juani, 14/12): compatibilidad, orden y filtros.
 * Lógica pura, sobre las publicaciones que ya devuelve `get_rival_posts`.
 */

type CompatPost = Pick<
  RivalPost,
  'format' | 'days' | 'timeSlots' | 'matchDate' | 'matchTime' | 'matchTypePref' | 'distanceKm' | 'eloRating'
>;

/** Pesos de Juani; suman 100. La modalidad distinta descarta, no resta. */
const WEIGHTS = { format: 30, days: 25, distance: 20, slots: 15, type: 5, level: 5 } as const;
/** Hasta acá la distancia suma todo; desde `MAX_KM`, nada. */
const NEAR_KM = 3;
const MAX_KM = 30;
const MAX_RATING_GAP = 400;

const ALL_SLOTS: TimeSlot[] = ['MANANA', 'TARDE', 'NOCHE'];

function weekDay(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** Franjas en las que puede. Sin franjas cargadas es «a cualquier hora». */
export function postSlots(post: Pick<RivalPost, 'timeSlots' | 'matchDate' | 'matchTime'>): TimeSlot[] {
  if (post.matchDate && post.matchTime) {
    const hour = Number(post.matchTime.slice(0, 2));
    return [hour < 13 ? 'MANANA' : hour < 19 ? 'TARDE' : 'NOCHE'];
  }
  return post.timeSlots.length > 0 ? post.timeSlots : ALL_SLOTS;
}

/** Qué parte de los días coincide, de 0 a 1, sobre el que tiene menos días. */
function daysOverlap(a: CompatPost, b: CompatPost): number {
  if (a.matchDate && b.matchDate) return a.matchDate === b.matchDate ? 1 : 0;
  const daysOf = (p: CompatPost) => (p.matchDate ? [weekDay(p.matchDate)] : p.days);
  const daysA = daysOf(a);
  const daysB = daysOf(b);
  const smallest = Math.min(daysA.length, daysB.length);
  if (smallest === 0) return 0;
  return daysA.filter((day) => daysB.includes(day)).length / smallest;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * % de compatibilidad entre mi publicación y otra. `null` si no hay con qué
 * calcularlo en serio: modalidad distinta, o sin distancia entre las zonas.
 */
export function compatibility(mine: CompatPost, other: CompatPost): number | null {
  if (mine.format !== other.format || other.distanceKm === null) return null;

  const days = daysOverlap(mine, other);
  // El horario solo sirve si hay un día en común.
  const slots = days > 0 && postSlots(mine).some((s) => postSlots(other).includes(s)) ? 1 : 0;
  const distance = clamp01(1 - (other.distanceKm - NEAR_KM) / (MAX_KM - NEAR_KM));
  const type =
    mine.matchTypePref === 'AMBOS' || other.matchTypePref === 'AMBOS' || mine.matchTypePref === other.matchTypePref ? 1 : 0;
  const level = clamp01(1 - Math.abs(mine.eloRating - other.eloRating) / MAX_RATING_GAP);

  return Math.round(
    WEIGHTS.format +
      WEIGHTS.days * days +
      WEIGHTS.distance * distance +
      WEIGHTS.slots * slots +
      WEIGHTS.type * type +
      WEIGHTS.level * level,
  );
}

// ─── Filtros ──────────────────────────────────────────────────────────────────

export interface RivalFilters {
  format: TeamFormat | null;
  slots: TimeSlot[];
  matchType: Exclude<MatchTypePref, 'AMBOS'> | null;
  withVenue: boolean;
  similarLevel: boolean;
}

export const NO_RIVAL_FILTERS: RivalFilters = {
  format: null,
  slots: [],
  matchType: null,
  withVenue: false,
  similarLevel: false,
};

/** «Nivel parecido»: el mismo margen que «Rivales ideales» del Ranking. */
const SIMILAR_LEVEL_GAP = 200;

export function hasRivalFilters(f: RivalFilters): boolean {
  return f.format !== null || f.slots.length > 0 || f.matchType !== null || f.withVenue || f.similarLevel;
}

export function applyRivalFilters(
  posts: RivalPost[],
  filters: RivalFilters,
  dayNames: string[],
  myRating: number | null,
): RivalPost[] {
  return filterRivalPostsByDay(posts, dayNames).filter(
    (p) =>
      (filters.format === null || p.format === filters.format) &&
      (filters.slots.length === 0 || postSlots(p).some((s) => filters.slots.includes(s))) &&
      (filters.matchType === null || p.matchTypePref === 'AMBOS' || p.matchTypePref === filters.matchType) &&
      (!filters.withVenue || p.venueName !== null) &&
      (!filters.similarLevel || myRating === null || Math.abs(p.eloRating - myRating) <= SIMILAR_LEVEL_GAP),
  );
}

// ─── Orden ────────────────────────────────────────────────────────────────────

export type RivalSortMode = 'COMPAT' | 'DISTANCE' | 'NAME';

export interface RankedRivalPost {
  post: RivalPost;
  compat: number | null;
}

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function byDistance(a: RankedRivalPost, b: RankedRivalPost): number {
  // Sin distancia, al final. 1e9 y no Infinity: Infinity − Infinity es NaN.
  return (a.post.distanceKm ?? 1e9) - (b.post.distanceKm ?? 1e9);
}

/**
 * La lista según el botón elegido. En Compatibilidad, con publicación propia,
 * salen solo los de tu modalidad; `hidden` dice cuántos quedaron afuera. Sin
 * publicación propia no hay con qué comparar: va por distancia y sin %.
 */
export function rankRivalPosts(
  posts: RivalPost[],
  mine: RivalPost | null,
  mode: RivalSortMode,
  query = '',
): { items: RankedRivalPost[]; hidden: number } {
  const ranked = posts.map((post) => ({ post, compat: mine ? compatibility(mine, post) : null }));

  if (mode === 'NAME') {
    const wanted = normalize(query);
    return { items: ranked.filter((r) => normalize(r.post.teamName).includes(wanted)).sort(byDistance), hidden: 0 };
  }
  if (mode === 'DISTANCE' || !mine) return { items: ranked.sort(byDistance), hidden: 0 };

  const items = ranked
    .filter((r) => r.post.format === mine.format)
    .sort((a, b) => (b.compat ?? -1) - (a.compat ?? -1) || byDistance(a, b));
  return { items, hidden: ranked.length - items.length };
}

// ─── Textos de la publicación ─────────────────────────────────────────────────

const DAY_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const SLOT_LABEL: Record<TimeSlot, string> = { MANANA: 'mañana', TARDE: 'tarde', NOCHE: 'noche' };

function joinList(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** «Sáb y dom», «Todos los días», «Sáb 20/12». */
export function daysLabel(post: Pick<RivalPost, 'days' | 'matchDate'>): string {
  if (post.matchDate) {
    const [, m, d] = post.matchDate.split('-');
    return capitalize(`${DAY_SHORT[weekDay(post.matchDate)]} ${d}/${m}`);
  }
  if (post.days.length === 7) return 'Todos los días';
  return capitalize(joinList([1, 2, 3, 4, 5, 6, 0].filter((d) => post.days.includes(d)).map((d) => DAY_SHORT[d])));
}

/** «Tarde y noche», «21:30», «Cualquier horario». */
export function slotsLabel(post: Pick<RivalPost, 'timeSlots' | 'matchDate' | 'matchTime'>): string {
  if (post.matchDate && post.matchTime) return post.matchTime.slice(0, 5);
  if (post.timeSlots.length === 0 || post.timeSlots.length === 3) return 'Cualquier horario';
  return capitalize(joinList(ALL_SLOTS.filter((s) => post.timeSlots.includes(s)).map((s) => SLOT_LABEL[s])));
}
