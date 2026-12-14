import { useRef, useState } from 'react';
import { ActivityIndicator, Modal, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { NativeCaptureUnavailableError, captureViewToUri, shareGeneric } from '@/lib/share-image';
import { shareToInstagramStories } from '@/lib/instagram-stories';
import { Logger } from '@/lib/logger';
import { SHARE_CARD_H, SHARE_CARD_W, ShareCard, type ShareCardContent } from './ShareCard';

interface Props {
  tournamentName: string;
  tournamentShield: string | null;
  subtitle: string;
  /** Se arma al abrir: así la placa sale con lo que se ve en pantalla en ese momento. */
  getContent: () => ShareCardContent | null;
  /** `icon` para el encabezado; `button` para un botón ancho. */
  variant?: 'icon' | 'button';
  label?: string;
}

/** Abre la vista previa de la placa y la comparte en Instagram o por el menú del celular. */
export function ShareTournamentButton({ tournamentName, tournamentShield, subtitle, getContent, variant = 'icon', label = 'Compartir' }: Props) {
  const { showAlert, AlertComponent } = useCustomAlert();
  const { width } = useWindowDimensions();
  const cardRef = useRef<View>(null);
  const [content, setContent] = useState<ShareCardContent | null>(null);
  const [sharing, setSharing] = useState<'instagram' | 'generic' | null>(null);

  // La placa se muestra achicada para que entre en la pantalla; la captura usa su tamaño real.
  const scale = Math.min(1, (width - 48) / SHARE_CARD_W);

  const open = () => {
    const next = getContent();
    if (!next) return showAlert('Nada para compartir', 'Todavía no hay datos en esta pestaña.');
    setContent(next);
  };

  const share = async (target: 'instagram' | 'generic') => {
    if (sharing) return;
    setSharing(target);
    try {
      const uri = await captureViewToUri(cardRef, { width: SHARE_CARD_W * 3, height: SHARE_CARD_H * 3 });
      if (target === 'instagram') await shareToInstagramStories(uri);
      else await shareGeneric(uri);
    } catch (error) {
      if (error instanceof NativeCaptureUnavailableError) {
        showAlert('No disponible', 'Para compartir la placa actualizá la app desde la tienda.');
      } else {
        Logger.warn('Torneos: no se pudo compartir la placa', { error: String(error) });
        showAlert('No se pudo compartir', 'Probá de nuevo en un rato.', undefined, 'error');
      }
    } finally {
      setSharing(null);
    }
  };

  return (
    <>
      {variant === 'icon' ? (
        <TouchableOpacity
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={label}
          className="h-11 w-11 items-center justify-center rounded-full bg-surface-container"
        >
          <AppIcon name="share-variant" size={20} color="#53E076" />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          onPress={open}
          activeOpacity={0.85}
          accessibilityRole="button"
          className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-xl border border-brand-primary/50 px-3"
        >
          <AppIcon name="share-variant" size={18} color="#53E076" />
          <Text className="font-displayBlack text-[15px] uppercase text-brand-primary">{label}</Text>
        </TouchableOpacity>
      )}

      <Modal visible={content !== null} transparent animationType="fade" onRequestClose={() => !sharing && setContent(null)}>
        <View className="flex-1 items-center justify-center bg-black/85 px-6">
          <View style={{ width: SHARE_CARD_W * scale, height: SHARE_CARD_H * scale }} className="overflow-hidden rounded-[20px]">
            <View style={{ width: SHARE_CARD_W, height: SHARE_CARD_H, transform: [{ scale }], transformOrigin: 'top left' }}>
              {content ? (
                <ShareCard ref={cardRef} tournamentName={tournamentName} tournamentShield={tournamentShield} subtitle={subtitle} content={content} />
              ) : null}
            </View>
          </View>

          <View className="mt-6 w-full max-w-sm flex-row gap-3">
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={!!sharing}
              onPress={() => void share('instagram')}
              className={`min-h-[48px] flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-[#E1306C] ${sharing ? 'opacity-60' : ''}`}
            >
              {sharing === 'instagram' ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <AppIcon name="instagram" size={18} color="#FFFFFF" />
                  <Text className="font-displayBlack text-xs uppercase tracking-wide text-white">Instagram</Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={!!sharing}
              onPress={() => void share('generic')}
              className={`min-h-[48px] flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-surface-container ${sharing ? 'opacity-60' : ''}`}
            >
              {sharing === 'generic' ? (
                <ActivityIndicator size="small" color="#E5E2E1" />
              ) : (
                <>
                  <AppIcon name="share-variant" size={18} color="#E5E2E1" />
                  <Text className="font-displayBlack text-xs uppercase tracking-wide text-neutral-on-surface">Más opciones</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={() => setContent(null)} disabled={!!sharing} className="mt-4 min-h-[44px] justify-center px-6">
            <Text className="font-uiBold text-sm text-neutral-on-surface-variant">Cerrar</Text>
          </TouchableOpacity>
        </View>
        {AlertComponent}
      </Modal>
      {content === null ? AlertComponent : null}
    </>
  );
}
