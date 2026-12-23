/**
 * Miembros del plantel que hacen falta para CONFIRMAR un partido (D-60).
 *
 * Los invitados sólo pueden sumarse con el partido ya confirmado, así que al
 * confirmar se le deja a cada plantel `guestSlots` lugares para completar con
 * ellos (`app_settings.confirm_guest_slots`). Es la misma cuenta que hace
 * `confirm_match_proposal` (20260929010000): nunca menos de 1 miembro, y un
 * cupo negativo o inválido cuenta como 0.
 */
export function membersNeededToConfirm(minPlayersToStart: number, guestSlots: number): number {
  const slots = Number.isFinite(guestSlots) ? Math.max(Math.trunc(guestSlots), 0) : 0;
  return Math.max(minPlayersToStart - slots, 1);
}

type TeamFormat = 'FUTBOL_5' | 'FUTBOL_6' | 'FUTBOL_7' | 'FUTBOL_8' | 'FUTBOL_9' | 'FUTBOL_11';

/**
 * Miembros para confirmar por formato con las reglas de producción al 10/12
 * (`format_rules.min_players_to_start` − 1 invitado). Respaldo cuando no se
 * pueden leer las reglas: nunca se inventa un número fuera de estos.
 */
export const DEFAULT_MEMBERS_TO_CONFIRM: Record<TeamFormat, number> = {
  FUTBOL_5: 3, FUTBOL_6: 4, FUTBOL_7: 5, FUTBOL_8: 5, FUTBOL_9: 6, FUTBOL_11: 6,
};

/** Lo que hace falta de `SquadReadiness` para armar los textos. */
interface SquadCount {
  memberCount: number;
  minRequired: number;
  format: TeamFormat;
}

const plural = (n: number) => (n === 1 ? '1 jugador' : `${n} jugadores`);
const formatShort = (f: TeamFormat) => f.replace('FUTBOL_', 'F');

/** Miembros que le faltan al plantel para poder confirmar un partido (0 si alcanza). */
export function missingToConfirm(squad: SquadCount): number {
  return Math.max(squad.minRequired - squad.memberCount, 0);
}

/** Cuántos son los rivales, antes de desafiarlos (P3-62). Informa, no bloquea. */
export function rivalSquadNote(squad: SquadCount): string {
  const tiene = `El rival tiene ${plural(squad.memberCount)}`;
  return missingToConfirm(squad) === 0
    ? `${tiene} en el plantel.`
    : `${tiene} y para ${formatShort(squad.format)} necesita al menos ${squad.minRequired}: hasta que sume gente no se puede confirmar el partido.`;
}

/** Lo que le falta al equipo propio cuando se acepta un desafío; null si alcanza (P3-62). */
export function missingPlayersNote(squad: SquadCount): string | null {
  const faltan = missingToConfirm(squad);
  if (faltan === 0) return null;
  return `Te ${faltan === 1 ? 'falta' : 'faltan'} ${plural(faltan)} para poder confirmarlo: hoy tenés ${squad.memberCount} y para ${formatShort(squad.format)} necesitás al menos ${squad.minRequired}.`;
}

/** Tabla «formato → miembros para poder jugar» a partir de `format_rules` y el cupo de invitados. */
export function buildMembersToConfirm(
  rules: { format: TeamFormat; min_players_to_start: number }[],
  guestSlots: number,
): Record<TeamFormat, number> {
  const out = { ...DEFAULT_MEMBERS_TO_CONFIRM };
  for (const r of rules) out[r.format] = membersNeededToConfirm(r.min_players_to_start, guestSlots);
  return out;
}
