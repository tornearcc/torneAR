import { Text, View } from 'react-native';
import { ProfileStats } from './types';

type ProfileStatsGridProps = {
  stats: ProfileStats;
};

export function ProfileStatsGrid({ stats }: ProfileStatsGridProps) {
  const cells = [
    { label: 'Partidos', value: stats.matchesPlayed, color: 'text-neutral-on-surface' },
    { label: 'Goles', value: stats.goals, color: 'text-brand-primary' },
    { label: 'MVPs', value: stats.mvps, color: 'text-brand-gold' },
    { label: 'Victorias', value: stats.wins, color: 'text-neutral-on-surface' },
  ];

  return (
    <View className="mt-5 flex-row border-y border-surface-variant">
      {cells.map((cell, index) => (
        <View
          key={cell.label}
          className={`min-w-0 flex-1 items-center px-1 py-3 ${index > 0 ? 'border-l border-surface-variant' : ''}`}
        >
          <Text
            className={`font-uiBold text-xl ${cell.color}`}
            style={{ fontVariant: ['tabular-nums'] }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {cell.value}
          </Text>
          <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant" numberOfLines={1} adjustsFontSizeToFit>
            {cell.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
