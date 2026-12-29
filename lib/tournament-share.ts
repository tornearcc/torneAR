import type { ShareCardContent } from '@/components/tournaments/ShareCard';
import type { DivisionBracket, TournamentMatchDetail } from '@/lib/schemas/tournament';
import type { DivisionStandingRow } from '@/lib/tournaments-api';
import { bracketLabel, formatMatchTime, formatScore, type BracketName, type FixtureRound, type MatchStatus } from '@/lib/tournament-helpers';

/** Placa de la tabla: una zona (o toda la tabla si no hay zonas). */
export function standingsShareContent(rows: DivisionStandingRow[], zone: string | null, qualify: number | null, plata: number | null = null): ShareCardContent | null {
  const shown = rows.filter((r) => !zone || r.group_label === zone);
  if (shown.length === 0) return null;
  return {
    kind: 'standings',
    title: zone ? `Tabla · Zona ${zone}` : 'Tabla',
    qualify,
    plata,
    rows: shown.map((r) => ({
      position: r.position,
      name: r.team_name,
      shieldUrl: r.shield_url,
      played: r.played,
      goalDiff: r.goal_diff,
      points: r.points,
    })),
  };
}

/** Placa de una fecha del fixture: resultados o, si no se jugó, el horario. */
export function fixtureRoundShareContent(round: FixtureRound | undefined): ShareCardContent | null {
  if (!round || round.matches.length === 0) return null;
  return {
    kind: 'round',
    title: round.name,
    matches: round.matches
      .filter((m) => m.status !== 'CANCELADO')
      .map((m) => {
        const played = m.status === 'FINALIZADO' || m.status === 'WO_A' || m.status === 'WO_B';
        return {
          teamA: m.team_a_name,
          teamB: m.team_b_name,
          score: played ? formatScore(m) : m.scheduled_at ? formatMatchTime(m.scheduled_at) : 'vs',
        };
      }),
  };
}

/** Placa de la llave: la última ronda que ya tiene algún equipo. */
export function bracketShareContent(bracket: DivisionBracket | null, which: BracketName): ShareCardContent | null {
  const b = bracket?.brackets.find((x) => x.bracket === which) ?? bracket?.brackets[0];
  if (!b) return null;
  const rounds = b.rounds.filter((r) => !r.is_third_place);
  // La última ronda con algún partido armado (los dos equipos).
  const round = [...rounds].reverse().find((r) => r.slots.some((s) => s.team_a && s.team_b)) ?? rounds[0];
  if (!round) return null;
  return {
    kind: 'round',
    title: `${bracketLabel(b.bracket)} · ${round.name}`,
    matches: round.slots
      .filter((s) => s.team_a || s.team_b)
      .map((s) => ({
        teamA: s.team_a?.name ?? 'A definir',
        teamB: s.team_b?.name ?? 'A definir',
        score:
          s.winner && s.status
            ? formatScore({
                status: s.status as MatchStatus,
                goals_a: s.goals_a,
                goals_b: s.goals_b,
                penalties_a: s.penalties_a,
                penalties_b: s.penalties_b,
              })
            : 'vs',
      })),
  };
}

/** Placa del resultado de un partido, con los goleadores de cada equipo. */
export function resultShareContent(detail: TournamentMatchDetail): ShareCardContent | null {
  const m = detail.match;
  const status = m.status as MatchStatus;
  if (status !== 'FINALIZADO' && status !== 'WO_A' && status !== 'WO_B') return null;
  const side = (s: 'A' | 'B') => {
    const team = detail.teams.find((t) => t.side === s);
    const scorers = detail.events
      .filter((e) => e.kind === 'GOL' && e.team_id === team?.team_id)
      .map((e) => {
        const name = team?.players.find((p) => p.player_id === e.player_id)?.display_name ?? 'Jugador';
        return e.quantity > 1 ? `${name} (${e.quantity})` : name;
      });
    return { name: team?.name ?? '', shieldUrl: team?.shield_url ?? null, scorers };
  };
  const wo = status === 'WO_A' || status === 'WO_B';
  return {
    kind: 'result',
    title: m.round_name ?? 'Resultado',
    teamA: side('A'),
    teamB: side('B'),
    score: wo
      ? 'WO'
      : formatScore({ status, goals_a: m.goals_a, goals_b: m.goals_b, penalties_a: m.penalties_a, penalties_b: m.penalties_b }),
    note: wo ? `Ganó ${status === 'WO_A' ? side('A').name : side('B').name}` : m.penalties_a != null ? 'Definido por penales' : null,
  };
}
