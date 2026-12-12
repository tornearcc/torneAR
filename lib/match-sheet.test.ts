import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildMatchSheetsPdf, matchSheetModel, pdfSafeText, sheetFileName } from './match-sheet';
import type { MatchSheet } from './schemas/tournament';

const sheet = (over: Partial<MatchSheet> = {}): MatchSheet => ({
  match_id: 'm1',
  tournament_name: 'Torneo La Mano de D10S',
  division_name: 'Libre',
  round_number: 3,
  round_name: 'Fecha 3',
  stage_kind: 'LIGA',
  group_a: 'A',
  group_b: 'A',
  scheduled_at: null,
  venue_name: 'Rey FC',
  teams: [
    { side: 'A', name: 'La 26', players: [{ name: 'Nico Gómez', shirt_number: 9, document: '12345678', suspended: false }] },
    { side: 'B', name: 'La 822 FC', players: [] },
  ],
  ...over,
});

describe('matchSheetModel', () => {
  it('arma el encabezado como la planilla de Sergio', () => {
    const m = matchSheetModel(sheet());
    expect(m.title).toBe('Torneo La Mano de D10S');
    expect(m.subtitle).toBe('Categoría Libre');
    expect(m.round).toBe('FECHA 3 - Grupo A');
    expect(m.place).toBe('Rey FC  -  Cancha ____  -  Partido ____  -  Hora ________');
  });

  it('de dos grupos distintos es interzonal, y sin grupos va solo la fecha', () => {
    expect(matchSheetModel(sheet({ group_b: 'B' })).round).toBe('FECHA 3 - Interzonal');
    expect(matchSheetModel(sheet({ group_a: null, group_b: null })).round).toBe('FECHA 3');
  });

  it('en una llave usa el nombre de la ronda y no el grupo', () => {
    expect(matchSheetModel(sheet({ stage_kind: 'LLAVE', round_name: 'Semifinal' })).round).toBe('SEMIFINAL');
  });

  it('con horario, imprime día y hora', () => {
    const at = new Date(2026, 11, 13, 15, 30).toISOString();
    expect(matchSheetModel(sheet({ scheduled_at: at })).place).toBe('Rey FC  -  Cancha ____  -  Partido ____  -  13/12 15:30 h');
  });

  it('las dos tablas tienen las mismas filas, con lugar para anotar a mano', () => {
    const m = matchSheetModel(sheet());
    expect(m.teams.map((t) => t.rows.length)).toEqual([12, 12]);
    expect(m.teams[0].rows[0]).toEqual({ shirt: '9', name: 'Nico Gómez', document: '12345678', suspended: false });
    expect(m.teams[0].rows[1]).toEqual({ shirt: '', name: '', document: '', suspended: false });
    const players = Array.from({ length: 18 }, (_, i) => ({ name: `J${i}`, shirt_number: i, document: null, suspended: false }));
    const big = matchSheetModel(sheet({ teams: [{ side: 'A', name: 'X', players }, { side: 'B', name: 'Y', players: [] }] }));
    expect(big.teams.map((t) => t.rows.length)).toEqual([20, 20]);
  });
});

describe('pdfSafeText', () => {
  it('conserva tildes y eñes, y saca lo que la letra del PDF no tiene', () => {
    expect(pdfSafeText('Peña Agüero')).toBe('Peña Agüero');
    expect(pdfSafeText('Los Pibes 🔥')).toBe('Los Pibes');
    expect(pdfSafeText('Łukasz Šimić')).toBe('ukasz Simic');
  });
});

describe('buildMatchSheetsPdf', () => {
  it('saca una hoja A4 apaisada por partido, aun con emojis y planteles largos', async () => {
    const players = Array.from({ length: 35 }, (_, i) => ({
      name: `Jugador de nombre larguísimo que no entra ${i} 🔥`, shirt_number: i, document: '123456789', suspended: i === 0,
    }));
    const bytes = await buildMatchSheetsPdf([sheet(), sheet({ teams: [{ side: 'A', name: '🔥', players }, { side: 'B', name: 'B', players }] })]);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(841.89, 1);
    expect(doc.getPage(0).getHeight()).toBeCloseTo(595.28, 1);
  });
});

describe('sheetFileName', () => {
  it('nombra el archivo sin tildes ni espacios', () => {
    expect(sheetFileName([sheet()])).toBe('planilla-la-26-vs-la-822-fc.pdf');
    expect(sheetFileName([sheet(), sheet()])).toBe('planillas-fecha-3.pdf');
  });
});
