import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { NextStepCard } from './NextStepCard';

// TeamShield arrastra expo-image (y expo), que el runtime jsdom no carga; acá no se prueba el escudo.
vi.mock('@/components/ui/TeamShield', () => ({ TeamShield: () => null }));

describe('NextStepCard (rediseño etapa 1)', () => {
  it('sin equipo: «Sumate a un equipo» y «Tengo un código» lleva a unirse', () => {
    const onAction = vi.fn();
    render(<NextStepCard next={{ kind: 'JOIN_TEAM' }} onAction={onAction} />);
    expect(screen.getByText('Sumate a un equipo')).toBeTruthy();
    fireEvent.click(screen.getByText('Tengo un código'));
    expect(onAction).toHaveBeenCalledWith('join_code');
    fireEvent.click(screen.getByText('Armar el mío'));
    expect(onAction).toHaveBeenCalledWith('team_create');
  });

  it('equipo incompleto: cuántos son y cuántos faltan', () => {
    const onAction = vi.fn();
    render(
      <NextStepCard
        next={{ kind: 'COMPLETE_TEAM', team: { id: 't1', name: 'Los Pibes', inviteCode: 'K7P2QX', shieldUrl: null, members: 2, needed: 5, format: 'FUTBOL_7' } }}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Completá Los Pibes')).toBeTruthy();
    expect(screen.getByText('Te faltan 3 para poder jugar un F7. El día del partido podés sumar un invitado.')).toBeTruthy();
    expect(screen.getAllByText('+')).toHaveLength(3);
    fireEvent.click(screen.getByText('Invitar a mis amigos'));
    expect(onAction).toHaveBeenCalledWith('invite');
    fireEvent.click(screen.getByText('Copiar'));
    expect(onAction).toHaveBeenCalledWith('copy_code');
  });

  it('equipo incompleto con jugadores libres en su zona: botón para verlos', () => {
    const onAction = vi.fn();
    render(
      <NextStepCard
        next={{ kind: 'COMPLETE_TEAM', team: { id: 't1', name: 'Los Pibes', inviteCode: 'K7P2QX', shieldUrl: null, members: 1, needed: 3, format: 'FUTBOL_5', zone: 'Palermo', playersLookingInZone: 4 } }}
        onAction={onAction}
      />,
    );
    fireEvent.click(screen.getByText('Ver 4 jugadores de Palermo que buscan equipo'));
    expect(onAction).toHaveBeenCalledWith('find_players');
  });

  it('sin jugadores libres en la zona, no hay botón', () => {
    render(
      <NextStepCard
        next={{ kind: 'COMPLETE_TEAM', team: { id: 't1', name: 'Los Pibes', inviteCode: 'K7P2QX', shieldUrl: null, members: 1, needed: 3, format: 'FUTBOL_5', zone: 'Palermo', playersLookingInZone: 0 } }}
        onAction={vi.fn()}
      />,
    );
    expect(screen.queryByText(/que busca/)).toBeNull();
  });

  it('próxima fecha de un torneo: nombre del torneo y nada que acordar', () => {
    const side = (id: string, name: string) => ({ id, name, shieldUrl: null, eloRating: 1000 });
    render(
      <NextStepCard
        next={{ kind: 'NEXT_MATCH', match: { id: 'm1', status: 'PENDIENTE', matchType: 'AMISTOSO', scheduledAt: '2026-12-20T18:00:00Z', format: 'FUTBOL_7', teamA: side('t1', 'Los Pibes'), teamB: side('t2', 'Rival'), myTeamId: 't1', tournamentId: 'tor1', tournamentName: 'Copa Barrio' } }}
        onAction={vi.fn()}
      />,
    );
    expect(screen.getByText('Próxima fecha · Copa Barrio')).toBeTruthy();
    expect(screen.queryByText(/Falta acordar/)).toBeNull();
  });

  it('equipo listo: «Buscar rival»', () => {
    const onAction = vi.fn();
    render(<NextStepCard next={{ kind: 'FIND_RIVAL' }} onAction={onAction} />);
    fireEvent.click(screen.getByText('Buscar rival'));
    expect(onAction).toHaveBeenCalledWith('find_rival');
  });

  it('una acción pendiente muestra su texto y «Ver»', () => {
    const onAction = vi.fn();
    render(
      <NextStepCard
        next={{ kind: 'MATCH_ACTION', action: { type: 'CHALLENGE_RECEIVED', count: 1, label: '1 desafío recibido', matchId: null } }}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('1 desafío recibido')).toBeTruthy();
    fireEvent.click(screen.getByText('Ver'));
    expect(onAction).toHaveBeenCalledWith('pending');
  });
});
