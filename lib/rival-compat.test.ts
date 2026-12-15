import { describe, expect, it, vi } from 'vitest';
import type { RivalPost } from './rival-posts-api';
import { applyRivalFilters, compatibility, daysLabel, NO_RIVAL_FILTERS, rankRivalPosts, slotsLabel } from './rival-compat';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

const post = (over: Partial<RivalPost> = {}): RivalPost => ({
  teamId: 't', teamName: 'Rival', shieldUrl: null, teamZone: 'Palermo', category: 'HOMBRES', format: 'FUTBOL_5',
  days: [6, 0], timeSlots: ['TARDE'], matchDate: null, matchTime: null, whenLabel: '', postZone: 'Palermo',
  venueId: null, venueName: null, matchTypePref: 'AMBOS', note: null, publishedAt: '', expiresAt: '', alertedCount: 0,
  distanceKm: 0, eloRating: 1000, matchesPlayed: 0, memberCount: 5, isOwn: false, ...over,
});
const mine = post({ teamId: 'yo', isOwn: true });

describe('compatibility', () => {
  it('todo igual es 100', () => {
    expect(compatibility(mine, post())).toBe(100);
  });
  it('otra modalidad o sin distancia: no hay %', () => {
    expect(compatibility(mine, post({ format: 'FUTBOL_8' }))).toBeNull();
    expect(compatibility(mine, post({ distanceKm: null }))).toBeNull();
  });
  it('sin días en común no suman ni los días ni el horario', () => {
    expect(compatibility(mine, post({ days: [1, 2] }))).toBe(60);
  });
  it('lejos, otro horario, otro nivel y otro tipo restan', () => {
    const other = post({ distanceKm: 40, timeSlots: ['NOCHE'], eloRating: 1500, matchTypePref: 'AMISTOSO' });
    expect(compatibility({ ...mine, matchTypePref: 'RANKING' }, other)).toBe(55);
  });
  it('una fecha puntual cuenta como su día de la semana', () => {
    expect(compatibility(mine, post({ matchDate: '2026-12-19', matchTime: '17:00:00', days: [] }))).toBe(100);
    expect(compatibility(post({ matchDate: '2026-12-19' }), post({ matchDate: '2026-12-26' }))).toBe(60);
  });
});

describe('rankRivalPosts', () => {
  const near = post({ teamId: 'a', teamName: 'Atlético Ñandú', distanceKm: 2, days: [1] });
  const far = post({ teamId: 'b', teamName: 'Barrio', distanceKm: 10 });
  const f8 = post({ teamId: 'c', teamName: 'Ocho', distanceKm: 0, format: 'FUTBOL_8' });
  const ids = (r: ReturnType<typeof rankRivalPosts>) => r.items.map((i) => i.post.teamId);

  it('compatibilidad: primero el que más coincide, sin otras modalidades', () => {
    const r = rankRivalPosts([near, far, f8], mine, 'COMPAT');
    expect(ids(r)).toEqual(['b', 'a']);
    expect(r.hidden).toBe(1);
  });
  it('sin publicación propia: todos, por distancia y sin %', () => {
    const r = rankRivalPosts([near, far, f8], null, 'COMPAT');
    expect(ids(r)).toEqual(['c', 'a', 'b']);
    expect(r.items.every((i) => i.compat === null)).toBe(true);
  });
  it('nombre: sin importar tildes ni mayúsculas', () => {
    expect(ids(rankRivalPosts([near, far, f8], mine, 'NAME', 'atletico Ñ'))).toEqual(['a']);
  });
});

describe('applyRivalFilters', () => {
  it('combina día, modalidad, horario, tipo, cancha y nivel', () => {
    const ok = post({ teamId: 'ok', venueName: 'Cancha', matchTypePref: 'RANKING', eloRating: 1100 });
    const rest = [
      post({ venueName: null }),
      post({ venueName: 'X', timeSlots: ['NOCHE'] }),
      post({ venueName: 'X', eloRating: 1400 }),
      post({ venueName: 'X', matchTypePref: 'AMISTOSO' }),
      post({ venueName: 'X', days: [1] }),
    ];
    const filters = { format: 'FUTBOL_5' as const, slots: ['TARDE' as const], matchType: 'RANKING' as const, withVenue: true, similarLevel: true };
    expect(applyRivalFilters([ok, ...rest], filters, ['Sábado'], 1000).map((p) => p.teamId)).toEqual(['ok']);
    expect(applyRivalFilters(rest, NO_RIVAL_FILTERS, [], null)).toHaveLength(5);
  });
});

it('textos de días y horarios', () => {
  expect(daysLabel(post())).toBe('Sáb y dom');
  expect(daysLabel(post({ matchDate: '2026-12-19' }))).toBe('Sáb 19/12');
  expect(slotsLabel(post({ timeSlots: ['NOCHE', 'TARDE'] }))).toBe('Tarde y noche');
  expect(slotsLabel(post({ timeSlots: [] }))).toBe('Cualquier horario');
  expect(slotsLabel(post({ matchDate: '2026-12-19', matchTime: '21:30:00' }))).toBe('21:30');
});
