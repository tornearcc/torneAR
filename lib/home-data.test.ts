import { describe, it, expect, vi } from 'vitest';
import { buildPendingActions, fetchIncompleteCaptainTeam, keepUpcomingMatches, marketApplicationInput, resolveProposalState } from './home-data';
import { supabase } from '@/lib/supabase';
import { createQueryBuilder } from '@/lib/test-utils/supabase-mock';

// home-data importa el cliente real sólo para `fetchHomeViewData`; lo que se
// prueba acá es la parte pura (D12), pero el import se resuelve igual.
vi.mock('@/lib/supabase', () => ({
  supabase: { from: vi.fn() },
}));
// Mismo motivo: `Logger` arrastra `react-native`, que el runtime `node` de
// estos tests no puede parsear.
vi.mock('@/lib/logger', () => ({
  Logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

describe('postulaciones del Mercado en Inicio (26/11)', () => {
  it('dice quién espera según el lado del aviso', () => {
    const [team, player] = buildPendingActions([
      marketApplicationInput([{ id: 'a1', post_id: 'p1' }, { id: 'a2', post_id: 'p1' }], 'TEAM'),
      marketApplicationInput([{ id: 'a3', post_id: 'p2' }], 'PLAYER'),
    ]);
    expect(team.label).toBe('2 jugadores quieren sumarse a tu equipo');
    expect(player.label).toBe('1 equipo te quiere sumar');
  });

  it('con un solo aviso guarda cuál, para abrir su lista directo', () => {
    const [a] = buildPendingActions([marketApplicationInput([{ id: 'a1', post_id: 'p1' }, { id: 'a2', post_id: 'p1' }], 'TEAM')]);
    expect(a).toMatchObject({ postType: 'TEAM', postId: 'p1' });
  });

  it('con varios avisos no hay atajo: va al Mercado', () => {
    const [a] = buildPendingActions([marketApplicationInput([{ id: 'a1', post_id: 'p1' }, { id: 'a2', post_id: 'p2' }], 'TEAM')]);
    expect(a.postId).toBeNull();
  });

  it('sin postulaciones no aparece', () => {
    expect(buildPendingActions([marketApplicationInput([], 'PLAYER')])).toHaveLength(0);
  });
});

describe('keepUpcomingMatches (torneos en Inicio)', () => {
  const now = new Date('2026-12-15T12:00:00Z').getTime();
  const row = (status: 'CONFIRMADO' | 'PENDIENTE' | 'EN_VIVO', scheduled_at: string | null, tournament_id: string | null = 'tor1') => ({ status, scheduled_at, tournament_id });

  it('saca los de torneo sin día o ya jugados sin resultado', () => {
    expect(keepUpcomingMatches([row('CONFIRMADO', '2026-12-13T15:00:00Z'), row('PENDIENTE', null)], now)).toEqual([]);
  });
  it('deja la próxima fecha, el que recién empezó y el que está en vivo', () => {
    const rows = [row('CONFIRMADO', '2026-12-20T15:00:00Z'), row('CONFIRMADO', '2026-12-15T10:00:00Z'), row('EN_VIVO', '2026-12-15T08:00:00Z')];
    expect(keepUpcomingMatches(rows, now)).toEqual(rows);
  });
  it('no toca los partidos comunes', () => {
    const rows = [row('CONFIRMADO', '2026-12-13T15:00:00Z', null), row('PENDIENTE', null, null)];
    expect(keepUpcomingMatches(rows, now)).toEqual(rows);
  });
});

describe('buildPendingActions (D12)', () => {
  it('descarta las señales en cero: la bandeja no muestra "0 desafíos"', () => {
    const actions = buildPendingActions([
      { type: 'DISPUTE', count: 0 },
      { type: 'TEAM_REQUEST', count: 2 },
    ]);

    expect(actions).toHaveLength(1);
    expect(actions[0].type).toBe('TEAM_REQUEST');
  });

  // El orden es de producto: primero lo que se cierra solo si nadie actúa.
  it('ordena por urgencia, no por el orden en que llegan los conteos', () => {
    const actions = buildPendingActions([
      { type: 'MARKET_APPLICATION', count: 1 },
      { type: 'TEAM_REQUEST', count: 1 },
      { type: 'LIVE_RESULT', count: 1 },
      { type: 'MATCH_PROPOSAL', count: 1 },
    ]);

    expect(actions.map((a) => a.type)).toEqual([
      'LIVE_RESULT',
      'MATCH_PROPOSAL',
      'TEAM_REQUEST',
      'MARKET_APPLICATION',
    ]);
  });

  it('usa singular con 1 y plural con más', () => {
    expect(buildPendingActions([{ type: 'MATCH_PROPOSAL', count: 1 }])[0].label).toBe(
      '1 propuesta de partido esperando tu respuesta',
    );
    expect(buildPendingActions([{ type: 'MATCH_PROPOSAL', count: 3 }])[0].label).toBe(
      '3 propuestas de partido esperando tu respuesta',
    );
  });

  it('cubre las cuatro señales nuevas de D12', () => {
    const actions = buildPendingActions([
      { type: 'LIVE_RESULT', count: 1 },
      { type: 'MATCH_PROPOSAL', count: 1 },
      { type: 'CANCELLATION_REQUEST', count: 1 },
      { type: 'MARKET_APPLICATION', count: 1 },
    ]);

    expect(actions).toHaveLength(4);
    for (const action of actions) {
      expect(action.label.length).toBeGreaterThan(0);
    }
  });

  // El atajo directo al partido sólo puede existir cuando no hay ambigüedad:
  // con dos propuestas pendientes, entrar a una de las dos sería arbitrario.
  it('conserva el matchId sólo cuando la acción es única', () => {
    expect(buildPendingActions([{ type: 'DISPUTE', count: 1, matchId: 'm-1' }])[0].matchId).toBe(
      'm-1',
    );
    expect(
      buildPendingActions([{ type: 'DISPUTE', count: 2, matchId: 'm-1' }])[0].matchId,
    ).toBeNull();
  });

  it('deja el matchId en null cuando la señal no apunta a un partido', () => {
    expect(buildPendingActions([{ type: 'TEAM_REQUEST', count: 1 }])[0].matchId).toBeNull();
  });
});

describe('fetchIncompleteCaptainTeam (rediseño etapa 1)', () => {
  const from = vi.mocked(supabase.from);
  const fila = (id: string, format: string, extra: Record<string, unknown> = {}) => ({
    id, name: `Equipo ${id}`, invite_code: 'AB12CD34', is_active: true, preferred_format: format, shield_url: null, ...extra,
  });

  // format_rules y app_settings como en producción (F5 arranca con 4, F7 con 6;
  // 1 lugar de invitado): para jugar hacen falta 3 en F5 y 5 en F7.
  function mockTables(members: { team_id: string }[], teams: unknown, teamError: unknown = null) {
    from.mockImplementation(((table: string) => {
      if (table === 'team_members') return createQueryBuilder({ data: members, error: null });
      if (table === 'format_rules')
        return createQueryBuilder({
          data: [{ format: 'FUTBOL_5', min_players_to_start: 4 }, { format: 'FUTBOL_7', min_players_to_start: 6 }],
          error: null,
        });
      if (table === 'app_settings') return createQueryBuilder({ data: { value: '1' }, error: null });
      if (table === 'market_player_posts') return createQueryBuilder({ data: null, error: null, count: 4 } as never);
      return createQueryBuilder({ data: teams, error: teamError });
    }) as never);
  }

  it('sin equipos que gestione (solo jugador), ni consulta', async () => {
    from.mockClear();
    expect(await fetchIncompleteCaptainTeam('p1', [])).toBeNull();
    expect(from).not.toHaveBeenCalled();
  });

  // Embudo 10/12: la meta es la que pide el servidor para confirmar un partido
  // (3 en F5), no el F5 completo. Con 3 ya pueden jugar: Inicio pasa a «Buscá rival».
  it('un F5 con 2 jugadores está incompleto: 2 de 3 para jugar', async () => {
    mockTables([{ team_id: 't1' }, { team_id: 't1' }], [fila('t1', 'FUTBOL_5', { zone: 'Palermo' })]);
    expect(await fetchIncompleteCaptainTeam('p1', ['t1'])).toEqual({
      id: 't1', name: 'Equipo t1', inviteCode: 'AB12CD34', shieldUrl: null, members: 2, needed: 3, format: 'FUTBOL_5',
      zone: 'Palermo', playersLookingInZone: 4,
    });
  });

  it('sin zona no cuenta jugadores libres', async () => {
    mockTables([{ team_id: 't1' }], [fila('t1', 'FUTBOL_5')]);
    expect(await fetchIncompleteCaptainTeam('p1', ['t1'])).toMatchObject({ zone: null, playersLookingInZone: 0 });
  });

  it('con 3 en un F5 ya pueden jugar: no está incompleto', async () => {
    mockTables(Array.from({ length: 3 }, () => ({ team_id: 't1' })), [fila('t1', 'FUTBOL_5')]);
    expect(await fetchIncompleteCaptainTeam('p1', ['t1'])).toBeNull();
  });

  it('un equipo dado de baja no cuenta', async () => {
    mockTables([{ team_id: 't1' }], [fila('t1', 'FUTBOL_5', { is_active: false })]);
    expect(await fetchIncompleteCaptainTeam('p1', ['t1'])).toBeNull();
  });

  it('con varios incompletos, el que tiene menos lugares por llenar', async () => {
    mockTables(
      [{ team_id: 't1' }, ...Array.from({ length: 4 }, () => ({ team_id: 't2' }))],
      [fila('t1', 'FUTBOL_5'), fila('t2', 'FUTBOL_7')],
    );
    expect((await fetchIncompleteCaptainTeam('p1', ['t1', 't2']))?.id).toBe('t2');
  });

  it('un error no frena la Home: null', async () => {
    mockTables([{ team_id: 't1' }], null, { message: 'boom' });
    expect(await fetchIncompleteCaptainTeam('p1', ['t1'])).toBeNull();
  });
});

describe('propuesta de un partido pendiente (P3-52)', () => {
  const match = { id: 'm1', status: 'PENDIENTE' as const, team_a_id: 't1', team_b_id: 't2' };
  const mine = new Set(['t1']);
  const proposal = (from_team_id: string) => ({ id: 'pr', match_id: 'm1', from_team_id });

  it('sin ninguna propuesta abierta, me toca proponer', () => {
    expect(resolveProposalState(match, [], [], mine)).toBe('MISSING');
    expect(resolveProposalState(match, [{ id: 'x', match_id: 'otro', from_team_id: 't1' }], [], mine)).toBe('MISSING');
  });

  it('con la mía enviada, espera al rival; la del rival va por otro aviso', () => {
    expect(resolveProposalState(match, [proposal('t1')], [], mine)).toBe('SENT');
    expect(resolveProposalState(match, [proposal('t2')], [], mine)).toBeUndefined();
  });

  it('no pide proponer con el partido confirmado ni con una cancelación en curso', () => {
    expect(resolveProposalState({ ...match, status: 'CONFIRMADO' }, [], [], mine)).toBeUndefined();
    expect(resolveProposalState(match, [], [{ id: 'c', match_id: 'm1', requested_by_team_id: 't1' }], mine)).toBeUndefined();
  });
});
