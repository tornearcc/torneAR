import { View } from 'react-native';
import { Skeleton } from '@/components/ui/Skeleton';

/**
 * Silueta de app/(tabs)/index.tsx (rediseño, etapa 1): los 3 pasos con ícono,
 * la tarjeta «Tu próximo paso», «Mis equipos» y el censo. Reemplaza al GlobalLoader a
 * pantalla completa para que la estructura no desaparezca durante el fetch.
 */
export function HomeSkeleton() {
  return (
    <View className="flex-1 px-4" style={{ paddingTop: 18 }}>
      {/* JourneyBar: 3 pasos */}
      <View className="mb-4 flex-row gap-2">
        {[1, 2, 3].map((n) => (
          <View key={n} className="flex-1 items-center gap-1.5">
            <Skeleton className="rounded-full" style={{ height: 44, width: 44 }} />
            <Skeleton className="rounded" style={{ height: 14, width: '80%' }} />
            <Skeleton className="w-full rounded-full" style={{ height: 4 }} />
          </View>
        ))}
      </View>

      {/* NextStepCard */}
      <Skeleton className="mb-5 rounded-2xl" style={{ height: 210 }} />

      {/* MyTeamsSection */}
      <Skeleton className="mb-2.5 mt-1 rounded-xl" style={{ height: 190 }} />

      {/* Sugeridos / censo */}
      <Skeleton className="mb-2.5 rounded-xl" style={{ height: 120 }} />
    </View>
  );
}
