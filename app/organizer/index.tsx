import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useTournamentsAccess } from '@/hooks/useTournamentsAccess';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { getMyTournaments, type MyTournamentRow } from '@/lib/tournaments-api';
import { Badge } from '@/components/tournaments/Badge';
import { PrimaryButton } from '@/components/tournaments/form';
import { TOURNAMENT_STATUS_LABEL } from '@/components/tournaments/types';
import { TABLE_WIDTH } from '@/constants/layout';

const ROLE_LABEL: Record<string, string> = { ORGANIZADOR: 'Organizador', ADMINISTRADOR: 'Administrador', ARBITRO: 'Árbitro' };

/** Perfil › Mis torneos (lámina 4, primera pantalla). */
export default function OrganizerHomeScreen() {
  const { isOrganizer, loading: accessLoading } = useTournamentsAccess();
  const bottomInset = useBottomInset({ gap: 24 });
  const [rows, setRows] = useState<MyTournamentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const r = await getMyTournaments();
    setRows(r.data ?? []);
    setError(r.error);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (rows === null || accessLoading) return <GlobalLoader label="Cargando tus torneos" />;

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader title="Mis torneos" />
      <ScrollView
        className="px-4"
        contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 12 }}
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
      >
        {isOrganizer ? (
          <PrimaryButton label="Crear torneo" icon="plus" onPress={() => router.push('/organizer/create' as never)} />
        ) : null}

        {rows.length === 0 ? (
          <EmptyState
            icon="trophy-outline"
            title={error ? 'NO PUDIMOS CARGAR TUS TORNEOS' : 'TODAVÍA NO TENÉS TORNEOS'}
            description={
              error ??
              (isOrganizer
                ? 'Creá tu primer torneo: divisiones, equipos, fixture y resultados, todo desde el celular.'
                : 'Tu cuenta todavía no está habilitada para organizar. Escribinos y te la habilitamos.')
            }
          />
        ) : (
          rows.map((t) => {
            const s = TOURNAMENT_STATUS_LABEL[t.status];
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => router.push(`/organizer/${t.id}` as never)}
                activeOpacity={0.85}
                accessibilityRole="button"
                className="flex-row items-center gap-3 border-b border-surface-variant pb-3 pt-1"
              >
                <TeamShield shieldUrl={resolveShieldUrl(t.shield_url)} size={48} name={t.name} isMyTeam />
                <View className="flex-1 gap-1">
                  <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={2}>
                    {t.name}
                  </Text>
                  <Text className="font-ui text-[12px] text-neutral-on-surface-variant">{ROLE_LABEL[t.my_role] ?? t.my_role}</Text>
                  <Badge label={s.label} tone={s.tone} />
                </View>
                <AppIcon family="material-icons" name="chevron-right" size={22} color="#869585" />
              </TouchableOpacity>
            );
          })
        )}

        {isOrganizer ? (
          <View className="flex-row gap-2 rounded-lg border border-brand-primary/30 bg-brand-primary/10 p-3">
            <AppIcon name="account-group-outline" size={18} color="#50D675" />
            <Text className="flex-1 font-ui text-[12px] leading-4 text-neutral-on-surface">
              Sos organizador: podés crear torneos, sumar equipos con o sin cuenta y cargar los resultados.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
