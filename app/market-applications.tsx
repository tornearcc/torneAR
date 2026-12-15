import { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, Image } from 'react-native';
import { useLocalSearchParams, useFocusEffect } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { AppIcon } from '@/components/ui/AppIcon';
import { ExpandablePhoto } from '@/components/ui/image-viewer/ExpandablePhoto';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { useAuth } from '@/context/AuthContext';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { useTeamStore } from '@/stores/teamStore';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { getSupabaseStorageUrl } from '@/lib/supabase-storage';
import { Logger } from '@/lib/logger';
import {
  fetchApplicationsForPost,
  markApplicationsAsSeen,
  respondToApplication,
  type MarketApplicationEntry,
  type MarketPostType,
} from '@/lib/market-applications-api';
import {
  APPLICATION_STATUS_CLASS,
  APPLICATION_STATUS_LABEL,
} from '@/components/market/applicationStatus';
import { isTeamMember } from '@/lib/team-manage-data';
import { PADDED_WIDTH } from '@/constants/layout';
import { firstLetterUpper } from '@/lib/team-helpers';

export default function MarketApplicationsScreen() {
  const { postId, postType } = useLocalSearchParams<{ postId: string; postType: MarketPostType }>();
  const { profile } = useAuth();
  const fetchMyTeams = useTeamStore((s) => s.fetchMyTeams);
  const { showAlert, AlertComponent } = useCustomAlert();

  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<MarketApplicationEntry[]>([]);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  // M6: abrir esta pantalla ES el acuse de recibo. Es lo único que produce el
  // estado VISTA, que existía en el CHECK y en la UI pero no se escribía nunca.
  // Va después de pintar la lista y sin bloquearla: el dueño no pidió esto, así
  // que no puede costarle ni un spinner ni un cartel de error si falla.
  const markSeen = useCallback(async (id: string, type: MarketPostType) => {
    try {
      const seenIds = await markApplicationsAsSeen(id, type);
      if (seenIds.length === 0) return;
      setApplications((prev) =>
        prev.map((entry) => (seenIds.includes(entry.id) ? { ...entry, status: 'VISTA' } : entry)),
      );
    } catch (err) {
      Logger.warn('No se pudieron marcar las postulaciones como vistas', {
        scope: 'market-applications.markSeen',
        postId: id,
        postType: type,
        error: err,
      });
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!postId || !postType) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await fetchApplicationsForPost(postId, postType);
      setApplications(data);
      void markSeen(postId, postType);
    } catch (err) {
      Logger.error('No se pudieron cargar las postulaciones de la publicación', {
        scope: 'market-applications.loadData',
        postId,
        postType,
        error: err,
      });
      showAlert('Error', getGenericSupabaseErrorMessage(err, 'No se pudieron cargar las postulaciones.'));
    } finally {
      setLoading(false);
    }
  }, [postId, postType, showAlert, markSeen]);

  useFocusEffect(useCallback(() => { void loadData(); }, [loadData]));

  async function handleRespond(entry: MarketApplicationEntry, status: 'ACEPTADA' | 'RECHAZADA') {
    setRespondingId(entry.id);
    try {
      const postTeamId = await respondToApplication(entry.id, postType, status, entry.notifyProfileId, postId);
      await loadData();

      // Sin equipo, el jugador entra en el momento; con equipo, confirma el
      // traspaso desde "Mis solicitudes" (P3-52). El mensaje dice cuál de las
      // dos pasó, para que el capitán no espere a alguien que no aparece.
      //
      // M5: y tiene que decir además que el aviso se cerró y que el resto quedó
      // rechazado. Es un efecto irreversible desde la UI (para volver a buscar
      // hay que publicar de nuevo): enterarse al no encontrar la publicación en
      // el Mercado no es aceptable.
      if (status === 'ACEPTADA') {
        const teamId = postType === 'TEAM' ? postTeamId : entry.displayId;
        const playerId = postType === 'TEAM' ? entry.notifyProfileId : profile?.id;
        const joined = teamId && playerId ? await isTeamMember(teamId, playerId) : false;
        // El que entró soy yo: que Inicio y el selector ya muestren el equipo.
        if (joined && postType === 'PLAYER' && playerId) await fetchMyTeams(playerId);

        if (joined) {
          showAlert(
            postType === 'TEAM' ? '¡Ya está en el equipo!' : `¡Ya estás en ${entry.displayName}!`,
            postType === 'TEAM'
              ? `${entry.displayName} ya aparece en tu plantel. Cerramos la publicación y rechazamos las postulaciones que quedaban.`
              : 'Ya sos parte del plantel. Cerramos tu publicación y rechazamos las postulaciones que quedaban.',
          );
          return;
        }
        showAlert(
          'Postulación aceptada',
          postType === 'TEAM'
            ? `Le avisamos a ${entry.displayName} que puede sumarse: va a aparecer en el plantel cuando confirme el traspaso desde "Mis solicitudes". Cerramos la publicación y rechazamos las postulaciones que quedaban.`
            : `Le avisamos a ${entry.displayName}. Cerramos la publicación y rechazamos las postulaciones que quedaban.`,
        );
      }
    } catch (err) {
      Logger.error('No se pudo responder la postulación', {
        scope: 'market-applications.handleRespond',
        applicationId: entry.id,
        postId,
        postType,
        status,
        error: err,
      });
      showAlert('Error', getGenericSupabaseErrorMessage(err));
    } finally {
      setRespondingId(null);
    }
  }

  const bucket = postType === 'TEAM' ? 'avatars' : 'shields';

  function resolveImageUrl(path: string | null): string | null {
    if (!path) return null;
    if (path.startsWith('http')) return path;
    return getSupabaseStorageUrl(bucket, path);
  }

  if (loading) return <GlobalLoader label="Cargando postulaciones..." />;

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader
        title={`Postulaciones ${postType === 'TEAM' ? 'de jugadores' : 'de equipos'}`}
      />

      <FlatList
        data={applications}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ ...PADDED_WIDTH, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 48 }}
        ListEmptyComponent={
          <View className="items-center py-16">
            <AppIcon family="material-community" name="inbox-outline" size={40} color="#869585" />
            <Text className="mt-3 text-center font-ui text-sm text-neutral-on-surface-variant">
              Todavía no recibiste postulaciones.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const imageUrl = resolveImageUrl(item.displayAvatarOrShieldUrl);
          const isPending = item.status === 'PENDIENTE' || item.status === 'VISTA';
          const isResponding = respondingId === item.id;

          return (
            <View className="border-b border-surface-variant py-4">
              <View className="flex-row items-center gap-3">
                {imageUrl ? (
                  // Post de EQUIPO: se postulan jugadores (displayId = profile.id).
                  // Post de JUGADOR: se postulan equipos (displayId = team.id).
                  <ExpandablePhoto
                    uri={imageUrl}
                    subject={postType === 'TEAM'
                      ? { kind: 'avatar', profileId: item.displayId }
                      : { kind: 'shield', teamId: item.displayId }}
                    title={item.displayName}
                  >
                    <Image source={{ uri: imageUrl }} style={{ width: 44, height: 44, borderRadius: 22 }} />
                  </ExpandablePhoto>
                ) : (
                  <View className="h-11 w-11 items-center justify-center rounded-full bg-surface-high">
                    <AppIcon
                      family="material-community"
                      name={postType === 'TEAM' ? 'account' : 'shield-account'}
                      size={20}
                      color="#50D675"
                    />
                  </View>
                )}
                <View className="flex-1">
                  <Text className="font-uiBold text-[15px] text-neutral-on-surface" numberOfLines={2}>
                    {item.displayName}
                  </Text>
                  {item.displaySubtitle ? (
                    <Text className="font-ui text-xs text-neutral-on-surface-variant" numberOfLines={1}>
                      {item.displaySubtitle === item.displaySubtitle.toUpperCase() ? firstLetterUpper(item.displaySubtitle.replaceAll('_', ' ')) : item.displaySubtitle}
                    </Text>
                  ) : null}
                </View>
                <View className={`rounded px-2 py-0.5 ${APPLICATION_STATUS_CLASS[item.status].bg}`}>
                  <Text className={`font-uiBold text-[11px] ${APPLICATION_STATUS_CLASS[item.status].text}`}>
                    {APPLICATION_STATUS_LABEL[item.status]}
                  </Text>
                </View>
              </View>

              {isPending && (
                <View className="mt-3 flex-row gap-2.5">
                  <TouchableOpacity
                    onPress={() => void handleRespond(item, 'RECHAZADA')}
                    disabled={isResponding}
                    activeOpacity={0.8}
                    className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant"
                  >
                    <Text className="font-uiBold text-sm text-danger-error">Rechazar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleRespond(item, 'ACEPTADA')}
                    disabled={isResponding}
                    activeOpacity={0.8}
                    className="min-h-[44px] flex-1 items-center justify-center rounded-lg bg-brand-primary"
                  >
                    <Text className="font-uiBold text-sm" style={{ color: '#003914' }}>Aceptar</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        }}
      />
      {AlertComponent}
    </View>
  );
}
