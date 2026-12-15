import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { TransferOriginDialog } from './TransferOriginDialog';

const teams = [
  { id: 't1', name: 'Los Pibes', role: 'JUGADOR' },
  { id: 't2', name: 'La Banda', role: 'CAPITAN' },
];

function setup() {
  const onConfirm = vi.fn();
  const props = { targetTeamName: 'Nuevo FC', teams, onCancel: vi.fn(), onConfirm };
  const view = render(<TransferOriginDialog visible {...props} />);
  return { onConfirm, props, ...view };
}

describe('TransferOriginDialog (P3-52)', () => {
  it('tocar una opción no ejecuta nada: hay que confirmar', () => {
    const { onConfirm } = setup();
    fireEvent.click(screen.getByText('Dejo Los Pibes'));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Confirmar'));
    expect(onConfirm).toHaveBeenCalledWith('t1');
  });

  it('se puede cambiar la elección antes de confirmar', () => {
    const { onConfirm } = setup();
    fireEvent.click(screen.getByText('Dejo Los Pibes'));
    fireEvent.click(screen.getByText('No dejo ningún equipo'));
    fireEvent.click(screen.getByText('Confirmar'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith(null);
  });

  it('sin elegir, o eligiendo un equipo que capitaneás, no confirma', () => {
    const { onConfirm } = setup();
    fireEvent.click(screen.getByText('Confirmar'));
    fireEvent.click(screen.getByText('Dejo La Banda'));
    fireEvent.click(screen.getByText('Confirmar'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('al reabrirlo arranca sin nada elegido', () => {
    const { onConfirm, props, rerender } = setup();
    fireEvent.click(screen.getByText('Dejo Los Pibes'));
    rerender(<TransferOriginDialog visible={false} {...props} />);
    rerender(<TransferOriginDialog visible {...props} />);
    fireEvent.click(screen.getByText('Confirmar'));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
