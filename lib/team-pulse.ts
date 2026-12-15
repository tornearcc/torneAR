import { supabase } from '@/lib/supabase';
import type { FormResult } from '@/components/team-stats/types';

/** Cómo viene un equipo, para su recuadro del Ranking (rediseño de Juani, 14/12). */
export interface TeamPulse {
  /** Hasta 5 resultados, del más viejo al más nuevo. */
  form: FormResult[];
  /** Cuánto cambió el rating hoy (hora argentina). 0 si hoy no jugó. */
  todayDelta: number;
}

export type Trend = 'up' | 'same' | 'down';

export function trendOf(delta: number): Trend {
  return delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
}

/** Medianoche de hoy en Argentina (UTC−3 todo el año), en ISO. */
export function startOfTodayAR(now: Date): string {
  const offset = 3 * 60 * 60 * 1000;
  const local = new Date(now.getTime() - offset);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() + offset).toISOString();
}

interface PulseMatch {
  status: string;
  team_a_id: string;
  match_results: { team_id: string; goals_scored: number; goals_against: number }[];
}

/** Resultado desde el lado de `teamId`; null si el equipo no tiene su resultado cargado. */
export function pulseResult(teamId: string, match: PulseMatch): FormResult | null {
  if (match.status === 'WO_A' || match.status === 'WO_B') {
    return (match.status === 'WO_A') === (match.team_a_id === teamId) ? 'V' : 'D';
  }
  const own = match.match_results.find((r) => r.team_id === teamId);
  if (!own) return null;
  if (own.goals_scored === own.goals_against) return 'E';
  return own.goals_scored > own.goals_against ? 'V' : 'D';
}

/**
 * Últimos 5 resultados por el ranking y variación de hoy. La variación es la del
 * rating general del equipo: `elo_history` no guarda el cambio por formato.
 */
export async function fetchTeamPulse(teamId: string, now = new Date()): Promise<TeamPulse> {
  const [matchesRes, historyRes] = await Promise.all([
    supabase
      .from('matches')
      .select('status, team_a_id, match_results(team_id, goals_scored, goals_against)')
      .or(`team_a_id.eq.${teamId},team_b_id.eq.${teamId}`)
      .eq('match_type', 'RANKING')
      .in('status', ['FINALIZADO', 'WO_A', 'WO_B'])
      .order('scheduled_at', { ascending: false, nullsFirst: false })
      .limit(5),
    supabase.from('elo_history').select('delta').eq('team_id', teamId).gte('created_at', startOfTodayAR(now)),
  ]);
  if (matchesRes.error) throw matchesRes.error;
  if (historyRes.error) throw historyRes.error;

  return {
    form: (matchesRes.data ?? [])
      .map((m) => pulseResult(teamId, m))
      .filter((r): r is FormResult => r !== null)
      .reverse(),
    todayDelta: (historyRes.data ?? []).reduce((sum, row) => sum + row.delta, 0),
  };
}
