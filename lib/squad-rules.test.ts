import { describe, expect, it } from 'vitest';
import {
  buildMembersToConfirm,
  DEFAULT_MEMBERS_TO_CONFIRM,
  membersNeededToConfirm,
  missingPlayersNote,
  rivalSquadNote,
} from './squad-rules';

describe('membersNeededToConfirm (D-60)', () => {
  it('descuenta los lugares de invitado del mínimo del formato', () => {
    expect(membersNeededToConfirm(4, 1)).toBe(3);
    expect(membersNeededToConfirm(7, 1)).toBe(6);
  });

  it('sin lugares de invitado exige el mínimo completo', () => {
    expect(membersNeededToConfirm(4, 0)).toBe(4);
  });

  it('nunca exige menos de 1 miembro', () => {
    expect(membersNeededToConfirm(4, 10)).toBe(1);
  });

  it('un cupo negativo o inválido cuenta como 0, igual que el servidor', () => {
    expect(membersNeededToConfirm(4, -2)).toBe(4);
    expect(membersNeededToConfirm(4, Number.NaN)).toBe(4);
  });
});

describe('buildMembersToConfirm (embudo 10/12)', () => {
  it('arma la tabla por formato con el cupo de invitados', () => {
    const t = buildMembersToConfirm(
      [{ format: 'FUTBOL_5', min_players_to_start: 4 }, { format: 'FUTBOL_8', min_players_to_start: 6 }],
      1,
    );
    expect(t.FUTBOL_5).toBe(3);
    expect(t.FUTBOL_8).toBe(5);
  });

  it('un formato que falta en las reglas usa el valor por defecto', () => {
    const t = buildMembersToConfirm([{ format: 'FUTBOL_5', min_players_to_start: 4 }], 1);
    expect(t.FUTBOL_11).toBe(DEFAULT_MEMBERS_TO_CONFIRM.FUTBOL_11);
  });

  it('los valores por defecto son los de producción al 10/12', () => {
    expect(DEFAULT_MEMBERS_TO_CONFIRM).toEqual({
      FUTBOL_5: 3, FUTBOL_6: 4, FUTBOL_7: 5, FUTBOL_8: 5, FUTBOL_9: 6, FUTBOL_11: 6,
    });
  });
});

describe('textos del plantel (P3-62)', () => {
  const squad = (memberCount: number) => ({ memberCount, minRequired: 3, format: 'FUTBOL_5' as const });

  it('antes de desafiar dice cuántos son y si no alcanza', () => {
    expect(rivalSquadNote(squad(7))).toBe('El rival tiene 7 jugadores en el plantel.');
    expect(rivalSquadNote(squad(1))).toBe(
      'El rival tiene 1 jugador y para F5 necesita al menos 3: hasta que sume gente no se puede confirmar el partido.',
    );
  });

  it('al aceptar dice cuántos faltan, o nada si alcanza', () => {
    expect(missingPlayersNote(squad(1))).toBe(
      'Te faltan 2 jugadores para poder confirmarlo: hoy tenés 1 y para F5 necesitás al menos 3.',
    );
    expect(missingPlayersNote(squad(2))).toContain('Te falta 1 jugador para');
    expect(missingPlayersNote(squad(3))).toBeNull();
  });
});
