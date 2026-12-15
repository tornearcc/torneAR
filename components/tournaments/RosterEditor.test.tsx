import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { RosterEditor } from './RosterEditor';
import type { EntryRoster, RosterPlayer } from '@/lib/schemas/tournament';

const player = (p: Partial<RosterPlayer>): RosterPlayer => ({
  player_id: 'p1',
  display_name: 'Nico Gómez',
  shirt_number: 9,
  profile_id: null,
  left: false,
  has_history: false,
  has_document: false,
  document: null,
  goals: 0,
  ...p,
});

function show(roster: Partial<EntryRoster>) {
  render(
    <RosterEditor
      roster={{
        access: 'CAPITAN',
        team_name: 'Alfa',
        roster_open: true,
        min_roster: null,
        max_roster: null,
        uses_documents: true,
        players: [player({})],
        members: [{ profile_id: 'm1', name: 'Tito Díaz', username: 'tito' }],
        ...roster,
      }}
      onAdd={vi.fn()}
      onAddMember={vi.fn()}
      onUpdate={vi.fn()}
      onRemove={vi.fn()}
      onRestore={vi.fn()}
    />,
  );
}

describe('RosterEditor', () => {
  it('el capitán suma integrantes y solo ve que el DNI está cargado', () => {
    show({ players: [player({ has_document: true })] });
    expect(screen.getByLabelText('Sumar a Tito Díaz al plantel')).toBeTruthy();
    expect(screen.getByText(/DNI cargado/)).toBeTruthy();
  });

  it('con el máximo completo, el capitán no suma pero sí edita', () => {
    show({ max_roster: 1 });
    expect(screen.queryByLabelText('Sumar a Tito Díaz al plantel')).toBeNull();
    expect(screen.queryByLabelText('Nombre del jugador')).toBeNull();
    expect(screen.getByLabelText('Editar a Nico Gómez')).toBeTruthy();
  });

  it('el organizador puede pasarse del máximo', () => {
    show({ access: 'STAFF', max_roster: 1 });
    expect(screen.getByLabelText('Nombre del jugador')).toBeTruthy();
  });

  it('cerrado, solo se mira', () => {
    show({ access: 'CERRADO', players: [player({}), player({ player_id: 'p2', display_name: 'Leo Paz', left: true })] });
    expect(screen.queryByLabelText('Editar a Nico Gómez')).toBeNull();
    expect(screen.queryByLabelText('Volver a sumar a Leo Paz')).toBeNull();
    expect(screen.getByText('Leo Paz')).toBeTruthy();
  });
});
