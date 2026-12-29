import { describe, expect, it } from 'vitest';
import { closeCheckWarning, completeTieOrder, tableTies, tieKey, tiesThatMatter, tieTitle, cupForPosition, lastQualifyingPosition, positionRange } from './tournament-helpers';

const row = (id: string, position: number, tie_from: number | null, over: { group_label?: string | null; tie_resolved?: boolean } = {}) => ({
  team_id: id, team_name: id.toUpperCase(), shield_url: null, position, tie_from, tie_resolved: false, group_label: null as string | null, ...over,
});

describe('empates de la tabla', () => {
  it('separa dos empates seguidos y las zonas', () => {
    const ties = tableTies([row('d', 4, 3), row('a', 1, 1), row('b', 2, 1), row('c', 3, 3), row('x', 1, 1, { group_label: 'B' }), row('y', 2, 1, { group_label: 'B' }), row('z', 5, null)]);
    expect(ties.map((t) => [t.zone, t.from, t.teams.map((x) => x.team_id).join('')])).toEqual([[null, 1, 'ab'], [null, 3, 'cd'], ['B', 1, 'xy']]);
    expect(tieTitle(ties[2])).toBe('Empate sin definir en el 1.º puesto de la Zona B');
  });

  it('solo importan los que tocan un puesto que clasifica o, sin corte, los dos primeros', () => {
    const ties = tableTies([row('a', 2, 2), row('b', 3, 2), row('c', 4, 4), row('d', 5, 4)]);
    expect(tiesThatMatter(ties, 3).map((t) => t.from)).toEqual([2]);
    expect(tiesThatMatter(ties, 4).map((t) => t.from)).toEqual([2, 4]);
    expect(tiesThatMatter(ties, null).map((t) => t.from)).toEqual([2]);
  });

  it('la clave no cambia con el orden elegido', () => {
    expect(tieKey(tableTies([row('a', 1, 1), row('b', 2, 1)])[0])).toBe(tieKey(tableTies([row('b', 1, 1), row('a', 2, 1)])[0]));
  });

  it('el último puesto se completa solo', () => {
    expect(completeTieOrder(['a', 'b'], [])).toBeNull();
    expect(completeTieOrder(['a', 'b'], ['b'])).toEqual(['b', 'a']);
    expect(completeTieOrder(['a', 'b', 'c'], ['c'])).toBeNull();
    expect(completeTieOrder(['a', 'b', 'c'], ['c', 'a'])).toEqual(['c', 'a', 'b']);
  });
});

describe('antes de terminar el torneo', () => {
  it('sin nada pendiente no avisa', () => {
    expect(closeCheckWarning({ pending_matches: 0, brackets_missing: 0, undefined_ties: 0 })).toBeNull();
  });
  it('junta lo que falta', () => {
    expect(closeCheckWarning({ pending_matches: 1, brackets_missing: 0, undefined_ties: 0 })).toBe('Falta 1 partido por jugar o cargar.');
    expect(closeCheckWarning({ pending_matches: 3, brackets_missing: 1, undefined_ties: 2 })).toBe(
      'Faltan 3 partidos por jugar o cargar. La llave no está armada. Hay 2 empates sin definir en los primeros puestos.'
    );
  });
});

describe('copas desde la tabla', () => {
  it('dice a qué copa va cada puesto', () => {
    expect([1, 4, 5, 8, 9].map((p) => cupForPosition(p, 4, 4))).toEqual(['ORO', 'ORO', 'PLATA', 'PLATA', null]);
    expect(cupForPosition(1, 4, null)).toBeNull();
    expect(cupForPosition(1, null, 4)).toBeNull();
  });

  it('un empate por un puesto de la Plata también importa', () => {
    expect(lastQualifyingPosition({ qualify_per_group: 4, plata_per_group: 4 })).toBe(8);
    expect(lastQualifyingPosition({ qualify_per_group: 4 })).toBe(4);
    expect(lastQualifyingPosition({ qualify_per_group: null, plata_per_group: 4 })).toBeNull();
    expect(lastQualifyingPosition(undefined)).toBeNull();
  });

  it('nombra el rango de puestos', () => {
    expect(positionRange(5, 4)).toBe('Del 5.º al 8.º');
    expect(positionRange(3, 1)).toBe('El 3.º');
  });
});
