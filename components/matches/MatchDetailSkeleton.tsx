import { View } from 'react-native';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { Skeleton } from '@/components/ui/Skeleton';

/**
 * Silueta de app/match-detail.tsx. Mantiene el header real (con el boton atras
 * operativo) para que el usuario pueda salir sin esperar a que cargue el fetch.
 */
export function MatchDetailSkeleton() {
  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader title="Partido" />

      <View className="px-4" style={{ paddingTop: 18 }}>
        {/* MatchDetailHero: escudos + marcador */}
        <Skeleton className="rounded-lg" style={{ height: 130 }} />

        {/* Bloque del codigo del partido */}
        <Skeleton className="mt-3 rounded-lg" style={{ height: 72 }} />

        {/* Seccion principal segun estado (propuesta / checkin / resultado) */}
        <Skeleton className="mt-4 rounded-lg" style={{ height: 132 }} />

        {/* Fila de acciones */}
        <View className="mt-4 flex-row gap-2">
          <Skeleton className="flex-1 rounded-lg" style={{ height: 46 }} />
          <Skeleton className="flex-1 rounded-lg" style={{ height: 46 }} />
        </View>
      </View>
    </View>
  );
}
