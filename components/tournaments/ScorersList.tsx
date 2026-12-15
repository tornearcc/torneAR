import { Text, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { GOLD_DIM, podiumBackground, podiumColor } from '@/constants/podium';
import { getInitials } from '@/lib/market-utils';
import type { ScorerRow } from './types';

/** Goleadores de la división: medalla para los 3 primeros y recuadro dorado para el 1.º (rediseño de Juani). */
export function ScorersList({ rows }: { rows: ScorerRow[] }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        compact
        icon="soccer"
        title="TODAVÍA NO HAY GOLES"
        description="Cuando se carguen los resultados con sus goleadores, la tabla aparece acá."
      />
    );
  }
  return (
    <View>
      {rows.map((r) => {
        const medal = podiumColor(r.position);
        const first = r.position === 1;
        return (
          <View
            key={r.player_id}
            className={`flex-row items-center gap-3 px-2 py-2.5 ${first ? 'mb-1 rounded-lg border' : 'border-b border-surface-variant'}`}
            style={first ? { backgroundColor: podiumBackground(1) ?? undefined, borderColor: GOLD_DIM } : undefined}
            accessible
            accessibilityLabel={`${r.position}. ${r.display_name}, ${r.team_name}, ${r.goals} ${r.goals === 1 ? 'gol' : 'goles'}`}
          >
            <View className="w-7 items-center">
              {medal ? (
                <AppIcon name={`numeric-${r.position}-circle`} size={26} color={medal} />
              ) : (
                <Text className="font-uiBold text-sm text-neutral-on-surface-variant">{r.position}</Text>
              )}
            </View>
            <View className="h-9 w-9 items-center justify-center rounded-full bg-surface-high">
              <Text className="font-uiBold text-xs text-neutral-on-surface-variant">{getInitials(r.display_name)}</Text>
            </View>
            <View className="min-w-0 flex-1">
              <Text className="font-uiBold text-sm text-neutral-on-surface" numberOfLines={2}>
                {r.display_name}
              </Text>
              <Text className="font-ui text-xs text-neutral-on-surface-variant" numberOfLines={2}>
                {r.team_name}
              </Text>
            </View>
            <Text
              className={`font-uiBold text-xl ${medal ? '' : 'text-neutral-on-surface'}`}
              style={{ fontVariant: ['tabular-nums'], ...(medal ? { color: medal } : null) }}
            >
              {r.goals}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
