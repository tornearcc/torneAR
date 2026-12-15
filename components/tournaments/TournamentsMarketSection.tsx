import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { listTournaments, type TournamentListRow } from '@/lib/tournaments-api';
import { TournamentCard } from './TournamentCard';
import { TABLE_WIDTH } from '@/constants/layout';

/** Mercado › Torneos (lámina 1): los torneos visibles, filtrados por la zona del filtro del Mercado. */
export function TournamentsMarketSection({ zone }: { zone: string | null }) {
  const bottomInset = useTabBarInset({ gap: 24 });
  const [rows, setRows] = useState<TournamentListRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const r = await listTournaments(zone ?? undefined);
    setRows(r.data ?? []);
    setError(r.error);
  }, [zone]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (rows === null) {
    return (
      <View className="gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[92px] rounded-lg" />
        ))}
      </View>
    );
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(t) => t.id}
      contentContainerStyle={{ ...TABLE_WIDTH, paddingBottom: bottomInset }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor="#50D675"
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      ListEmptyComponent={
        <EmptyState
          icon="trophy-outline"
          title={error ? 'NO PUDIMOS CARGAR LOS TORNEOS' : 'TODAVÍA NO HAY TORNEOS'}
          description={
            error ??
            (zone
              ? `No hay torneos en ${zone} por ahora. Probá sacando el filtro de zona.`
              : 'Cuando un organizador publique un torneo cerca tuyo, lo vas a ver acá.')
          }
        />
      }
      renderItem={({ item }) => (
        <TournamentCard
          name={item.name}
          zone={item.zone}
          status={item.status}
          shieldUrl={item.shield_url}
          teamCount={item.team_count}
          divisionNames={item.division_names ?? []}
          onPress={() => router.push(`/tournament/${item.id}`)}
        />
      )}
    />
  );
}
