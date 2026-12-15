import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Skeleton } from '@/components/ui/Skeleton';
import { PADDED_WIDTH } from '@/constants/layout';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';

/** Silueta de app/notifications.tsx: cabecera real + 5 filas fantasma. */
export function NotificationsSkeleton() {
  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      <SecondaryHeader title="Notificaciones" />

      <View className="px-4" style={{ ...PADDED_WIDTH, paddingTop: 18 }}>
        <Skeleton className="rounded" style={{ height: 14, width: 96 }} />

        <View className="mt-4 gap-3">
          {[0, 1, 2, 3, 4].map((key) => (
            <Skeleton key={key} className="rounded-lg" style={{ height: 58 }} />
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}
