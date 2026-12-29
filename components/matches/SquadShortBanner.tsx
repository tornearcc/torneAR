import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import type { MatchSquadStatus } from '@/lib/match-squad-status';

interface Props {
  status: MatchSquadStatus;
  /** Formato ya abreviado («F5»). */
  formatLabel: string;
  onInvite: () => void;
  inviting: boolean;
  onOpenChat?: () => void;
}

/**
 * Embudo 10/12: avisa en un partido PENDIENTE que algún plantel no llega al
 * mínimo para confirmar. Primero lo propio (es lo único que la persona puede
 * arreglar sola), y si el que no llega es el rival, a quién escribirle.
 */
export function SquadShortBanner({ status, formatLabel, onInvite, inviting, onOpenChat }: Props) {
  const { mine, rival, needed } = status;
  if (mine.missing === 0 && rival.missing === 0) return null;

  if (mine.missing > 0) {
    return (
      <View className="mt-4 rounded-lg bg-warning-tertiary/10 p-4">
        <Text className="font-uiBold text-base text-neutral-on-surface">
          {mine.missing === 1 ? 'Te falta 1 jugador para confirmar' : `Te faltan ${mine.missing} jugadores para confirmar`}
        </Text>
        <Text className="font-ui mt-1 text-sm leading-5 text-neutral-on-surface-variant">
          {`Un ${formatLabel} se confirma con ${needed} en el plantel y tu equipo tiene ${mine.members}. El día del partido podés sumar un invitado. Si no llegan, pueden jugarlo como amistoso.`}
        </Text>
        <TouchableOpacity
          onPress={onInvite}
          disabled={inviting}
          activeOpacity={0.85}
          className="mt-3 h-11 flex-row items-center justify-center gap-2 rounded-lg bg-brand-primary"
        >
          {inviting ? (
            <ActivityIndicator size="small" color="#003914" />
          ) : (
            <>
              <AppIcon family="material-community" name="account-plus" size={18} color="#003914" />
              <Text className="font-uiBold text-sm text-[#003914]">Invitar a mis amigos</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View className="mt-4 rounded-lg bg-info-secondary/10 p-4">
      <Text className="font-uiBold text-base text-neutral-on-surface">
        {`A ${rival.teamName} le ${rival.missing === 1 ? 'falta 1 jugador' : `faltan ${rival.missing} jugadores`}`}
      </Text>
      <Text className="font-ui mt-1 text-sm leading-5 text-neutral-on-surface-variant">
        {`Un ${formatLabel} se confirma con ${needed} en el plantel y ellos tienen ${rival.members}. Hasta que sumen no se puede confirmar por el ranking, pero sí jugarlo como amistoso.`}
      </Text>
      {onOpenChat && (
        <TouchableOpacity onPress={onOpenChat} activeOpacity={0.85} className="mt-3 h-11 items-center justify-center rounded-lg border border-surface-variant bg-surface-low">
          <Text className="font-uiBold text-sm text-info-secondary">Avisarles por el chat</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
