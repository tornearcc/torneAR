import { supabase } from '@/lib/supabase';
import { Logger } from '@/lib/logger';
import { registerForPushNotificationsAsync } from '@/lib/push-notifications';

/**
 * Pide el permiso si hace falta, saca el token del dispositivo y lo guarda en el
 * perfil. Lo usan el arranque (`usePushNotifications`) y el aviso de Inicio.
 * Nunca tira; `isCancelled` evita escribir si la pantalla ya se desmontó.
 */
export async function syncPushToken(
  profileId: string,
  savedToken: string | null,
  isCancelled: () => boolean = () => false,
): Promise<void> {
  const token = await registerForPushNotificationsAsync();
  if (isCancelled() || !token) return;

  // Evitamos el write si el token ya es el guardado (evita UPDATE por launch).
  if (token === savedToken) return;

  const { error } = await supabase.from('profiles').update({ expo_push_token: token }).eq('id', profileId);

  if (error) {
    // Fallo terminal y mudo: el dispositivo tiene token, el perfil no, y el
    // usuario deja de recibir pushes sin que nada en pantalla lo indique.
    Logger.error('No se pudo guardar el expo_push_token del perfil', { scope: 'push-token.sync', profileId, error });
    return;
  }

  Logger.info('expo_push_token actualizado', { scope: 'push-token.sync', profileId, wasEmpty: !savedToken });
}
