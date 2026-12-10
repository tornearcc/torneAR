import { describe, expect, it, vi } from 'vitest';
import { proposalBlockedReason, squadShortfalls } from './match-squad-status';

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn() } }));

const mine = { teamId: 'a', teamName: 'Los Pibes', members: 1 };
const rival = { teamId: 'b', teamName: 'La Banda', members: 3 };

describe('squadShortfalls (embudo 10/12)', () => {
  it('dice cuántos le faltan a cada equipo para poder confirmar', () => {
    expect(squadShortfalls(mine, rival, 3)).toEqual({
      needed: 3,
      mine: { teamId: 'a', teamName: 'Los Pibes', members: 1, missing: 2 },
      rival: { teamId: 'b', teamName: 'La Banda', members: 3, missing: 0 },
    });
  });

  it('nunca da faltantes negativos', () => {
    expect(squadShortfalls({ ...mine, members: 8 }, rival, 3).mine.missing).toBe(0);
  });
});

describe('proposalBlockedReason', () => {
  it('sin faltantes no hay motivo', () => {
    expect(proposalBlockedReason(squadShortfalls({ ...mine, members: 3 }, rival, 3), 'FUTBOL_5')).toBeNull();
  });

  it('si falta en mi equipo, lo dice en primera persona', () => {
    expect(proposalBlockedReason(squadShortfalls(mine, rival, 3), 'FUTBOL_5')).toBe(
      'Para aceptar, a tu equipo le faltan 2 jugadores: un F5 se confirma con 3 en el plantel.',
    );
  });

  it('si falta en el rival, nombra al rival', () => {
    expect(
      proposalBlockedReason(squadShortfalls({ ...mine, members: 4 }, { ...rival, members: 2 }, 3), 'FUTBOL_5'),
    ).toBe('La Banda todavía tiene 2 en el plantel: un F5 se confirma con 3. Hasta que sume 1, no se puede aceptar.');
  });

  it('con un solo faltante, en singular', () => {
    expect(proposalBlockedReason(squadShortfalls({ ...mine, members: 2 }, rival, 3), 'FUTBOL_5')).toBe(
      'Para aceptar, a tu equipo le falta 1 jugador: un F5 se confirma con 3 en el plantel.',
    );
  });
});
