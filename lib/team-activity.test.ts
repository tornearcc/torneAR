import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc, warn } = vi.hoisted(() => ({ rpc: vi.fn(), warn: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }));
vi.mock('@/lib/logger', () => ({ Logger: { warn, info: vi.fn(), error: vi.fn() } }));

import { activityLabel, fetchTeamActivity } from './team-activity';

describe('activityLabel', () => {
  it('nombra a los activos y no marca al inactivo', () => {
    expect(activityLabel('HOY')).toBe('Activo hoy');
    expect(activityLabel('SEMANA')).toBe('Activo esta semana');
    expect(activityLabel('INACTIVO')).toBeNull();
    expect(activityLabel(null)).toBeNull();
  });
});

describe('fetchTeamActivity', () => {
  beforeEach(() => vi.clearAllMocks());

  it('devuelve la franja', async () => {
    rpc.mockResolvedValue({ data: 'INACTIVO', error: null });
    expect(await fetchTeamActivity('t')).toBe('INACTIVO');
    expect(rpc).toHaveBeenCalledWith('get_team_activity', { p_team_id: 't' });
  });

  it('si falla no inventa: null y sin frenar el desafío', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } });
    expect(await fetchTeamActivity('t')).toBeNull();
    expect(warn).toHaveBeenCalled();
  });
});
