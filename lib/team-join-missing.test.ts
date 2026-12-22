import { describe, expect, it } from 'vitest';
import { toTeamMissingPlayers } from './team-join-missing';

describe('toTeamMissingPlayers (P3-52, mejora 9)', () => {
  it('pasa la fila de teams_looking_for_players a la forma de la pantalla', () => {
    expect(
      toTeamMissingPlayers({
        id: 'a', name: 'Ea', zone: 'Palermo', category: 'LIBRE', preferred_format: 'FUTBOL_5',
        elo_rating: 1000, shield_url: 'escudos/a.png', members: 3, missing: 2,
      }),
    ).toEqual({
      id: 'a', name: 'Ea', zone: 'Palermo', category: 'LIBRE', preferred_format: 'FUTBOL_5', elo_rating: 1000,
      shieldUrl: 'escudos/a.png', members: 3, missing: 2,
    });
  });

  it('un equipo sin escudo queda con shieldUrl null', () => {
    const row = {
      id: 'b', name: 'Eb', zone: 'Palermo', category: 'LIBRE', preferred_format: 'FUTBOL_7',
      elo_rating: 1000, shield_url: null as unknown as string, members: 1, missing: 6,
    };
    expect(toTeamMissingPlayers(row).shieldUrl).toBeNull();
  });
});
