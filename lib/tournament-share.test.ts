import { describe, expect, it } from 'vitest';
import { bracketShareContent, resultShareContent, standingsShareContent } from './tournament-share';
import type { DivisionBracket, TournamentMatchDetail } from '@/lib/schemas/tournament';

describe('standingsShareContent', () => {
  it('arma la tabla de una zona con los que clasifican', () => {
    const c = standingsShareContent(
      [
        { group_label: 'A', position: 1, team_id: 'a', team_name: 'Alfa', shield_url: '', played: 3, won: 3, drawn: 0, lost: 0, goals_for: 6, goals_against: 1, goal_diff: 5, points: 9, fair_play: 0, tie_from: null as unknown as number, tie_resolved: false },
        { group_label: 'B', position: 1, team_id: 'b', team_name: 'Beta', shield_url: '', played: 3, won: 2, drawn: 0, lost: 1, goals_for: 3, goals_against: 2, goal_diff: 1, points: 6, fair_play: 0, tie_from: null as unknown as number, tie_resolved: false },
      ],
      'A',
      2
    );
    expect(c).toEqual({
      kind: 'standings',
      title: 'Tabla · Zona A',
      qualify: 2,
      plata: null,
      rows: [{ position: 1, name: 'Alfa', shieldUrl: '', played: 3, goalDiff: 5, points: 9 }],
    });
  });

  it('sin filas no hay placa', () => {
    expect(standingsShareContent([], null, null)).toBeNull();
  });
});

const slot = (a: string | null, b: string | null, extra: Partial<DivisionBracket['brackets'][number]['rounds'][number]['slots'][number]> = {}) => ({
  slot: 1,
  match_id: a && b ? 'm' : null,
  status: null,
  scheduled_at: null,
  team_a: a ? { id: a, name: a, shield_url: null, label: null } : null,
  team_b: b ? { id: b, name: b, shield_url: null, label: null } : null,
  goals_a: null,
  goals_b: null,
  penalties_a: null,
  penalties_b: null,
  winner: null,
  ...extra,
});

describe('bracketShareContent', () => {
  it('muestra la última ronda que ya tiene equipos, con penales', () => {
    const bracket: DivisionBracket = {
      stage_id: 's',
      third_place: false,
      split_after_round: null,
      brackets: [
        {
          bracket: 'PRINCIPAL',
          champion: null,
          rounds: [
            {
              number: 1,
              name: 'Semifinal',
              is_third_place: false,
              slots: [
                slot('E1', 'E4', { status: 'FINALIZADO', goals_a: 2, goals_b: 2, penalties_a: 4, penalties_b: 3, winner: 'A' }),
                slot('E2', 'E3'),
              ],
            },
            { number: 2, name: 'Final', is_third_place: false, slots: [slot('E1', null)] },
          ],
        },
      ],
    };
    const c = bracketShareContent(bracket, 'PRINCIPAL');
    expect(c?.kind).toBe('round');
    expect(c?.title).toBe('Llave · Semifinal');
    expect(c && c.kind === 'round' ? c.matches : []).toEqual([
      { teamA: 'E1', teamB: 'E4', score: '2 (4) – 2 (3)' },
      { teamA: 'E2', teamB: 'E3', score: 'vs' },
    ]);
  });
});

describe('resultShareContent', () => {
  it('arma el resultado con goleadores y la ronda', () => {
    const detail = {
      match: {
        id: 'm', tournament_id: 't', division_id: 'd', status: 'FINALIZADO', match_type: 'AMISTOSO',
        scheduled_at: null, venue_id: null, venue_name: null, goals_a: 2, goals_b: 1,
        penalties_a: null, penalties_b: null, stage_kind: 'LLAVE', round_name: 'Final',
        tournament_name: 'Copa', tournament_shield: null, division_name: 'Libre',
      },
      teams: [
        { side: 'A', team_id: 'a', name: 'Alfa', shield_url: null, players: [{ player_id: 'p1', display_name: 'Juan', shirt_number: 9, profile_id: null }] },
        { side: 'B', team_id: 'b', name: 'Beta', shield_url: null, players: [{ player_id: 'p2', display_name: 'Leo', shirt_number: 10, profile_id: null }] },
      ],
      events: [
        { player_id: 'p1', team_id: 'a', kind: 'GOL', quantity: 2 },
        { player_id: 'p2', team_id: 'b', kind: 'GOL', quantity: 1 },
      ],
      can_load: false,
    } as unknown as TournamentMatchDetail;
    const c = resultShareContent(detail);
    expect(c).toMatchObject({
      kind: 'result',
      title: 'Final',
      score: '2 – 1',
      teamA: { name: 'Alfa', scorers: ['Juan (2)'] },
      teamB: { name: 'Beta', scorers: ['Leo'] },
    });
  });
});
