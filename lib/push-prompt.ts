import AsyncStorage from '@react-native-async-storage/async-storage';
import { IS_PUSH_UNSUPPORTED_ENV } from '@/lib/push-environment';
import { Logger } from '@/lib/logger';

/**
 * Estado del permiso de notificaciones para el aviso de Inicio (P3-52: 148
 * capitanes nuevos sin ellas, que no se enteran de desafíos ni de pedidos).
 *
 * - `on`: activadas, o no aplica (web, Expo Go): no hay nada que mostrar.
 * - `ask`: el sistema todavía deja preguntar.
 * - `settings`: ya dijo que no; solo se activan desde los ajustes del teléfono.
 */
export type PushPromptState = 'on' | 'ask' | 'settings';

const dismissedKey = (profileId: string) => `tornear.pushPromptDismissed.${profileId}`;

export async function getPushPromptState(): Promise<PushPromptState> {
  if (IS_PUSH_UNSUPPORTED_ENV) return 'on';
  try {
    const Notifications = await import('expo-notifications');
    const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (granted) return 'on';
    return canAskAgain ? 'ask' : 'settings';
  } catch (error) {
    Logger.warn('No se pudo leer el permiso de notificaciones', { scope: 'push-prompt.getPushPromptState', error });
    return 'on';
  }
}

/** Cerrarlo vale para siempre en este teléfono y esta cuenta: no se insiste. */
export async function isPushPromptDismissed(profileId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(dismissedKey(profileId))) !== null;
  } catch {
    // Sin poder leerlo, mejor no mostrarlo que insistirle a quien lo cerró.
    return true;
  }
}

export async function dismissPushPrompt(profileId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(dismissedKey(profileId), new Date().toISOString());
  } catch (error) {
    Logger.warn('No se pudo guardar el cierre del aviso de notificaciones', { scope: 'push-prompt.dismiss', error });
  }
}
