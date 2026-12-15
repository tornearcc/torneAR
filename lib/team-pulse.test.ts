import { describe, expect, it, vi } from 'vitest';
import { pulseResult, startOfTodayAR, trendOf } from './team-pulse';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('startOfTodayAR', () => {
  it('a la noche sigue siendo el mismo día en Argentina aunque en UTC ya sea mañana', () => {
    expect(startOfTodayAR(new Date('2026-12-16T01:30:00Z'))).toBe('2026-12-15T03:00:00.000Z');
    expect(startOfTodayAR(new Date('2026-12-16T03:00:00Z'))).toBe('2026-12-16T03:00:00.000Z');
  });
});

describe('pulseResult', () => {
  const match = (status: string, gf: number, ga: number) => ({
    status, team_a_id: 'a',
    match_results: [{ team_id: 'a', goals_scored: gf, goals_against: ga }, { team_id: 'b', goals_scored: ga, goals_against: gf }],
  });
  it('mira el partido desde el lado del equipo', () => {
    expect(pulseResult('a', match('FINALIZADO', 3, 1))).toBe('V');
    expect(pulseResult('b', match('FINALIZADO', 3, 1))).toBe('D');
    expect(pulseResult('b', match('FINALIZADO', 2, 2))).toBe('E');
  });
  it('W.O. y resultado sin cargar', () => {
    expect(pulseResult('a', { ...match('WO_A', 0, 0), match_results: [] })).toBe('V');
    expect(pulseResult('b', { ...match('WO_A', 0, 0), match_results: [] })).toBe('D');
    expect(pulseResult('a', { ...match('FINALIZADO', 0, 0), match_results: [] })).toBeNull();
  });
});

it('trendOf: subió, igual, bajó', () => {
  expect([trendOf(12), trendOf(0), trendOf(-5)]).toEqual(['up', 'same', 'down']);
});
