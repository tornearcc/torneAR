import { Text, View } from 'react-native';
import { sanctionText } from '@/lib/tournament-helpers';
import type { EntrySanctionRow } from '@/lib/tournaments-api';
import { SectionLabel } from '@/components/tournaments/form';

/**
 * Sanciones del equipo en el torneo, con el motivo. Es a donde lleva el aviso de
 * sanción. Sin sanciones (o para quien no es del equipo) no muestra nada.
 */
export function EntrySanctions({ rows }: { rows: EntrySanctionRow[] }) {
  if (rows.length === 0) return null;
  return (
    <View className="gap-2">
      <SectionLabel>{`Sanciones (${rows.length})`}</SectionLabel>
      {rows.map((r) => {
        const active = r.kind !== 'SUSPENSION' || (r.remaining ?? 0) > 0;
        return (
          <View key={r.id} className="gap-0.5 border-b border-surface-variant pb-3 pt-1">
            <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
              {r.player_name ?? 'Todo el equipo'}
            </Text>
            <Text className={`font-ui text-[13px] ${active ? 'text-warning-tertiary' : 'text-neutral-on-surface-variant'}`}>
              {sanctionText(r)}
            </Text>
            {r.reason ? <Text className="font-ui text-[12px] text-neutral-on-surface-variant">{`Motivo: ${r.reason}`}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}
