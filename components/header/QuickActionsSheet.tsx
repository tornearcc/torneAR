import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { SafeAreaBottomSheet } from '@/components/ui/SafeAreaBottomSheet';
import { buildPlaceRequestRoute, PLACE_REQUEST_MODAL_CLOSE_DELAY_MS } from '@/lib/place-request';

/**
 * Menú del «+» del encabezado (rediseño de Juani, 14/12): atajos a lo que más
 * se hace en la app. Cada acción abre una pantalla que ya existe; el menú no
 * tiene lógica propia. «Organizar un partido» y «Buscar rival» son la misma
 * entrada: en TorneAR un partido se arma desafiando a un rival.
 */

type QuickAction = {
  key: string;
  label: string;
  hint: string;
  icon: string;
  route: () => Href;
};

/** `ts` vuelve a abrir la pestaña de Buscar aunque ya se haya entrado antes (ver market.tsx). */
const marketTab = (tab: 'rivales' | 'jugadores' | 'equipos'): Href => ({
  pathname: '/(tabs)/market',
  params: { tab, ts: String(Date.now()) },
});

const ACTIONS: QuickAction[] = [
  { key: 'team', label: 'Crear un equipo', hint: 'Armalo e invitá a tus amigos', icon: 'shield-plus-outline', route: () => '/team-create' },
  { key: 'rival', label: 'Organizar un partido', hint: 'Buscá rival o publicá que buscan', icon: 'sword-cross', route: () => marketTab('rivales') },
  { key: 'players', label: 'Buscar jugadores', hint: 'Sumá gente a tu equipo', icon: 'account-search-outline', route: () => marketTab('jugadores') },
  { key: 'join', label: 'Sumarme a un equipo', hint: 'Postulate a equipos que buscan', icon: 'account-plus-outline', route: () => marketTab('equipos') },
  {
    key: 'venue',
    label: 'Recomendar una cancha',
    hint: 'Si falta la tuya, la sumamos',
    icon: 'map-marker-plus-outline',
    route: () => buildPlaceRequestRoute({ kind: 'cancha', surface: 'header' }),
  },
];

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function QuickActionsSheet({ visible, onClose }: Props) {
  const handlePress = (action: QuickAction) => {
    Haptics.selectionAsync();
    onClose();
    // Navegar con el <Modal> todavía cerrándose deja la pantalla nueva tapada.
    setTimeout(() => router.push(action.route()), PLACE_REQUEST_MODAL_CLOSE_DELAY_MS);
  };

  return (
    <SafeAreaBottomSheet visible={visible} onClose={onClose} dismissOnBackdropPress surfaceClassName="bg-surface-container">
      <View className="px-5 pb-2 pt-3">
        <View className="mb-3 h-1 w-10 self-center rounded-full bg-surface-variant" />
        <Text className="mb-1 font-displayBlack text-xl uppercase text-neutral-on-surface">¿Qué hacemos hoy?</Text>
        {ACTIONS.map((action, index) => (
          <Pressable
            key={action.key}
            onPress={() => handlePress(action)}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            className={`flex-row items-center gap-4 py-3.5 active:opacity-70 ${index > 0 ? 'border-t border-surface-variant' : ''}`}
          >
            <View className="h-10 w-10 items-center justify-center rounded-full bg-surface-high">
              <AppIcon name={action.icon} size={22} color="#50D675" />
            </View>
            <View className="flex-1">
              <Text className="font-uiBold text-[15px] text-neutral-on-surface">{action.label}</Text>
              <Text className="font-ui text-xs text-neutral-on-surface-variant">{action.hint}</Text>
            </View>
            <AppIcon name="chevron-right" size={20} color="#A0AEA3" />
          </Pressable>
        ))}
      </View>
    </SafeAreaBottomSheet>
  );
}
