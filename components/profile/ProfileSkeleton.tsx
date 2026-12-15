import { View } from 'react-native';
import { Skeleton } from '@/components/ui/Skeleton';

/**
 * Silueta de app/(tabs)/profile.tsx: header con avatar, grilla de stats, CTA de
 * stats detalladas, insignias, equipos y ajustes.
 */
export function ProfileSkeleton() {
  return (
    <View className="flex-1 px-4" style={{ paddingTop: 18 }}>
      {/* ProfileHeader: avatar + nombre + usuario */}
      <View className="mb-4 flex-row items-center gap-4">
        <Skeleton className="rounded-full" style={{ width: 76, height: 76 }} />
        <View className="flex-1 gap-2">
          <Skeleton className="rounded" style={{ height: 20, width: '65%' }} />
          <Skeleton className="rounded" style={{ height: 12, width: '40%' }} />
          <Skeleton className="rounded" style={{ height: 12, width: '70%' }} />
        </View>
      </View>

      {/* ProfileStatsGrid: 4 celdas */}
      <View className="mb-3 flex-row gap-2">
        <Skeleton className="flex-1 rounded-lg" style={{ height: 56 }} />
        <Skeleton className="flex-1 rounded-lg" style={{ height: 56 }} />
        <Skeleton className="flex-1 rounded-lg" style={{ height: 56 }} />
        <Skeleton className="flex-1 rounded-lg" style={{ height: 56 }} />
      </View>

      {/* CTA "Ver stats detalladas" */}
      <Skeleton className="mb-6 rounded-lg" style={{ height: 44 }} />

      {/* Insignias: titulo + fila horizontal de medallas */}
      <Skeleton className="mb-4 rounded" style={{ height: 14, width: '42%' }} />
      <View className="mb-6 flex-row gap-3.5">
        <Skeleton className="rounded-full" style={{ width: 64, height: 64 }} />
        <Skeleton className="rounded-full" style={{ width: 64, height: 64 }} />
        <Skeleton className="rounded-full" style={{ width: 64, height: 64 }} />
      </View>

      {/* Equipos */}
      <Skeleton className="mb-4 rounded" style={{ height: 14, width: '30%' }} />
      <Skeleton className="mb-2 rounded-lg" style={{ height: 64 }} />
      <Skeleton className="rounded-lg" style={{ height: 64 }} />
    </View>
  );
}
