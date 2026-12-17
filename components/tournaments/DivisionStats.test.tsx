import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DivisionStats } from './DivisionStats';
import type { ScorerRow, StatRow } from './types';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/components/ui/TeamShield', () => ({ TeamShield: () => null }));

const stat = (over: Partial<StatRow>) =>
  ({ kind: 'VALLA', position: 1, team_id: 't1', team_name: 'Alfa', shield_url: null, total: 3, played: 2, ...over }) as StatRow;
const scorer = { position: 1, player_id: 'p9', display_name: 'Leo M.', team_id: 't1', team_name: 'Alfa', goals: 4 } as ScorerRow;

describe('DivisionStats', () => {
  it('muestra solo los bloques con datos', () => {
    render(<DivisionStats stats={[stat({})]} scorers={[]} />);
    expect(screen.getByText('Valla menos vencida')).toBeTruthy();
    expect(screen.queryByText('Figuras')).toBeNull();
    expect(screen.queryByText('Goleadores')).toBeNull();
    expect(screen.queryByText('Fair play')).toBeNull();
  });

  it('la valla es el promedio, con el detalle abajo', () => {
    render(<DivisionStats stats={[stat({}), stat({ team_id: 't2', team_name: 'Beta', position: 2, total: 1, played: 1 })]} scorers={[]} />);
    expect(screen.getByText('1,5')).toBeTruthy();
    expect(screen.getByText('3 goles en 2 partidos')).toBeTruthy();
    expect(screen.getByText('1 gol en 1 partido')).toBeTruthy();
  });

  it('suma figuras, goleadores y fair play cuando hay', () => {
    render(
      <DivisionStats
        stats={[
          stat({ kind: 'FIGURA', player_id: 'p1', player_name: 'Nico G.', total: 2 }),
          stat({ kind: 'FAIR_PLAY', total: 0 }),
        ]}
        scorers={[scorer]}
      />
    );
    expect(screen.getByText('Nico G.')).toBeTruthy();
    expect(screen.getByText('Leo M.')).toBeTruthy();
    expect(screen.getByText('Fair play')).toBeTruthy();
  });

  it('sin nada cargado lo explica', () => {
    render(<DivisionStats stats={[]} scorers={[]} />);
    expect(screen.getByText('TODAVÍA NO HAY ESTADÍSTICAS')).toBeTruthy();
  });
});
