import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Logger } from '@/lib/logger';
import { dismissPushPrompt, getPushPromptState, isPushPromptDismissed, type PushPromptState } from '@/lib/push-prompt';
import { syncPushToken } from '@/lib/push-token';

/**
 * Aviso de Inicio para activar las notificaciones (P3-52). Se vuelve a mirar el
 * permiso al entrar a Inicio y al volver de los ajustes del teléfono: si ya
 * están activadas, guarda el token y el aviso se va solo.
 */
export function usePushPrompt(profileId: string | null, savedToken: string | null) {
  const [state, setState] = useState<PushPromptState>('on');
  // Estaban apagadas la última vez que se miró: al pasar a `on` hay que guardar el token.
  const wasOff = useRef(false);

  const refresh = useCallback(async () => {
    if (!profileId) return;
    const current = await getPushPromptState();
    if (current === 'on') {
      setState('on');
      if (wasOff.current) {
        wasOff.current = false;
        Logger.info('Notificaciones activadas con el aviso de Inicio a la vista', { scope: 'usePushPrompt', profileId });
        await syncPushToken(profileId, savedToken);
      }
      return;
    }
    if (await isPushPromptDismissed(profileId)) {
      setState('on');
      return;
    }
    wasOff.current = true;
    setState(current);
  }, [profileId, savedToken]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const activate = useCallback(async () => {
    if (!profileId) return;
    if (state === 'settings') {
      await Linking.openSettings();
      return;
    }
    await syncPushToken(profileId, savedToken);
    wasOff.current = false;
    // Si dijo que no, queda la opción de los ajustes; si dijo que sí, se va.
    setState(await getPushPromptState());
  }, [profileId, savedToken, state]);

  const dismiss = useCallback(() => {
    setState('on');
    wasOff.current = false;
    if (profileId) void dismissPushPrompt(profileId);
  }, [profileId]);

  return { visible: state !== 'on', needsSettings: state === 'settings', activate, dismiss };
}
