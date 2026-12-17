import { Text, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import { GOLD_DIM, podiumBackground, podiumColor } from '@/constants/podium';
import { getInitials } from '@/lib/market-utils';
import { resolveShieldUrl } from '@/lib/supabase-storage';

export interface StatsRankingRow {
  key: string;
  position: number;
  name: string;
  detail: string;
  /** Lo que se ve grande a la derecha. */
  value: string;
  /** Cómo se lee el valor: «3 goles». */
  valueLabel: string;
  /** Equipos: su escudo (o `null`). Jugadores: sin definir, van las iniciales. */
  shieldUrl?: string | null;
}

/**
 * Lista de puestos: medalla para el podio y recuadro dorado para el 1.º (rediseño
 * de Juani). Con empates de más de 3 no hay medallas, y el recuadro es solo para
 * quien está primero sin compartir: si no, toda la lista queda dorada.
 */
export function StatsRanking({ rows }: { rows: StatsRankingRow[] }) {
  const sharing = (position: number) => rows.filter((r) => r.position === position).length;
  return (
    <View>
      {rows.map((r) => {
        const tied = sharing(r.position);
        const medal = tied <= 3 ? podiumColor(r.position) : null;
        const first = r.position === 1 && tied === 1;
        return (
          <View
            key={r.key}
            className={`flex-row items-center gap-3 px-2 py-2.5 ${first ? 'mb-1 rounded-lg border' : 'border-b border-surface-variant'}`}
            style={first ? { backgroundColor: podiumBackground(1) ?? undefined, borderColor: GOLD_DIM } : undefined}
            accessible
            accessibilityLabel={`${r.position}. ${r.name}, ${r.detail}, ${r.valueLabel}`}
          >
            <View className="w-7 items-center">
              {medal ? (
                <AppIcon name={`numeric-${r.position}-circle`} size={26} color={medal} />
              ) : (
                <Text className="font-uiBold text-sm text-neutral-on-surface-variant">{r.position}</Text>
              )}
            </View>
            {r.shieldUrl !== undefined ? (
              <TeamShield shieldUrl={resolveShieldUrl(r.shieldUrl)} size={36} name={r.name} />
            ) : (
              <View className="h-9 w-9 items-center justify-center rounded-full bg-surface-high">
                <Text className="font-uiBold text-xs text-neutral-on-surface-variant">{getInitials(r.name)}</Text>
              </View>
            )}
            <View className="min-w-0 flex-1">
              <Text className="font-uiBold text-sm text-neutral-on-surface" numberOfLines={2}>
                {r.name}
              </Text>
              <Text className="font-ui text-xs text-neutral-on-surface-variant" numberOfLines={2}>
                {r.detail}
              </Text>
            </View>
            <Text
              className={`font-uiBold text-xl ${medal ? '' : 'text-neutral-on-surface'}`}
              style={{ fontVariant: ['tabular-nums'], ...(medal ? { color: medal } : null) }}
            >
              {r.value}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
