import { describe, it, expect } from 'vitest';
import {
  leagueRoundCount,
  leagueMatchCount,
  groupFixtureByRound,
  currentRoundIndex,
  formatScore,
  splitMyTournaments,
  eventsPayload,
  getTournamentErrorMessage,
  formatMatchDay,
  formatMatchTime,
  organizerSummary,
  fixturePreview,
  combineDateAndTime,
  resultFormFromEvents,
  teamGoalSum,
  needsPenalties,
  swapBracketSlots,
  bracketLabel,
  bracketRoundName,
  checkinWindow,
  sanctionText,
  parseShirtNumber,
  documentErrorCode,
  usedClaimCodeAlert,
  parseDocument,
  type DivisionFixtureRow,
} from './tournament-helpers';

function row(partial: Partial<DivisionFixtureRow>): DivisionFixtureRow {
  return {
    match_id: 'm',
    round_id: 'r1',
    round_name: 'Fecha 1',
    round_number: 1,
    stage_name: 'Zonas',
    group_label: 'A',
    scheduled_at: '2026-12-12T17:00:00+00:00',
    status: 'PENDIENTE',
    match_type: 'RANKING',
    goals_a: 0,
    goals_b: 0,
    team_a_id: 'a',
    team_a_name: 'A',
    team_a_shield: '',
    team_b_id: 'b',
    team_b_name: 'B',
    team_b_shield: '',
    venue_name: 'Cancha',
    penalties_a: 0,
    penalties_b: 0,
    stage_kind: 'LIGA',
    ...partial,
  };
}

describe('leagueRoundCount / leagueMatchCount', () => {
  it('cuenta fechas de un todos contra todos', () => {
    expect(leagueRoundCount(6, 1)).toBe(5);
    expect(leagueRoundCount(5, 1)).toBe(5);
    expect(leagueRoundCount(6, 2)).toBe(10);
    expect(leagueRoundCount(1, 1)).toBe(0);
  });

  it('cuenta partidos de un todos contra todos', () => {
    expect(leagueMatchCount(5, 1)).toBe(10);
    expect(leagueMatchCount(4, 2)).toBe(12);
    expect(leagueMatchCount(0, 1)).toBe(0);
  });
});

describe('groupFixtureByRound', () => {
  it('agrupa por fecha y ordena por número y horario', () => {
    const rounds = groupFixtureByRound([
      row({ match_id: 'm3', round_id: 'r2', round_number: 2, round_name: 'Fecha 2' }),
      row({ match_id: 'm2', round_id: 'r1', scheduled_at: '2026-12-12T19:00:00+00:00' }),
      row({ match_id: 'm1', round_id: 'r1', scheduled_at: '2026-12-12T17:00:00+00:00' }),
    ]);
    expect(rounds.map((r) => r.roundId)).toEqual(['r1', 'r2']);
    expect(rounds[0].name).toBe('Fecha 1');
    expect(rounds[0].matches.map((m) => m.match_id)).toEqual(['m1', 'm2']);
  });

  it('junta en una sola fecha las rondas de cada zona con el mismo número', () => {
    const rounds = groupFixtureByRound([
      row({ match_id: 'mA', round_id: 'r1a', group_label: 'A', scheduled_at: '2026-12-12T17:00:00+00:00' }),
      row({ match_id: 'mB', round_id: 'r1b', group_label: 'B', scheduled_at: '2026-12-12T18:00:00+00:00' }),
      row({ match_id: 'm2', round_id: 'r2a', round_number: 2, round_name: 'Fecha 2' }),
    ]);
    expect(rounds).toHaveLength(2);
    expect(rounds[0].matches.map((m) => m.match_id)).toEqual(['mA', 'mB']);
  });

  it('no junta fechas de fases distintas', () => {
    const rounds = groupFixtureByRound([
      row({ match_id: 'z', round_id: 'r1', stage_name: 'Zonas' }),
      row({ match_id: 'p', round_id: 'p1', stage_name: 'Llave' }),
    ]);
    expect(rounds).toHaveLength(2);
  });

  it('deja al final los partidos sin horario', () => {
    const [round] = groupFixtureByRound([
      row({ match_id: 'sin', scheduled_at: null as unknown as string }),
      row({ match_id: 'con' }),
    ]);
    expect(round.matches.map((m) => m.match_id)).toEqual(['con', 'sin']);
  });
});

describe('currentRoundIndex', () => {
  it('devuelve la primera fecha con partidos sin terminar', () => {
    const rounds = groupFixtureByRound([
      row({ match_id: '1', round_id: 'r1', status: 'FINALIZADO' }),
      row({ match_id: '2', round_id: 'r2', round_number: 2, status: 'WO_A' }),
      row({ match_id: '3', round_id: 'r3', round_number: 3, status: 'FINALIZADO' }),
      row({ match_id: '4', round_id: 'r3', round_number: 3, status: 'PENDIENTE' }),
      row({ match_id: '5', round_id: 'r4', round_number: 4 }),
    ]);
    expect(currentRoundIndex(rounds)).toBe(2);
  });

  it('ignora los partidos anulados', () => {
    const rounds = groupFixtureByRound([
      row({ match_id: '1', round_id: 'r1', status: 'CANCELADO' }),
      row({ match_id: '2', round_id: 'r2', round_number: 2 }),
    ]);
    expect(currentRoundIndex(rounds)).toBe(1);
  });

  it('con todo jugado devuelve la última; sin fechas, 0', () => {
    const rounds = groupFixtureByRound([
      row({ match_id: '1', round_id: 'r1', status: 'FINALIZADO' }),
      row({ match_id: '2', round_id: 'r2', round_number: 2, status: 'FINALIZADO' }),
    ]);
    expect(currentRoundIndex(rounds)).toBe(1);
    expect(currentRoundIndex([])).toBe(0);
  });
});

describe('formatScore', () => {
  it('muestra el resultado, WO o un guion', () => {
    expect(formatScore({ status: 'FINALIZADO', goals_a: 2, goals_b: 1 })).toBe('2 – 1');
    expect(formatScore({ status: 'WO_B', goals_a: 0, goals_b: 3 })).toBe('WO');
    expect(formatScore({ status: 'PENDIENTE', goals_a: null, goals_b: null })).toBe('–');
    expect(formatScore({ status: 'CONFIRMADO', goals_a: 0, goals_b: 0 })).toBe('–');
  });
});

describe('eventsPayload', () => {
  it('arma los eventos y omite cantidades en 0', () => {
    const events = eventsPayload({
      played: ['p1', 'p2'],
      goals: { p1: 2, p2: 0 },
      yellows: { p2: 1 },
      reds: { p1: 0 },
      mvpId: 'p1',
    });
    expect(events).toEqual([
      { player_id: 'p1', kind: 'JUGO', quantity: 1 },
      { player_id: 'p2', kind: 'JUGO', quantity: 1 },
      { player_id: 'p1', kind: 'GOL', quantity: 2 },
      { player_id: 'p2', kind: 'AMARILLA', quantity: 1 },
      { player_id: 'p1', kind: 'MVP', quantity: 1 },
    ]);
  });

  it('sin MVP no manda evento de MVP', () => {
    expect(eventsPayload({ played: [], goals: {}, yellows: {}, reds: {}, mvpId: null })).toEqual([]);
  });
});

describe('getTournamentErrorMessage', () => {
  it('traduce los códigos de las RPC de torneos', () => {
    expect(getTournamentErrorMessage({ message: 'OWN_TEAM_MATCH' })).toBe(
      'No podés cargar resultados de un partido de tu propio equipo.'
    );
    expect(getTournamentErrorMessage({ message: 'INVALID_CODE' })).toBe('Ese código no corresponde a ningún torneo.');
  });

  it('cae en el mensaje genérico para el resto', () => {
    expect(getTournamentErrorMessage({ message: 'algo raro' })).toMatch(/No se pudo completar/);
  });
});

describe('formatMatchDay / formatMatchTime', () => {
  it('muestra el día y la hora locales del partido', () => {
    const d = new Date(2026, 11, 12, 14, 5);
    expect(formatMatchDay(d.toISOString())).toBe('Sábado 12/12');
    expect(formatMatchTime(d.toISOString())).toBe('14:05');
  });

  it("sin horario dice «Sin fecha» y «A conf.»", () => {
    expect(formatMatchDay(null)).toBe('Sin fecha');
    expect(formatMatchTime(null)).toBe('A conf.');
  });
});

describe('organizerSummary', () => {
  const now = new Date('2026-12-12T20:00:00Z');
  const entry = (id: string, status: string, players: number) => ({
    entry_id: id, team_id: id, team_name: id, shield_url: '', group_label: 'A',
    status: status as 'ACEPTADO', player_count: players, players_with_account: 0, tournament_only: true,
  });

  it('junta lo urgente: resultados por cargar, pedidos, planteles cortos y próximos', () => {
    const rows = [
      row({ match_id: 'jugado', status: 'FINALIZADO', scheduled_at: '2026-12-05T17:00:00Z' }),
      row({ match_id: 'cargar', status: 'PENDIENTE', scheduled_at: '2026-12-12T17:00:00Z' }),
      row({ match_id: 'prox2', status: 'PENDIENTE', scheduled_at: '2026-12-19T19:00:00Z' }),
      row({ match_id: 'prox1', status: 'CONFIRMADO', scheduled_at: '2026-12-19T17:00:00Z' }),
      row({ match_id: 'anulado', status: 'CANCELADO', scheduled_at: '2026-12-01T17:00:00Z' }),
    ];
    const entries = [entry('a', 'ACEPTADO', 7), entry('b', 'ACEPTADO', 4), entry('c', 'SOLICITADO', 9)];
    const s = organizerSummary(rows, entries, 7, now);
    expect(s.toLoad.map((m) => m.match_id)).toEqual(['cargar']);
    expect(s.requests.map((e) => e.entry_id)).toEqual(['c']);
    expect(s.shortRosters.map((e) => e.entry_id)).toEqual(['b']);
    expect(s.upcoming.map((m) => m.match_id)).toEqual(['prox1', 'prox2']);
  });

  it('sin plantel mínimo no marca planteles cortos', () => {
    expect(organizerSummary([], [entry('b', 'ACEPTADO', 1)], null, now).shortRosters).toEqual([]);
  });
});

describe('fixturePreview', () => {
  const e = (group: string | null, status = 'ACEPTADO') => ({ group_label: group, status: status as 'ACEPTADO' });

  it('cuenta fechas por la zona más grande y suma los partidos de todas', () => {
    const entries = [e('A'), e('A'), e('A'), e('A'), e('B'), e('B'), e('B'), e('B'), e('B'), e('B', 'SOLICITADO')];
    expect(fixturePreview(entries, 1)).toEqual({ rounds: 5, matches: 6 + 10, teams: 9 });
    expect(fixturePreview(entries, 2)).toEqual({ rounds: 10, matches: 32, teams: 9 });
  });

  it('sin zonas, una sola tabla', () => {
    expect(fixturePreview([e(null), e(null), e(null), e(null), e(null), e(null)], 1)).toEqual({ rounds: 5, matches: 15, teams: 6 });
  });
});

describe('combineDateAndTime', () => {
  it('junta el día de una fecha con la hora de otra', () => {
    const iso = combineDateAndTime(new Date(2026, 11, 19, 0, 0), new Date(2000, 0, 1, 15, 30));
    const d = new Date(iso);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 19, 15, 30]);
  });
});

describe('resultFormFromEvents', () => {
  it('cuenta como presente a quien tiene un gol o una tarjeta aunque falte JUGO', () => {
    const form = resultFormFromEvents([
      { player_id: 'p1', kind: 'GOL', quantity: 1 },
      { player_id: 'p2', kind: 'MVP', quantity: 1 },
    ]);
    expect(form.played).toEqual(['p1', 'p2']);
  });


  it('arma el formulario a partir de los eventos guardados', () => {
    const form = resultFormFromEvents([
      { player_id: 'p1', kind: 'JUGO', quantity: 1 },
      { player_id: 'p2', kind: 'JUGO', quantity: 1 },
      { player_id: 'p1', kind: 'GOL', quantity: 2 },
      { player_id: 'p2', kind: 'AMARILLA', quantity: 1 },
      { player_id: 'p2', kind: 'MVP', quantity: 1 },
    ]);
    expect(form).toEqual({ played: ['p1', 'p2'], goals: { p1: 2 }, yellows: { p2: 1 }, reds: {}, mvpId: 'p2' });
  });

  it('sin eventos queda vacío', () => {
    expect(resultFormFromEvents([])).toEqual({ played: [], goals: {}, yellows: {}, reds: {}, mvpId: null });
  });
});

describe('teamGoalSum', () => {
  it('suma los goles de los jugadores de un equipo', () => {
    expect(teamGoalSum({ p1: 2, p2: 1, x: 5 }, ['p1', 'p2'])).toBe(3);
    expect(teamGoalSum({}, ['p1'])).toBe(0);
  });
});

describe('llave', () => {
  it('needsPenalties solo en un empate de llave sin WO', () => {
    expect(needsPenalties('LLAVE', 2, 2, null)).toBe(true);
    expect(needsPenalties('LIGA', 2, 2, null)).toBe(false);
    expect(needsPenalties('LLAVE', 2, 2, 'A')).toBe(false);
    expect(needsPenalties('LLAVE', 2, 1, null)).toBe(false);
    expect(needsPenalties(null, 1, 1, null)).toBe(false);
  });

  it('formatScore muestra los penales cuando los hay', () => {
    expect(formatScore({ status: 'FINALIZADO', goals_a: 2, goals_b: 2, penalties_a: 4, penalties_b: 3 })).toBe('2 (4) – 2 (3)');
    expect(formatScore({ status: 'FINALIZADO', goals_a: 2, goals_b: 1, penalties_a: null, penalties_b: null })).toBe('2 – 1');
  });

  it('swapBracketSlots intercambia dos casilleros sin mutar el original', () => {
    const slots = ['a', 'b', null, 'd'];
    const swapped = swapBracketSlots(slots, 0, 2);
    expect(swapped).toEqual([null, 'b', 'a', 'd']);
    expect(slots).toEqual(['a', 'b', null, 'd']);
  });

  it('bracketLabel nombra cada copa', () => {
    expect(bracketLabel('ORO')).toBe('Copa de Oro');
    expect(bracketLabel('PLATA')).toBe('Copa de Plata');
    expect(bracketLabel('PRINCIPAL')).toBe('Llave');
  });

  it('traduce los errores nuevos de la llave', () => {
    expect(getTournamentErrorMessage({ message: 'PENALTIES_REQUIRED' })).toMatch(/penales/i);
    expect(getTournamentErrorMessage({ message: 'BRACKET_LOCKED' })).toMatch(/siguiente/i);
  });
});

describe('bracketRoundName', () => {
  it('nombra la ronda por la cantidad de partidos', () => {
    expect(bracketRoundName(1)).toBe('Final');
    expect(bracketRoundName(2)).toBe('Semifinal');
    expect(bracketRoundName(4)).toBe('Cuartos');
    expect(bracketRoundName(8)).toBe('Octavos');
    expect(bracketRoundName(16)).toBe('32avos');
  });
});

describe('groupFixtureByRound con llave', () => {
  it('pone la llave después de las zonas y separa Oro de Plata', () => {
    const rounds = groupFixtureByRound([
      row({ match_id: 'z1', round_id: 'r1', round_number: 1, round_name: 'Fecha 1', stage_name: 'Zonas', group_label: 'A', stage_kind: 'LIGA' }),
      row({ match_id: 'z2', round_id: 'r2', round_number: 2, round_name: 'Fecha 2', stage_name: 'Zonas', group_label: 'A', stage_kind: 'LIGA' }),
      row({ match_id: 'o1', round_id: 'o1', round_number: 1, round_name: 'Cuartos', stage_name: 'Llave', group_label: 'ORO', stage_kind: 'LLAVE' }),
      row({ match_id: 'p1', round_id: 'p1', round_number: 1, round_name: 'Semifinal', stage_name: 'Llave', group_label: 'PLATA', stage_kind: 'LLAVE' }),
    ]);
    expect(rounds.map((r) => r.name)).toEqual(['Fecha 1', 'Fecha 2', 'Cuartos · Oro', 'Semifinal · Plata']);
  });
});

describe('checkinWindow', () => {
  const at = '2026-12-12T20:00:00.000Z';
  it('sin horario no hay check-in', () => {
    expect(checkinWindow(null, new Date(at))).toBe('SIN_HORARIO');
  });
  it('abre 60 minutos antes y cierra 30 después', () => {
    expect(checkinWindow(at, new Date('2026-12-12T18:59:00.000Z'))).toBe('ANTES');
    expect(checkinWindow(at, new Date('2026-12-12T19:00:00.000Z'))).toBe('ABIERTO');
    expect(checkinWindow(at, new Date('2026-12-12T20:30:00.000Z'))).toBe('ABIERTO');
    expect(checkinWindow(at, new Date('2026-12-12T20:31:00.000Z'))).toBe('CERRADO');
  });
});

describe('sanctionText', () => {
  it('describe cada tipo de sanción', () => {
    expect(sanctionText({ kind: 'SUSPENSION', matches: 2, remaining: 1, points: null })).toBe('Suspendido 2 fechas · le queda 1');
    expect(sanctionText({ kind: 'SUSPENSION', matches: 1, remaining: 0, points: null })).toBe('Suspendido 1 fecha · cumplida');
    expect(sanctionText({ kind: 'PUNTOS', matches: null, remaining: null, points: 3 })).toBe('Quita de 3 puntos');
    expect(sanctionText({ kind: 'PUNTOS', matches: null, remaining: null, points: 1 })).toBe('Quita de 1 punto');
    expect(sanctionText({ kind: 'EXPULSION', matches: null, remaining: null, points: null })).toBe('Expulsado del torneo');
  });
});

describe('errores de la etapa 3', () => {
  it('traduce los códigos nuevos', () => {
    expect(getTournamentErrorMessage({ message: 'CAPTAINS_DISABLED' })).toMatch(/organizador/);
    expect(getTournamentErrorMessage({ message: 'PLAYER_NOT_IN_TEAM' })).toMatch(/tu equipo/);
    expect(getTournamentErrorMessage({ message: 'TOO_FAR' })).toMatch(/cancha/);
    expect(getTournamentErrorMessage({ message: 'REPLACEMENT_HAS_MATCHES' })).toMatch(/partidos/);
    expect(getTournamentErrorMessage({ message: 'USER_NOT_FOUND' })).toMatch(/usuario/);
  });
});

describe('parseShirtNumber', () => {
  it('acepta de 0 a 999 (hay equipos con la 100)', () => {
    expect(parseShirtNumber('10')).toBe(10);
    expect(parseShirtNumber('100')).toBe(100);
    expect(parseShirtNumber('')).toBeNull();
    expect(parseShirtNumber('1000')).toBeNull();
  });
});

describe('documentErrorCode', () => {
  it('acepta vacío, mayores y extranjeros', () => {
    expect(documentErrorCode('')).toBeNull();
    expect(documentErrorCode('48.499.999')).toBeNull();
    expect(documentErrorCode('95111222')).toBeNull();
  });
  it('frena los que pueden ser de un menor', () => {
    expect(documentErrorCode('48500000')).toBe('DOCUMENT_MAYBE_MINOR');
    expect(documentErrorCode('60111222')).toBe('DOCUMENT_MAYBE_MINOR');
  });
  it('frena los mal escritos', () => {
    expect(documentErrorCode('123')).toBe('INVALID_DOCUMENT');
  });
});

describe('parseDocument', () => {
  it('deja solo los números y acepta vacío', () => {
    expect(parseDocument(' 12.345.678 ')).toBe('12345678');
    expect(parseDocument('')).toBe('');
  });
  it('avisa con null si no tiene entre 6 y 9 números', () => {
    expect(parseDocument('123')).toBeNull();
    expect(parseDocument('1234567890')).toBeNull();
    expect(parseDocument('abc')).toBeNull();
  });
  it('traduce el error de la base', () => {
    expect(getTournamentErrorMessage({ message: 'INVALID_DOCUMENT' })).toMatch(/DNI/);
  });
});

describe('splitMyTournaments', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('pone los míos arriba sin cambiar el orden', () => {
    expect(splitMyTournaments(rows, { c: 'SIGUE', a: 'JUEGA' })).toEqual([
      { title: 'Tus torneos', data: [{ id: 'a' }, { id: 'c' }] },
      { title: 'Más torneos', data: [{ id: 'b' }] },
    ]);
  });
  it('sin ninguno mío no muestra títulos', () => {
    expect(splitMyTournaments(rows, {})).toEqual([{ title: '', data: rows }]);
    expect(splitMyTournaments([], {})).toEqual([]);
  });
  it('si son todos míos no deja un bloque vacío', () => {
    expect(splitMyTournaments([{ id: 'a' }], { a: 'SIGUE' })).toEqual([{ title: 'Tus torneos', data: [{ id: 'a' }] }]);
  });
});

describe('código de reclamo ya usado', () => {
  it('a quien está en el equipo le dice que ya es suyo', () => {
    const a = usedClaimCodeAlert({ team_name: 'Los Pibes', is_member: true });
    expect(a.title).toBe('Ese equipo ya es tuyo');
    expect(a.message).toContain('Ya estás en Los Pibes');
  });

  it('a otra persona le dice que se lo pida al capitán', () => {
    const a = usedClaimCodeAlert({ team_name: 'Los Pibes', is_member: false });
    expect(a.title).toBe('Ese código ya se usó');
    expect(a.message).toContain('Los Pibes ya tiene capitán');
  });

  it('un código desconocido recuerda dónde está el equipo ya reclamado', () => {
    expect(getTournamentErrorMessage({ message: 'INVALID_CLAIM_CODE' })).toContain('«Mis equipos»');
  });
});
