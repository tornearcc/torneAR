import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAuth } from '@/context/AuthContext';
import { getPushPromptState } from '@/lib/push-prompt';
import { syncPushToken } from '@/lib/push-token';

/**
 * Al seguir un torneo con las notificaciones apagadas, ofrece activarlas: sin
 * ellas los avisos quedan solo dentro de la app. El diálogo va en la raíz de la
 * pantalla (es absoluto). En Expo Go y en web no aparece nunca.
 */
export function useFollowPushOffer(tournamentName: string) {
  const { profile } = useAuth();
  const [offer, setOffer] = useState<'ask' | 'settings' | null>(null);

  const offerPush = useCallback(async () => {
    const state = await getPushPromptState();
    if (state !== 'on') setOffer(state);
  }, []);

  const activate = async () => {
    setOffer(null);
    if (offer === 'settings') await Linking.openSettings();
    else if (profile) await syncPushToken(profile.id, profile.expo_push_token ?? null);
  };

  const PushOfferDialog = (
    <ConfirmDialog
      visible={offer !== null}
      title="Activá las notificaciones"
      message={`Ya seguís ${tournamentName}. Para enterarte cuando haya resultados, activá las notificaciones.`}
      confirmLabel={offer === 'settings' ? 'Abrir los ajustes' : 'Activar'}
      cancelLabel="Ahora no"
      onConfirm={() => void activate()}
      onCancel={() => setOffer(null)}
    />
  );

  return { offerPush, PushOfferDialog };
}
