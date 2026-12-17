import { useCallback, useState } from 'react';
import { RefreshControl, SectionList, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { getMyTournamentLinks, listTournaments, type TournamentLink, type TournamentListRow } from '@/lib/tournaments-api';
import { splitMyTournaments } from '@/lib/tournament-helpers';
import { SectionLabel } from './form';
import { TournamentCard } from './TournamentCard';
import { TABLE_WIDTH } from '@/constants/layout';

/**
 * Buscar › Torneos: arriba «Tus torneos» (los que organizo, juego o sigo) y
 * después el resto. Sin ninguno propio queda una sola lista, sin títulos.
 */
export function TournamentsMarketSection({ zone }: { zone: string | null }) {
  const bottomInset = useTabBarInset({ gap: 24 });
  const [rows, setRows] = useState<TournamentListRow[] | null>(null);
  const [links, setLinks] = useState<Record<string, TournamentLink>>({});
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [r, mine] = await Promise.all([listTournaments(zone ?? undefined), getMyTournamentLinks()]);
    // Si esto falla, la lista se ve igual, sin separar.
    if (mine.data) setLinks(Object.fromEntries(mine.data.map((l) => [l.tournament_id, l.link])));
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
    <SectionList
      sections={splitMyTournaments(rows, links)}
      stickySectionHeadersEnabled={false}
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
      renderSectionHeader={({ section }) =>
        section.title ? (
          <View className="pt-4">
            <SectionLabel>{section.title}</SectionLabel>
          </View>
        ) : null
      }
      renderItem={({ item }) => (
        <TournamentCard
          name={item.name}
          zone={item.zone}
          status={item.status}
          shieldUrl={item.shield_url}
          teamCount={item.team_count}
          divisionNames={item.division_names ?? []}
          link={links[item.id] ?? null}
          onPress={() => router.push(`/tournament/${item.id}`)}
        />
      )}
    />
  );
}
