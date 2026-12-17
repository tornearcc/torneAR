import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { setTournamentFollow } from '@/lib/tournaments-api';
import { FollowButton } from './FollowButton';

vi.mock('@/lib/tournaments-api', () => ({ setTournamentFollow: vi.fn() }));
const follow = vi.mocked(setTournamentFollow);

describe('FollowButton', () => {
  beforeEach(() => follow.mockReset());

  it('sigue con un toque', async () => {
    follow.mockResolvedValue({ data: null, error: null } as never);
    const onChange = vi.fn();
    render(<FollowButton tournamentId="t1" following={false} onChange={onChange} onError={vi.fn()} />);
    fireEvent.click(screen.getByText('Seguir torneo'));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(true));
    expect(follow).toHaveBeenCalledWith('t1', true);
  });

  it('deja de seguir con un toque', async () => {
    follow.mockResolvedValue({ data: null, error: null } as never);
    const onChange = vi.fn();
    render(<FollowButton tournamentId="t1" following onChange={onChange} onError={vi.fn()} />);
    fireEvent.click(screen.getByText('Siguiendo'));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(false));
  });

  it('si falla avisa y no cambia', async () => {
    follow.mockResolvedValue({ data: null, error: 'Sin conexión' } as never);
    const onChange = vi.fn();
    const onError = vi.fn();
    render(<FollowButton tournamentId="t1" following={false} onChange={onChange} onError={onError} />);
    fireEvent.click(screen.getByText('Seguir torneo'));
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Sin conexión'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
