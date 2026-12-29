import { supabase } from '@/lib/supabase';
import { Logger } from '@/lib/logger';

/** Hace cuánto abrió la app el capitán o subcapitán. Nunca viaja la fecha ni quién (P3-73). */
export type TeamActivity = 'HOY' | 'SEMANA' | 'INACTIVO';

export function parseTeamActivity(value: unknown): TeamActivity | null {
  return value === 'HOY' || value === 'SEMANA' || value === 'INACTIVO' ? value : null;
}

/** Texto de la lista. Al inactivo no se lo marca delante de todos: devuelve null. */
export function activityLabel(activity: TeamActivity | null | undefined): string | null {
  if (activity === 'HOY') return 'Activo hoy';
  if (activity === 'SEMANA') return 'Activo esta semana';
  return null;
}

/** Ante una falla devuelve null: no se avisa nada y se puede desafiar como siempre. */
export async function fetchTeamActivity(teamId: string): Promise<TeamActivity | null> {
  const { data, error } = await supabase.rpc('get_team_activity', { p_team_id: teamId });
  if (error) {
    Logger.warn('No se pudo consultar si el rival está activo', { scope: 'team-activity.fetch', teamId, error });
    return null;
  }
  return parseTeamActivity(data);
}
