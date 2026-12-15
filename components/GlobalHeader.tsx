import { useState } from 'react';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from './ui/AppIcon';
import { QuickActionsSheet } from './header/QuickActionsSheet';
import { useAuth } from '@/context/AuthContext';
import { wordmarkTextWidthFor } from '@/constants/brand';

type GlobalHeaderProps = {
  onNotificationPress?: () => void;
  notificationCount?: number;
};

/**
 * Aire entre la barra de estado del sistema y los íconos del header.
 *
 * Se suma al inset real en vez de reemplazarlo: `insets.top` es exactamente lo
 * que ocupa el sistema (24 en Android sin notch, ~59 con Dynamic Island), así
 * que solo evita la superposición. Rediseño de Juani (14/12): de 12 a 6, el
 * encabezado es más bajo.
 */
const HEADER_BREATHING_ROOM = 6;

/** Alto de la fila de íconos: fija el alto del encabezado en todos los tamaños. */
const ROW_HEIGHT = 44;

/**
 * Solo el nombre, sin escudo (rediseño de Juani). 20 px de alto ≈ 182 de ancho:
 * entra centrado entre el «+» y la campanita aun en un celular de 320.
 */
const WORDMARK_HEIGHT = 20;
const WORDMARK_WIDTH = wordmarkTextWidthFor(WORDMARK_HEIGHT);

/**
 * Encabezado de las pestañas (rediseño de Juani, 14/12, como Instagram):
 * mismo fondo que la app, «TORNEAR» centrado, «+» a la izquierda con los
 * atajos y la campanita de contorno a la derecha. Una línea finita lo separa.
 *
 * Íconos de 26 px con hitSlop de 9: área táctil de 44 px.
 */
export function GlobalHeader({ onNotificationPress, notificationCount }: GlobalHeaderProps) {
  const insets = useSafeAreaInsets();
  const { unreadNotificationCount } = useAuth();
  const [actionsOpen, setActionsOpen] = useState(false);

  const resolvedNotificationCount = notificationCount ?? unreadNotificationCount;
  const handleNotificationPress = onNotificationPress ?? (() => router.push('/notifications'));

  return (
    <View
      className="relative z-50 bg-surface-base px-4"
      style={{ paddingTop: insets.top + HEADER_BREATHING_ROOM, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#303030' }}
    >
      <View className="flex-row items-center justify-between" style={{ height: ROW_HEIGHT }}>
        <TouchableOpacity
          onPress={() => setActionsOpen(true)}
          activeOpacity={0.7}
          hitSlop={9}
          accessibilityRole="button"
          accessibilityLabel="Acciones rápidas"
        >
          <AppIcon name="plus" size={28} color="#F2F2F2" />
        </TouchableOpacity>

        <Image
          source={require('@/assets/new-images/TorneAR_Wordmark_Texto.png')}
          contentFit="contain"
          accessibilityLabel="TorneAR"
          style={{ height: WORDMARK_HEIGHT, width: WORDMARK_WIDTH }}
        />

        <TouchableOpacity
          onPress={handleNotificationPress}
          activeOpacity={0.7}
          hitSlop={9}
          className="relative"
          accessibilityRole="button"
          accessibilityLabel="Avisos"
        >
          <AppIcon name="bell-outline" size={26} color="#F2F2F2" />
          {resolvedNotificationCount > 0 && (
            <View className="absolute -right-1 -top-1 h-[18px] w-[18px] items-center justify-center rounded-full bg-brand-primary">
              <Text
                allowFontScaling={false}
                className="font-uiBold text-[10px] text-[#003914]"
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {resolvedNotificationCount > 9 ? '9+' : resolvedNotificationCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <QuickActionsSheet visible={actionsOpen} onClose={() => setActionsOpen(false)} />
    </View>
  );
}
