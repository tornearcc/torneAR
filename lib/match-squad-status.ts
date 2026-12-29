import { supabase } from '@/lib/supabase';
import { fetchMembersToConfirm } from '@/lib/squad-requirements';
import type { Database } from '@/types/supabase';

type TeamFormat = Database['public']['Enums']['team_format'];
type MatchType = Database['public']['Enums']['match_type'];

/**
 * Embudo 10/12: de los 31 partidos pendientes, ninguno tenía a los dos equipos
 * con el plantel mínimo para confirmar, y la app recién lo decía al tocar
 * «Aceptar». Esto lo calcula antes, para avisarlo arriba del partido.
 */
export interface SquadSide {
  teamId: string;
  teamName: string;
  members: number;
}

export interface SquadShortfall extends SquadSide {
  missing: number;
}

export interface MatchSquadStatus {
  needed: number;
  mine: SquadShortfall;
  rival: SquadShortfall;
}

export function squadShortfalls(mine: SquadSide, rival: SquadSide, needed: number): MatchSquadStatus {
  const side = (s: SquadSide): SquadShortfall => ({ ...s, missing: Math.max(needed - s.members, 0) });
  return { needed, mine: side(mine), rival: side(rival) };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const short = (format: TeamFormat) => format.replace('FUTBOL_', 'F');

/**
 * Con qué reglas se confirma: un amistoso no pide plantel mínimo (P3-64), y una
 * propuesta AMISTOSO sobre un partido de ranking lo pasa a amistoso al aceptarla.
 * Misma cuenta que `confirm_match_proposal`.
 */
export function effectiveMatchType(matchType: MatchType, proposalType?: MatchType | null): MatchType {
  return matchType === 'AMISTOSO' ? 'AMISTOSO' : proposalType ?? matchType;
}

/** Aviso al proponer por el ranking cuando algún plantel no llega; `null` si alcanza. */
export function rankingShortNotice(status: MatchSquadStatus, format: TeamFormat): string | null {
  const falta = (s: SquadShortfall, quien: string) =>
    `${quien} le ${s.missing === 1 ? 'falta' : 'faltan'} ${plural(s.missing, 'jugador', 'jugadores')}`;
  const parts = [
    status.mine.missing > 0 ? falta(status.mine, 'a tu equipo') : null,
    status.rival.missing > 0 ? falta(status.rival, `a ${status.rival.teamName}`) : null,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return `Por el ranking, un ${short(format)} se confirma con ${status.needed} en cada plantel: ${parts.join(' y ')}.`;
}

/** Por qué no se puede aceptar todavía una propuesta, o `null` si se puede. Lo propio va primero. */
export function proposalBlockedReason(status: MatchSquadStatus, format: TeamFormat): string | null {
  const { mine, rival, needed } = status;
  if (mine.missing > 0) {
    return `Para aceptar, a tu equipo le ${mine.missing === 1 ? 'falta' : 'faltan'} ${plural(mine.missing, 'jugador', 'jugadores')}: un ${short(format)} se confirma con ${needed} en el plantel.`;
  }
  if (rival.missing > 0) {
    return `${rival.teamName} todavía tiene ${rival.members} en el plantel: un ${short(format)} se confirma con ${needed}. Hasta que sume ${rival.missing}, no se puede aceptar.`;
  }
  return null;
}

/**
 * Plantel de los dos equipos de un partido frente al mínimo del formato. El
 * formato es el de la propuesta activa o, sin ella, el del partido. Ante un
 * error devuelve `null`: el aviso se omite y decide el servidor al confirmar.
 */
export async function fetchMatchSquadStatus(
  mine: { id: string; name: string },
  rival: { id: string; name: string },
  format: TeamFormat,
): Promise<MatchSquadStatus | null> {
  const [{ data, error }, toPlay] = await Promise.all([
    supabase.from('team_members').select('team_id').in('team_id', [mine.id, rival.id]),
    fetchMembersToConfirm(),
  ]);
  if (error || !data) return null;
  const count = (id: string) => data.filter((r) => r.team_id === id).length;
  return squadShortfalls(
    { teamId: mine.id, teamName: mine.name, members: count(mine.id) },
    { teamId: rival.id, teamName: rival.name, members: count(rival.id) },
    toPlay[format],
  );
}

/** Código de invitación de un equipo, para el botón «Invitar» del aviso. */
export async function fetchTeamInviteCode(teamId: string): Promise<string | null> {
  const { data, error } = await supabase.from('teams').select('invite_code').eq('id', teamId).maybeSingle();
  if (error || !data) return null;
  return data.invite_code;
}
