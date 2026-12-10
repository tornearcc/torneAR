import { describe, expect, it } from 'vitest';
import { pickTeamsMissingPlayers } from './team-join-missing';

const team = (id: string, format: string, created = '2026-12-01') => ({
  id, name: `E${id}`, zone: 'Palermo', category: 'LIBRE', preferred_format: format, elo_rating: 1000, shield_url: null, created_at: created,
});
const members = (spec: Record<string, string[]>) =>
  Object.entries(spec).flatMap(([teamId, profiles]) => profiles.map((profile_id) => ({ team_id: teamId, profile_id })));

describe('pickTeamsMissingPlayers (embudo 10/12)', () => {
  it('deja solo los que no completan su formato, con cuántos les faltan', () => {
    const out = pickTeamsMissingPlayers(
      [team('a', 'FUTBOL_5'), team('b', 'FUTBOL_5')],
      members({ a: ['1', '2'], b: ['1', '2', '3', '4', '5'] }),
      'yo',
      10,
    );
    expect(out.map((t) => [t.id, t.members, t.missing])).toEqual([['a', 2, 3]]);
  });

  it('saca los equipos donde ya estoy', () => {
    expect(pickTeamsMissingPlayers([team('a', 'FUTBOL_5')], members({ a: ['yo'] }), 'yo', 10)).toEqual([]);
  });

  it('primero los que tienen más gente (están más cerca de jugar), y a igual gente el más nuevo', () => {
    const out = pickTeamsMissingPlayers(
      [team('a', 'FUTBOL_5', '2026-12-01'), team('b', 'FUTBOL_5', '2026-12-05'), team('c', 'FUTBOL_7')],
      members({ a: ['1'], b: ['1'], c: ['1', '2', '3', '4'] }),
      'yo',
      10,
    );
    expect(out.map((t) => t.id)).toEqual(['c', 'b', 'a']);
  });

  it('respeta el límite', () => {
    const out = pickTeamsMissingPlayers([team('a', 'FUTBOL_5'), team('b', 'FUTBOL_5')], members({ a: ['1'], b: ['1'] }), 'yo', 1);
    expect(out).toHaveLength(1);
  });

  it('la lista trae el escudo resuelto y sin columnas internas', () => {
    const [t] = pickTeamsMissingPlayers([team('a', 'FUTBOL_5')], members({ a: ['1'] }), 'yo', 10);
    expect(t).toEqual({
      id: 'a', name: 'Ea', zone: 'Palermo', category: 'LIBRE', preferred_format: 'FUTBOL_5', elo_rating: 1000,
      shieldUrl: null, members: 1, missing: 4,
    });
  });
});
