import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { NotificationsSkeleton } from '@/components/notifications/NotificationsSkeleton';
import { useAuth } from '@/context/AuthContext';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { supabase } from '@/lib/supabase';
import { fetchNotificationsViewData, markAllNotificationsAsRead, markNotificationAsRead } from '@/lib/notifications-data';
import { NotificationsViewData, NotificationItem } from '@/components/notifications/types';
import { NotificationsListSection } from '@/components/notifications/NotificationsListSection';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { Logger } from '@/lib/logger';
import { deepLinkToHref } from '@/lib/deep-linking';
import { TABLE_WIDTH } from '@/constants/layout';

export default function NotificationsScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();

  const [loading, setLoading] = useState(true);
  const [viewData, setViewData] = useState<NotificationsViewData | null>(null);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [openingNotificationId, setOpeningNotificationId] = useState<string | null>(null);

  // Se extrae el id antes de los callbacks: con `profile?.id` directo en el
  // array de deps, el React Compiler infiere `profile` entero como dependencia
  // (menos específica que la declarada) y desactiva la memoización de la
  // pantalla. Con la variable, lo inferido y lo declarado coinciden.
  const profileId = profile?.id ?? null;

  const notifications = useMemo(() => viewData?.notifications ?? [], [viewData?.notifications]);
  const unreadCount = useMemo(() => notifications.filter((item) => !item.is_read).length, [notifications]);

  const loadNotificationsData = useCallback(async (showBaseLoader = true) => {
    if (!profileId) {
      setLoading(false);
      return;
    }

    try {
      if (showBaseLoader) setLoading(true);
      const data = await fetchNotificationsViewData(profileId);
      setViewData(data);
    } catch (error) {
      Logger.error('No se pudieron cargar las notificaciones', {
        scope: 'notifications.loadNotificationsData',
        profileId,
        error,
      });
      showAlert(
        'Error al cargar',
        getGenericSupabaseErrorMessage(error, 'No se pudieron cargar las notificaciones.')
      );
    } finally {
      setLoading(false);
    }
  }, [profileId, showAlert]);

  useFocusEffect(
    useCallback(() => {
      void loadNotificationsData(true);
    }, [loadNotificationsData])
  );

  useEffect(() => {
    if (!profileId) {
      return;
    }

    const channel = supabase
      .channel(`notifications-screen-${profileId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `profile_id=eq.${profileId}`,
        },
        () => {
          void loadNotificationsData(false);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadNotificationsData, profileId]);

  const markAllAsRead = async () => {
    if (!profileId || unreadCount === 0 || !viewData) {
      return;
    }

    try {
      setMarkingAllRead(true);
      await markAllNotificationsAsRead(profileId);

      setViewData({
        ...viewData,
        notifications: viewData.notifications.map((item) => ({ ...item, is_read: true })),
      });
    } catch (error) {
      Logger.error('No se pudieron marcar todas las notificaciones como leídas', {
        scope: 'notifications.markAllAsRead',
        profileId,
        unreadCount,
        error,
      });
      showAlert('No se pudo marcar', getGenericSupabaseErrorMessage(error, 'No se pudieron marcar como leidas.'));
    } finally {
      setMarkingAllRead(false);
    }
  };

  const openNotification = async (item: NotificationItem) => {
    try {
      setOpeningNotificationId(item.id);

      if (!item.is_read && viewData) {
        await markNotificationAsRead(item.id);

        setViewData({
          ...viewData,
          notifications: viewData.notifications.map((row) =>
            row.id === item.id ? { ...row, is_read: true } : row
          ),
        });
      }

      // Ruteo por tipo. Antes solo SOLICITUD_UNION_EQUIPO navegaba: el resto —
      // incluida SOLICITUD_UNION_ACEPTADA, que justamente le pide al jugador
      // confirmar el traspaso — se marcaba como leída y no hacía nada, dejando
      // al usuario sin forma de llegar a la acción que la notificación pedía.
      const maybeData = (item.data ?? {}) as {
        team_id?: unknown;
        match_id?: unknown;
        matchId?: unknown;
        kind?: unknown;
        url?: unknown;
        conversation_id?: unknown;
        tournament_id?: unknown;
        joined?: unknown;
        from_team_id?: unknown;
      };
      const teamId = typeof maybeData.team_id === 'string' ? maybeData.team_id : null;
      // `matchId`: así lo mandaban las solicitudes de cancelación hasta P3-55.
      const rawMatchId = maybeData.match_id ?? maybeData.matchId;
      const matchId = typeof rawMatchId === 'string' ? rawMatchId : null;
      const conversationId =
        typeof maybeData.conversation_id === 'string' && maybeData.conversation_id
          ? maybeData.conversation_id
          : null;

      // M2: una postulación ACEPTADA a un post de EQUIPO ahora deja una
      // solicitud de unión que el jugador tiene que confirmar (ver M1), y el
      // payload trae el `team_id` justamente en ese caso. El resto de las
      // respuestas —rechazos, y las de posts de JUGADOR, donde el aceptado es
      // el equipo y no hay traspaso que confirmar— siguen yendo al chat.
      const isAcceptedTeamApplication = item.type === 'POSTULACION_RESPONDIDA' && teamId !== null;

      // Te aceptaron y ya estás en el plantel (no tenías equipo): se abre el
      // equipo. La base marca `joined` al guardar el aviso (20261215150000).
      if (maybeData.joined === true && teamId) {
        router.push({ pathname: '/team-manage', params: { teamId } });
        return;
      }

      switch (item.type) {
        case 'SOLICITUD_UNION_EQUIPO':
          // Capitán: la solicitud se modera desde la gestión del equipo.
          if (teamId) router.push({ pathname: '/team-manage', params: { teamId } });
          // Sin `team_id` en el payload la notificación es un callejón sin
          // salida: se marca como leída y no navega a ningún lado.
          else Logger.warn('Notificación sin team_id: no se pudo resolver el destino', {
            scope: 'notifications.openNotification',
            notificationId: item.id,
            type: item.type,
          });
          break;

        case 'SOLICITUD_UNION_ACEPTADA':
        case 'SOLICITUD_UNION_RECHAZADA':
          // Jugador: acá confirma el traspaso que habilita su alta al plantel.
          router.push('/team-requests');
          break;

        case 'DESAFIO_RECIBIDO':
        case 'DESAFIO_ACEPTADO':
        case 'DESAFIO_RECHAZADO': {
          // P3-73: al que desafió y no le respondieron, rivales activos.
          const fromTeamId = maybeData.from_team_id;
          if (typeof fromTeamId === 'string') {
            router.push({ pathname: '/rival-search', params: { expired: '1', teamId: fromTeamId } });
            break;
          }
          router.push('/challenge-inbox');
          break;
        }

        case 'ROL_ACTUALIZADO':
        case 'EXPULSADO_EQUIPO':
          if (teamId) router.push({ pathname: '/team-manage', params: { teamId } });
          else Logger.warn('Notificación sin team_id: no se pudo resolver el destino', {
            scope: 'notifications.openNotification',
            notificationId: item.id,
            type: item.type,
          });
          break;

        case 'POSTULACION_RESPONDIDA':
          // Te aceptaron en el Mercado: el destino es donde se confirma el
          // traspaso, no la bandeja de chats. Ahí es donde la postulación
          // aceptada se convierte en un alta real al plantel.
          //
          // M4: el resto ya no cae en el chat. Un rechazo —o una aceptación de
          // post de JUGADOR— se explica en "Mis postulaciones", que es la
          // pantalla que muestra el estado y qué significa. `/market-chats` sólo
          // tenía sentido cuando ese estado no se podía ver en ningún lado.
          router.push(isAcceptedTeamApplication ? '/team-requests' : '/market-my-applications');
          break;

        case 'POSTULACION_RECIBIDA':
          router.push('/market-chats');
          break;

        case 'MENSAJE_NUEVO':
          // Mensaje del Mercado: el trigger manda el `conversation_id`. Caía en
          // el default y no navegaba (app_logs 27/10: la tocaban varias veces).
          router.push(conversationId ? `/market-chats/${conversationId}` as any : '/market-chats');
          break;

        case 'ANUNCIO':
          // Un aviso general se lee acá mismo: no tiene pantalla de destino, y
          // no es un tipo "sin ruta" que haya que registrar como el default.
          // Excepción: el aviso al capitán de un equipo de un solo integrante
          // (Tanda 7, `nudge_solo_team_captains`) trae `team_id` y lleva a la
          // gestión del equipo, donde está el botón para invitar. Y el aviso de
          // premio del programa de embajadores (`kind: 'ambassador_reward'`,
          // sweep_ambassador_rewards) lleva a la pantalla del embajador.
          // Los avisos a cuentas nuevas sin equipo (`kind: 'new_profile_nudge'`,
          // nudge_new_profiles) traen su destino en `url`.
          // «Buscan rival» (`kind: 'rival_post'`, alert_rival_post) abre la
          // ficha del equipo que publicó, con la `url` que arma el servidor.
          // «Ocultamos tu aviso del Mercado» (`kind: 'market_post_hidden'`,
          // hide_unanswered_team_posts, P3-37) abre los postulados del aviso.
          // «No respondió tu pedido» (`kind: 'join_request_expired'`,
          // expire_join_requests, P3-52) abre «Sumarme a un equipo». No trae `team_id`.
          if (maybeData.kind === 'ambassador_reward') router.push('/ambassador');
          // Invitación a un torneo (`kind: 'tournament_invite'`, P3-20): abre «Anotar mi equipo»
          // con la invitación para aceptar o rechazar (la ficha puede estar en borrador).
          else if (maybeData.kind === 'tournament_invite' && typeof maybeData.tournament_id === 'string')
            router.push({ pathname: '/tournament-join', params: { tournamentId: maybeData.tournament_id } } as never);
          else if (
            maybeData.kind === 'new_profile_nudge' ||
            maybeData.kind === 'rival_post' ||
            maybeData.kind === 'market_post_hidden' ||
            maybeData.kind === 'join_request_expired' ||
            // Avisos de torneos (etapa 4): el rival cargó, las cargas no coinciden,
            // cambió tu partido, «Soy yo», reclamaron un equipo.
            maybeData.kind === 'tournament'
          ) {
            const href = typeof maybeData.url === 'string' ? deepLinkToHref(maybeData.url) : null;
            if (href) router.push(href);
          } else if (teamId) router.push({ pathname: '/team-manage', params: { teamId } });
          break;

        case 'TEMPORADA_INICIADA':
        case 'TEMPORADA_VENCIDA':
          // Avisos de temporada: como ANUNCIO, se leen acá y no tienen pantalla
          // de destino. Además, los avisos generales anteriores al tipo ANUNCIO
          // (20260928230000) se mandaron como TEMPORADA_INICIADA, por ejemplo
          // «Nuevas reglas desde hoy» del 25/09; al tocarlos caían en el default
          // y dejaban un warn «tipo no ruteado» (app_logs, 11/10).
          break;

        default:
          // D11: todo evento de partido —confirmación, cancelación, disputa,
          // WO aprobado/rechazado/automático, recordatorio de 24h— viaja con
          // `match_id` en el payload. Antes caían todas acá y se marcaban como
          // leídas sin llevar a ningún lado: justo las que piden una respuesta
          // en las próximas horas eran las que no accionaban.
          if (matchId) router.push({ pathname: '/match-detail', params: { matchId } });
          else Logger.warn('Notificación sin destino: tipo no ruteado y sin match_id', {
            scope: 'notifications.openNotification',
            notificationId: item.id,
            type: item.type,
          });
          break;
      }
    } catch (error) {
      Logger.error('No se pudo abrir la notificación', {
        scope: 'notifications.openNotification',
        notificationId: item.id,
        type: item.type,
        error,
      });
      showAlert('No se pudo abrir', getGenericSupabaseErrorMessage(error, 'No se pudo abrir la notificación.'));
    } finally {
      setOpeningNotificationId(null);
    }
  };

  if (!profile && !loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-base px-6">
        <Text className="font-displayBlack text-xl uppercase text-neutral-on-surface">No disponible</Text>
        {AlertComponent}
      </View>
    );
  }

  // La suscripcion realtime recarga esta pantalla ante cualquier INSERT/UPDATE.
  // Acotar el esqueleto a la carga inicial evita que la lista desaparezca cada
  // vez que llega una notificacion nueva.
  if (loading && !viewData) {
    return <NotificationsSkeleton />;
  }

  return (
    // `edges={['bottom']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      <SecondaryHeader
        title="Notificaciones"
        rightSlot={
          <TouchableOpacity
            onPress={markAllAsRead}
            disabled={markingAllRead || unreadCount === 0}
            activeOpacity={0.9}
            className={`min-h-[32px] justify-center ${unreadCount > 0 ? '' : 'opacity-50'}`}
          >
            {markingAllRead ? (
              <ActivityIndicator size="small" color="#A0AEA3" />
            ) : (
              <Text className={`font-uiBold text-[13px] ${unreadCount > 0 ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
                Marcar leídas
              </Text>
            )}
          </TouchableOpacity>
        }
      />

      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 18, paddingBottom: 32 }}>
        {/* El conteo pasa de texto gris perdido a badge con peso propio: es el
            dato que el usuario viene a buscar al entrar. Cuando es 0 no
            mostramos un "0 sin leer" en verde — ahi el mensaje tranquilizador
            es el correcto. */}
        {unreadCount > 0 ? (
          <Text className="font-uiBold text-sm text-brand-primary">{unreadCount} sin leer</Text>
        ) : (
          <Text className="font-ui text-sm text-neutral-on-surface-variant">Estás al día</Text>
        )}

        <View className="mt-2">
          <NotificationsListSection
            notifications={notifications}
            openingNotificationId={openingNotificationId}
            onOpenNotification={openNotification}
          />
        </View>
      </ScrollView>

      {AlertComponent}
    </SafeAreaView>
  );
}
