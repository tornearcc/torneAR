import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAuth } from '@/context/AuthContext';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  cancelJoinRequest,
  fetchMyPendingJoinRequests,
  fetchTeamsMissingPlayers,
  findTeamByCode,
  sendJoinRequest,
  type MyPendingJoinRequest,
  type TeamPreview,
} from '@/lib/team-join-data';
import type { TeamMissingPlayers } from '@/lib/team-join-missing';
import { Logger } from '@/lib/logger';
import { normalizeTeamInviteCode } from '@/lib/team-invite-link';
import { fetchTeamPosts, type MarketTeamPost } from '@/lib/market-api';
import { findTeamByClaimCode, findUsedClaimCode } from '@/lib/tournaments-api';
import { usedClaimCodeAlert } from '@/lib/tournament-helpers';
import { FindTeamSection } from '@/components/team-join/FindTeamSection';
import { PendingJoinRequests } from '@/components/team-join/PendingJoinRequests';
import { TeamJoinCard } from '@/components/team-join/TeamJoinCard';
import { TABLE_WIDTH } from '@/constants/layout';
import { useTeamStore } from '@/stores/teamStore';

export default function TeamJoinScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();

  // `code` llega del link de invitación a un equipo (lib/team-invite-link.ts,
  // vía lib/deep-linking.ts): se carga y se busca solo, así quien toca el link
  // ve el equipo directamente y sólo tiene que mandar la solicitud.
  const { code: codeParam } = useLocalSearchParams<{ code?: string }>();
  const linkCode = normalizeTeamInviteCode(typeof codeParam === 'string' ? codeParam : null);

  const [inviteCode, setInviteCode] = useState(linkCode ?? '');
  const [searching, setSearching] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [team, setTeam] = useState<TeamPreview | null>(null);
  // Rediseño, etapa 2: debajo del código, los equipos de tu zona a los que les falta uno.
  const [teamPosts, setTeamPosts] = useState<MarketTeamPost[]>([]);
  const zone = profile?.zone ?? null;
  const profileId = profile?.id ?? null;
  const [teamsMissing, setTeamsMissing] = useState<TeamMissingPlayers[]>([]);
  const scrollRef = useRef<ScrollView>(null);
  const [myRequests, setMyRequests] = useState<MyPendingJoinRequest[]>([]);
  const [requestToCancel, setRequestToCancel] = useState<MyPendingJoinRequest | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const requestedTeamIds = useMemo(() => new Set(myRequests.map((r) => r.team.id)), [myRequests]);
  const sentRequest = team ? (myRequests.find((r) => r.team.id === team.id) ?? null) : null;

  const loadMyRequests = useCallback(async () => {
    if (!profileId) return;
    try {
      setMyRequests(await fetchMyPendingJoinRequests(profileId));
    } catch (error) {
      // Sin esto la pantalla sirve igual: la base no deja duplicar un pedido.
      Logger.warn('No se pudieron cargar los pedidos de ingreso propios', { scope: 'team-join.loadMyRequests', profileId, error });
    }
  }, [profileId]);

  useFocusEffect(
    useCallback(() => {
      void loadMyRequests();
    }, [loadMyRequests]),
  );

  useEffect(() => {
    if (!zone || !profileId) return;
    let cancelled = false;
    fetchTeamsMissingPlayers(zone)
      .then((teams) => {
        if (!cancelled) setTeamsMissing(teams);
      })
      .catch((error: unknown) => {
        Logger.warn('No se pudieron cargar los equipos de la zona que necesitan jugadores', { scope: 'team-join.loadTeamsMissing', zone, error });
      });
    return () => {
      cancelled = true;
    };
  }, [zone, profileId]);

  // Tocar un equipo de la lista lo deja elegido como si se hubiera buscado por
  // código: misma tarjeta y mismo «Enviar solicitud», que avisa al capitán.
  const handlePickTeam = (picked: TeamMissingPlayers) => {
    const { members: _members, missing: _missing, ...preview } = picked;
    Logger.info('Equipo elegido de la lista de la zona', { scope: 'team-join.handlePickTeam', teamId: picked.id, members: picked.members });
    setTeam(preview);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  useEffect(() => {
    let cancelled = false;
    fetchTeamPosts(undefined, zone)
      .then((posts) => {
        if (!cancelled) setTeamPosts(posts.slice(0, 3));
      })
      .catch((error: unknown) => {
        Logger.warn('No se pudieron cargar los equipos a los que les falta uno', { scope: 'team-join.loadTeamPosts', zone, error });
      });
    return () => {
      cancelled = true;
    };
  }, [zone]);

  const normalizedCode = inviteCode.trim().toUpperCase();

  // Poner el código del propio equipo pasa seguido (9 personas en la semana del
  // 16 al 22/12): en vez de dejar un aviso sin salida, se lo lleva a su equipo.
  const showAlreadyMember = (teamId: string, teamName: string) => {
    setTeam(null);
    showAlert(
      'Ya estás en ese equipo',
      `Ya formás parte de ${teamName}. El código sirve para que se sumen tus compañeros.`,
      () => router.replace({ pathname: '/team-manage', params: { teamId } }),
    );
  };

  const findTeam = async (code: string) => {
    if (code.length < 6) {
      showAlert('Código inválido', 'Revisá el código de invitación e intentá nuevamente.');
      return;
    }

    try {
      setSearching(true);
      const foundTeam = await findTeamByCode(code);

      if (!foundTeam) {
        // Los capitanes del torneo pegan acá el código con el que el organizador
        // les pasa un equipo cargado sin cuenta: si lo es, van a «Reclamar mi equipo».
        const claimable = await findTeamByClaimCode(code);
        if (claimable.error === null) {
          Logger.info('Código de reclamo de torneo ingresado en «Unirme a un equipo»; se deriva a reclamar', {
            scope: 'team-join.handleFindTeam',
            fromLink: code === linkCode,
          });
          router.push({ pathname: '/tournament-claim', params: { code } });
          return;
        }
        const used = await findUsedClaimCode(code);
        if (used) {
          const { title, message } = usedClaimCodeAlert(used);
          setTeam(null);
          showAlert(
            title,
            message,
            used.is_member ? () => router.replace({ pathname: '/team-manage', params: { teamId: used.team_id } }) : undefined,
          );
          return;
        }
        Logger.warn('Código de invitación sin equipo asociado', {
          scope: 'team-join.handleFindTeam',
          codeLength: code.length,
          fromLink: code === linkCode,
        });
        setTeam(null);
        showAlert('No encontrado', 'No existe un equipo con ese código.');
        return;
      }

      if (useTeamStore.getState().myTeams.some((t) => t.id === foundTeam.id)) {
        showAlreadyMember(foundTeam.id, foundTeam.name);
        return;
      }

      setTeam(foundTeam);
    } catch (error) {
      Logger.error('No se pudo validar el código de invitación', {
        scope: 'team-join.handleFindTeam',
        error,
      });
      showAlert('Error al buscar equipo', getGenericSupabaseErrorMessage(error, 'No se pudo validar el código de invitación.'));
    } finally {
      setSearching(false);
    }
  };

  const handleFindTeam = () => findTeam(normalizedCode);

  // Una sola búsqueda automática por código de link, aunque la pantalla se
  // vuelva a renderizar o el mismo link se toque dos veces.
  const searchedLinkCode = useRef<string | null>(null);
  useEffect(() => {
    if (!linkCode || searchedLinkCode.current === linkCode) return;
    searchedLinkCode.current = linkCode;
    setInviteCode(linkCode);
    void findTeam(linkCode);
    // `findTeam` cambia en cada render; lo que dispara la búsqueda es el código.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkCode]);

  const handleJoinTeam = async () => {
    if (!profile || !team) return;

    try {
      setSubmittingRequest(true);
      
      await sendJoinRequest(team.id, {
        id: profile.id,
        full_name: profile.full_name,
        username: profile.username
      }, team.name);

      Logger.info('Solicitud de unión a equipo enviada', {
        scope: 'team-join.handleJoinTeam',
        teamId: team.id,
        profileId: profile.id,
      });

      // La misma tarjeta pasa a «Pedido enviado», con cancelar y ver otros equipos.
      await loadMyRequests();
    } catch (error: any) {
      if (error?.message === 'ALREADY_MEMBER') {
        Logger.warn('Solicitud de unión rechazada: el usuario ya es miembro', {
          scope: 'team-join.handleJoinTeam',
          teamId: team.id,
          profileId: profile.id,
        });
        showAlreadyMember(team.id, team.name);
      } else if (error?.message === 'REQUEST_PENDING') {
        Logger.warn('Solicitud de unión rechazada: ya hay una pendiente', {
          scope: 'team-join.handleJoinTeam',
          teamId: team.id,
          profileId: profile.id,
        });
        await loadMyRequests();
        showAlert('Pedido ya enviado', 'Ya le pediste entrar a este equipo. Esperá la respuesta del capitán.');
      } else {
        Logger.error('No se pudo enviar la solicitud de unión al equipo', {
          scope: 'team-join.handleJoinTeam',
          teamId: team.id,
          profileId: profile.id,
          code: error?.code,
          error,
        });
        const fallbackMessage = error?.code === '42501'
          ? 'No tenés permisos para enviar solicitudes. Cerrá sesión, volvé a entrar e intentá de nuevo.'
          : 'No se pudo completar el envío de la solicitud.';
        showAlert('Error al enviar solicitud', getGenericSupabaseErrorMessage(error, fallbackMessage));
      }
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleSeeOthers = () => {
    setTeam(null);
    setInviteCode('');
  };

  const handleCancelRequest = async () => {
    if (!requestToCancel) return;
    const { id, team: requestTeam } = requestToCancel;
    try {
      setCancelling(true);
      const cancelled = await cancelJoinRequest(id);
      Logger.info('Pedido de ingreso cancelado por el jugador', { scope: 'team-join.handleCancelRequest', requestId: id, teamId: requestTeam.id, cancelled });
      await loadMyRequests();
      if (!cancelled) showAlert('Ya te respondieron', `${requestTeam.name} ya respondió tu pedido. Miralo en «Mis solicitudes».`);
    } catch (error) {
      Logger.error('No se pudo cancelar el pedido de ingreso', { scope: 'team-join.handleCancelRequest', requestId: id, teamId: requestTeam.id, error });
      showAlert('No se pudo cancelar', getGenericSupabaseErrorMessage(error, 'Intentá de nuevo en unos segundos.'));
    } finally {
      setCancelling(false);
      setRequestToCancel(null);
    }
  };

  return (
    // `edges={['bottom']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      <SecondaryHeader
        title="Sumarme a un equipo"
        subtitle="Con el código de un amigo o buscando uno en tu zona."
      />

      <ScrollView ref={scrollRef} className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 18, paddingBottom: 36 }}>
        <View className="gap-3">
          <View>
            <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">¿Te pasaron un código?</Text>
            <TextInput
              value={inviteCode}
              onChangeText={(value) => setInviteCode(value.toUpperCase())}
              placeholder="Ej: A1B2C3D4"
              autoCapitalize="characters"
              placeholderTextColor="#869585"
              className="font-ui rounded-lg border border-surface-variant bg-surface-low px-4 py-3.5 text-[15px] text-neutral-on-surface"
              maxLength={12}
            />
          </View>

          <TouchableOpacity
            onPress={handleFindTeam}
            activeOpacity={0.9}
            disabled={searching}
            className={`min-h-[48px] flex-row items-center justify-center rounded-lg bg-brand-primary ${searching ? 'opacity-50' : ''}`}
          >
            {searching ? (
              <ActivityIndicator size="small" color="#003914" />
            ) : (
              <>
                <AppIcon family="material-community" name="magnify" size={18} color="#003914" />
                <Text className="font-uiBold ml-2 text-base text-[#003914]">Buscar equipo</Text>
              </>
            )}
          </TouchableOpacity>
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Si te mandaron un link, abrilo y entrás directo.</Text>
        </View>

        {!team && <PendingJoinRequests requests={myRequests} onCancel={setRequestToCancel} />}

        {!team && (
          <FindTeamSection
            zone={zone}
            posts={teamPosts}
            onOpenPost={() => router.navigate({ pathname: '/(tabs)/market', params: { tab: 'equipos', ts: String(Date.now()) } })}
            onPublish={() => router.push({ pathname: '/(modals)/market-create', params: { type: 'PLAYER' } })}
            teamsMissing={teamsMissing}
            onPickTeam={handlePickTeam}
            requestedTeamIds={requestedTeamIds}
          />
        )}

        {team && (
          <TeamJoinCard
            team={team}
            sent={sentRequest !== null}
            submitting={submittingRequest}
            onSend={handleJoinTeam}
            onCancelRequest={() => setRequestToCancel(sentRequest)}
            onSeeOthers={handleSeeOthers}
          />
        )}
      </ScrollView>

      <ConfirmDialog
        visible={requestToCancel !== null}
        title="¿Cancelar el pedido?"
        message={`${requestToCancel?.team.name ?? 'El equipo'} ya no lo va a ver. Podés volver a pedirlo cuando quieras.`}
        confirmLabel="Cancelar pedido"
        cancelLabel="Volver"
        confirmTone="danger"
        loading={cancelling}
        onConfirm={() => void handleCancelRequest()}
        onCancel={() => setRequestToCancel(null)}
      />

      {AlertComponent}
    </SafeAreaView>
  );
}