import { Share } from 'react-native';
import { buildTournamentShareMessage } from '@/lib/tournament-link';
import { PrimaryButton } from './form';

/** Comparte el link que abre la ficha del torneo (no la placa, que es una imagen). */
export function ShareLinkButton({ id, name }: { id: string; name: string }) {
  return (
    <PrimaryButton
      variant="outline"
      icon="link-variant"
      label="Compartir el link"
      // En web, cancelar el menú de compartir rechaza la promesa.
      onPress={() => void Share.share({ message: buildTournamentShareMessage({ id, name }) }).catch(() => undefined)}
    />
  );
}
