import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlobalLoader } from '@/components/GlobalLoader';
import { MyApplicationCard } from '@/components/market/MyApplicationCard';
import { useAuth } from '@/context/AuthContext';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  fetchMyMarketApplications,
  getMarketApplicationErrorMessage,
  type ApplicationStatus,
  type MyMarketApplicationEntry,
} from '@/lib/market-applications-api';
import { Logger } from '@/lib/logger';
import { useTeamStore } from '@/stores/teamStore';
import { TABLE_WIDTH } from '@/constants/layout';

type FilterOption = 'TODAS' | ApplicationStatus;

const FILTER_OPTIONS: FilterOption[] = ['TODAS', 'PENDIENTE', 'VISTA', 'ACEPTADA', 'RECHAZADA'];

const FILTER_LABEL: Record<FilterOption, string> = {
  TODAS: 'Todas',
  PENDIENTE: 'Pendiente',
  VISTA: 'Vista',
  ACEPTADA: 'Aceptada',
  RECHAZADA: 'Rechazada',
};

/**
 * M4 — "Mis postulaciones": el estado de lo que YO mandé al Mercado.
 *
 * El circuito de postulaciones estaba completo del lado del dueño del aviso
 * (lista, `VISTA`, aceptar/rechazar, cierre en cascada) y mudo del lado del
 * postulante: el estado se escribía correctamente pero no existía ninguna
 * pantalla donde mirarlo. El único rastro era la notificación, que desaparece
 * apenas se marca como leída.
 *
 * Sin alertas ni modales nativos: `useCustomAlert` para los errores y
 * `EmptyState` para los vacíos, igual que el resto de la app.
 */
export default function MarketMyApplicationsScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();
  const { myTeams, fetchMyTeams } = useTeamStore();

  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<MyMarketApplicationEntry[]>([]);
  const [filter, setFilter] = useState<FilterOption>('TODAS');

  const loadData = useCallback(async () => {
    if (!profile) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      // Los equipos se refrescan junto: dicen si «Aceptada» ya es estar adentro.
      const [data] = await Promise.all([fetchMyMarketApplications(), fetchMyTeams(profile.id)]);
      setApplications(data);
    } catch (error) {
      Logger.error('No se pudieron cargar las postulaciones del usuario', {
        scope: 'market-my-applications.loadData',
        profileId: profile.id,
        error,
      });
      showAlert(
        'Error al cargar tus postulaciones',
        getMarketApplicationErrorMessage(error, 'No se pudieron cargar tus postulaciones.'),
      );
    } finally {
      setLoading(false);
    }
  }, [profile, showAlert, fetchMyTeams]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const filtered = useMemo(
    () => (filter === 'TODAS' ? applications : applications.filter((a) => a.status === filter)),
    [applications, filter],
  );

  // La única postulación con un siguiente paso propio es la aceptada en un post
  // de EQUIPO cuando ya tenía otro equipo: falta que confirme el traspaso (M1).
  // Sin equipo se entra directo (P3-52) y no queda nada por hacer.
  const myTeamIds = useMemo(() => new Set(myTeams.map((t) => t.id)), [myTeams]);
  const goToTransfer = useCallback(() => router.push('/team-requests'), [router]);

  if (loading) return <GlobalLoader label="Cargando tus postulaciones" />;

  return (
    // `edges={['bottom']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      <SecondaryHeader
        title="Mis postulaciones"
        subtitle="Seguimiento de las postulaciones que enviaste."
      />

      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 18, paddingBottom: 36 }}>
        <View className="flex-row flex-wrap gap-2">
          {FILTER_OPTIONS.map((option) => {
            const active = filter === option;
            return (
              <TouchableOpacity
                key={option}
                activeOpacity={0.9}
                onPress={() => setFilter(option)}
                className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${active ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`}
              >
                <Text
                  className={`font-uiBold text-[13px] ${active ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}
                >
                  {FILTER_LABEL[option]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View className="mt-2">
          {filtered.length === 0 ? (
            applications.length === 0 ? (
              <EmptyState
                icon="send-outline"
                title="Sin postulaciones"
                description="Cuando te postules a una publicación del Mercado vas a poder seguir acá si la vieron, si te aceptaron o si te rechazaron."
                actionLabel="Ir al Mercado"
                onAction={() => router.push('/(tabs)/market')}
              />
            ) : (
              <EmptyState
                compact
                icon="filter-variant"
                title="Nada con ese estado"
                description="Probá con otro filtro para ver el resto de tus postulaciones."
              />
            )
          ) : (
            filtered.map((entry) => {
              const accepted = entry.postType === 'TEAM' && entry.status === 'ACEPTADA';
              const alreadyMember = accepted && entry.targetId !== null && myTeamIds.has(entry.targetId);
              const needsTransfer = accepted && !alreadyMember;
              return (
                <MyApplicationCard
                  key={`${entry.postType}-${entry.id}`}
                  entry={entry}
                  alreadyMember={alreadyMember}
                  onAction={needsTransfer ? goToTransfer : undefined}
                  actionLabel={needsTransfer ? 'Confirmar traspaso' : undefined}
                />
              );
            })
          )}
        </View>
      </ScrollView>

      {AlertComponent}
    </SafeAreaView>
  );
}
