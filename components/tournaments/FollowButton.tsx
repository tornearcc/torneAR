import { useState } from 'react';
import { setTournamentFollow } from '@/lib/tournaments-api';
import { PrimaryButton } from './form';

interface Props {
  tournamentId: string;
  following: boolean;
  /** Con «Anotar mi equipo» al lado, va en segundo plano. */
  secondary?: boolean;
  onChange: (following: boolean) => void;
  onError: (message: string) => void;
}

/** Seguir o dejar de seguir el torneo con un toque. */
export function FollowButton({ tournamentId, following, secondary = false, onChange, onError }: Props) {
  const [saving, setSaving] = useState(false);

  const toggle = async () => {
    setSaving(true);
    const r = await setTournamentFollow(tournamentId, !following);
    setSaving(false);
    if (r.error !== null) onError(r.error);
    else onChange(!following);
  };

  return (
    <PrimaryButton
      variant={following || secondary ? 'outline' : 'solid'}
      icon={following ? 'check' : 'bell-plus-outline'}
      label={following ? 'Siguiendo' : 'Seguir torneo'}
      loading={saving}
      onPress={() => void toggle()}
    />
  );
}
