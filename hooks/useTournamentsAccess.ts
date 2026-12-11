import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { canSeeTournaments, isTournamentOrganizer } from '@/lib/tournaments-api';

export interface TournamentsAccess {
  /** Ve los torneos: tiene la función «torneos» o el módulo ya es público. */
  canSee: boolean;
  /** Puede crear torneos (tabla tournament_organizers, o admin). */
  isOrganizer: boolean;
  loading: boolean;
}

/**
 * Cache por perfil durante la sesión: la habilitación cambia muy de vez en
 * cuando (la da un admin), así que no vale la pena preguntarla en cada foco.
 */
const cache = new Map<string, Omit<TournamentsAccess, 'loading'>>();

export function useTournamentsAccess(): TournamentsAccess {
  const { profile } = useAuth();
  const profileId = profile?.id ?? null;
  const cached = profileId ? cache.get(profileId) : undefined;
  const [state, setState] = useState<TournamentsAccess>(
    cached ? { ...cached, loading: false } : { canSee: false, isOrganizer: false, loading: profileId !== null }
  );

  useEffect(() => {
    if (!profileId) {
      setState({ canSee: false, isOrganizer: false, loading: false });
      return;
    }
    const hit = cache.get(profileId);
    if (hit) {
      setState({ ...hit, loading: false });
      return;
    }
    let active = true;
    void Promise.all([canSeeTournaments(), isTournamentOrganizer()]).then(([see, org]) => {
      const value = { canSee: see.data === true, isOrganizer: org.data === true };
      if (see.error === null && org.error === null) cache.set(profileId, value);
      if (active) setState({ ...value, loading: false });
    });
    return () => {
      active = false;
    };
  }, [profileId]);

  return state;
}

/** Para tests o al cerrar sesión. */
export function clearTournamentsAccessCache(): void {
  cache.clear();
}
