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

type AccessValue = Omit<TournamentsAccess, 'loading'>;

/**
 * Cache por perfil durante la sesión: la habilitación cambia muy de vez en
 * cuando (la da un admin), así que no vale la pena preguntarla en cada foco.
 */
const cache = new Map<string, AccessValue>();
const NONE: AccessValue = { canSee: false, isOrganizer: false };

export function useTournamentsAccess(): TournamentsAccess {
  const { profile } = useAuth();
  const profileId = profile?.id ?? null;
  const [fetched, setFetched] = useState<{ profileId: string; value: AccessValue } | null>(null);

  useEffect(() => {
    if (!profileId || cache.has(profileId)) return;
    let active = true;
    void Promise.all([canSeeTournaments(), isTournamentOrganizer()]).then(([see, org]) => {
      const value = { canSee: see.data === true, isOrganizer: org.data === true };
      if (see.error === null && org.error === null) cache.set(profileId, value);
      if (active) setFetched({ profileId, value });
    });
    return () => {
      active = false;
    };
  }, [profileId]);

  if (!profileId) return { ...NONE, loading: false };
  const value = cache.get(profileId) ?? (fetched?.profileId === profileId ? fetched.value : null);
  return value ? { ...value, loading: false } : { ...NONE, loading: true };
}

/** Para tests o al cerrar sesión. */
export function clearTournamentsAccessCache(): void {
  cache.clear();
}
