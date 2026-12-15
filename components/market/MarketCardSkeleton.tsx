import { View } from 'react-native';
import { Skeleton } from '@/components/ui/Skeleton';

/** Silueta de MarketTeamCard / MarketPlayerCard: escudo + datos, detalle y dos botones. */
export function MarketCardSkeleton() {
  return (
    <View className="border-b border-surface-variant py-4">
      <View className="flex-row items-center gap-3">
        <Skeleton className="rounded-full" style={{ width: 48, height: 48 }} />
        <View className="flex-1 gap-2">
          <Skeleton className="rounded" style={{ height: 14, width: '65%' }} />
          <Skeleton className="rounded" style={{ height: 11, width: '45%' }} />
        </View>
      </View>
      <View className="mt-3 gap-2">
        <Skeleton className="rounded" style={{ height: 12, width: '80%' }} />
        <Skeleton className="rounded" style={{ height: 12, width: '55%' }} />
      </View>
      <View className="mt-4 flex-row gap-2.5">
        <Skeleton className="flex-1 rounded-lg" style={{ height: 44 }} />
        <Skeleton className="flex-1 rounded-lg" style={{ height: 44 }} />
      </View>
    </View>
  );
}
