import { describe, expect, it } from 'vitest';
import { buildTournamentJoinMessage, buildTournamentLink, buildTournamentShareMessage } from './tournament-link';

// El contrato que fija este test lo leen otros dos lados:
//   · lib/deep-linking.ts, que abre la ficha (o «Anotar mi equipo» con `c`).
//   · la página /i/torneo/[id] de torneAR/dashboard.
const ID = '3f2b8c1e-1111-4222-8333-944455556666';

describe('buildTournamentLink', () => {
  it('lleva el id en el path y el nombre para la vista previa', () => {
    expect(buildTournamentLink({ id: ID, name: 'Torneo La Mano de D10S' })).toBe(
      `https://tornear.vercel.app/i/torneo/${ID}?n=Torneo%20La%20Mano%20de%20D10S`,
    );
  });

  it('con código, lo suma para anotar un equipo', () => {
    expect(buildTournamentLink({ id: ID, name: 'Copa A&B', joinCode: 'K3ZPM8' })).toBe(
      `https://tornear.vercel.app/i/torneo/${ID}?n=Copa%20A%26B&c=K3ZPM8`,
    );
  });
});

describe('mensajes', () => {
  it('el de la ficha trae el nombre y el link', () => {
    const m = buildTournamentShareMessage({ id: ID, name: 'Copa' });
    expect(m).toContain('Copa');
    expect(m).toContain(`https://tornear.vercel.app/i/torneo/${ID}?n=Copa`);
  });

  it('el de anotarse trae el código también en texto, y ningún tornear://', () => {
    const m = buildTournamentJoinMessage({ id: ID, name: 'Copa', joinCode: 'K3ZPM8' });
    expect(m).toContain('código K3ZPM8');
    expect(m).toContain('&c=K3ZPM8');
    expect(m).not.toContain('tornear://');
  });
});
