import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EntrySanctions } from './EntrySanctions';
import type { EntrySanctionRow } from '@/lib/tournaments-api';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));

const row = (over: Partial<EntrySanctionRow>) =>
  ({ id: '1', kind: 'SUSPENSION', player_id: 'p', player_name: 'Nico G.', matches: 2, served: 0, remaining: 2, points: null, reason: 'Roja', ...over }) as EntrySanctionRow;

describe('EntrySanctions', () => {
  it('muestra quién, cuántas fechas y el motivo', () => {
    render(<EntrySanctions rows={[row({})]} />);
    expect(screen.getByText('Nico G.')).toBeTruthy();
    expect(screen.getByText('Suspendido 2 fechas · le queda 2')).toBeTruthy();
    expect(screen.getByText('Motivo: Roja')).toBeTruthy();
  });

  it('una quita de puntos es de todo el equipo y puede no tener motivo', () => {
    render(<EntrySanctions rows={[row({ kind: 'PUNTOS', points: 3, player_name: undefined, reason: undefined })]} />);
    expect(screen.getByText('Todo el equipo')).toBeTruthy();
    expect(screen.getByText('Quita de 3 puntos')).toBeTruthy();
    expect(screen.queryByText(/Motivo/)).toBeNull();
  });

  it('sin sanciones no ocupa lugar', () => {
    const { container } = render(<EntrySanctions rows={[]} />);
    expect(container.textContent).toBe('');
  });
});
