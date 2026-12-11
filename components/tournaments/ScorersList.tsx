import { Text, View } from 'react-native';
import { EmptyState } from '@/components/ui/EmptyState';
import { getInitials } from '@/lib/market-utils';
import type { ScorerRow } from './types';

/** Tabla de goleadores de la división. */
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
    <View className="overflow-hidden rounded-2xl bg-surface-container">
      {rows.map((r, i) => (
        <View
          key={r.player_id}
          className={`flex-row items-center gap-3 px-3 py-2.5 ${i > 0 ? 'border-t border-neutral-outline/10' : ''}`}
          accessible
          accessibilityLabel={`${r.position}. ${r.display_name}, ${r.team_name}, ${r.goals} goles`}
        >
          <Text className="w-5 text-center font-uiBold text-[12px] text-neutral-on-surface-variant">{r.position}</Text>
          <View className="h-9 w-9 items-center justify-center rounded-full bg-surface-high">
            <Text className="font-uiBold text-[12px] text-neutral-on-surface-variant">{getInitials(r.display_name)}</Text>
          </View>
          <View className="flex-1">
            <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={1}>
              {r.display_name}
            </Text>
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={1}>
              {r.team_name}
            </Text>
          </View>
          <Text className="font-displayBlack text-[24px] text-brand-primary">{r.goals}</Text>
        </View>
      ))}
    </View>
  );
}
