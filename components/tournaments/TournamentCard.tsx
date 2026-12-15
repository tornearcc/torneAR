import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import type { TournamentStatus } from '@/lib/schemas/tournament';
import { Badge } from './Badge';
import { TOURNAMENT_STATUS_LABEL } from './types';

interface Props {
  name: string;
  zone: string;
  status: TournamentStatus;
  shieldUrl: string | null;
  teamCount: number;
  divisionNames: string[];
  onPress: () => void;
}

/** Un torneo en Buscar › Torneos: fila sin caja, separada por una línea (rediseño de Juani). */
export function TournamentCard({ name, zone, status, shieldUrl, teamCount, divisionNames, onPress }: Props) {
  const s = TOURNAMENT_STATUS_LABEL[status];
  const detail = [zone, divisionNames.join(' y '), `${teamCount} ${teamCount === 1 ? 'equipo' : 'equipos'}`]
    .filter(Boolean)
    .join(' · ');
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${detail}. ${s.label}`}
      className="flex-row items-center gap-3 border-b border-surface-variant py-4"
    >
      <TeamShield shieldUrl={resolveShieldUrl(shieldUrl)} size={48} name={name} isMyTeam />
      <View className="flex-1 gap-1">
        <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={2}>
          {name}
        </Text>
        <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
          {detail}
        </Text>
        <Badge label={s.label} tone={s.tone} />
      </View>
      <AppIcon family="material-icons" name="chevron-right" size={22} color="#869585" />
    </TouchableOpacity>
  );
}
