import type { DivisionStandingRow, DivisionScorerRow, DivisionStatRow } from '@/lib/tournaments-api';
import type { TournamentStatus } from '@/lib/schemas/tournament';

export type StandingRow = DivisionStandingRow;
export type ScorerRow = DivisionScorerRow;
export type StatRow = DivisionStatRow;

/** Texto y color de cada estado del torneo (badge de la ficha y de la tarjeta). */
export const TOURNAMENT_STATUS_LABEL: Record<TournamentStatus, { label: string; tone: BadgeTone }> = {
  BORRADOR: { label: 'Borrador', tone: 'muted' },
  INSCRIPCION: { label: 'Inscripción abierta', tone: 'primary' },
  EN_CURSO: { label: 'En curso', tone: 'info' },
  FINALIZADO: { label: 'Finalizado', tone: 'muted' },
  CANCELADO: { label: 'Cancelado', tone: 'danger' },
};

export type BadgeTone = 'primary' | 'info' | 'warning' | 'danger' | 'muted';

export const BADGE_TONE_CLASS: Record<BadgeTone, { box: string; text: string }> = {
  primary: { box: 'bg-brand-primary/15 border-brand-primary/40', text: 'text-brand-primary' },
  info: { box: 'bg-info-secondary/15 border-info-secondary/40', text: 'text-info-secondary' },
  warning: { box: 'bg-warning-tertiary/15 border-warning-tertiary/40', text: 'text-warning-tertiary' },
  danger: { box: 'bg-danger-error/15 border-danger-error/40', text: 'text-danger-error' },
  muted: { box: 'bg-surface-high border-neutral-outline/30', text: 'text-neutral-on-surface-variant' },
};

/** Qué tengo que ver con el torneo, en «Tus torneos» y en la ficha. */
export const TOURNAMENT_LINK_LABEL: Record<'STAFF' | 'JUEGA' | 'SIGUE', { label: string; tone: BadgeTone }> = {
  STAFF: { label: 'Organizás', tone: 'muted' },
  JUEGA: { label: 'Jugás acá', tone: 'muted' },
  SIGUE: { label: 'Siguiendo', tone: 'muted' },
};

/** «FUTBOL_7» → «F7». */
export function shortFormat(format: string | null | undefined): string {
  if (!format) return '';
  const n = format.replace('FUTBOL_', '');
  return /^\d+$/.test(n) ? `F${n}` : format;
}

export const CATEGORY_LABEL: Record<string, string> = {
  HOMBRES: 'Masculino',
  MUJERES: 'Femenino',
  MIXTO: 'Mixto',
};

/** Plantillas de división, para elegir al crear (las mismas que `upsert_tournament_division`). */
export const DIVISION_TEMPLATE_OPTIONS = [
  { value: 'LIGA', label: 'Liga' },
  { value: 'ZONAS_LLAVE', label: 'Zonas y llave' },
  { value: 'LIGA_PLAYOFFS', label: 'Liga y playoffs' },
  { value: 'ELIMINACION', label: 'Eliminación' },
  { value: 'ORO_PLATA', label: 'Oro y Plata' },
] as const;

export const STAFF_ROLE_LABEL: Record<string, string> = {
  ORGANIZADOR: 'Organizador',
  ADMINISTRADOR: 'Administrador',
  ARBITRO: 'Árbitro',
};

/** Insignias de torneo (etapa 4). */
export const HONOR_LABEL: Record<string, { label: string; icon: string; color: string }> = {
  CAMPEON: { label: 'Campeón', icon: 'trophy', color: '#FABD32' },
  SUBCAMPEON: { label: 'Subcampeón', icon: 'medal', color: '#A0AEA3' },
  CAMPEON_PLATA: { label: 'Campeón Copa de Plata', icon: 'trophy-variant', color: '#A0AEA3' },
  GOLEADOR: { label: 'Goleador', icon: 'soccer', color: '#50D675' },
};
