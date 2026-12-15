import { useCallback, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { useTeamStore } from '@/stores/teamStore';
import { GlobalLoader } from '@/components/GlobalLoader';
import { GlobalHeader } from '@/components/GlobalHeader';
import { ProfileSkeleton } from '@/components/profile/ProfileSkeleton';
import { AppIcon } from '@/components/ui/AppIcon';
import { getAuthErrorMessage, getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { fetchProfileViewData } from '@/lib/profile-data';
import { leaveTeam, getTeamActionErrorMessage } from '@/lib/team-manage-data';
import { ProfileViewData, TeamItem } from '@/components/profile/types';
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { ProfileStatsGrid } from '@/components/profile/ProfileStatsGrid';
import { ProfileBadgesSection } from '@/components/profile/ProfileBadgesSection';
import { ProfileTournamentsSection } from '@/components/tournaments/ProfileTournamentsSection';
import { ProfileInviteCard } from '@/components/profile/ProfileInviteCard';
import { ProfileTeamsSection } from '@/components/profile/ProfileTeamsSection';
import { CareerTimeline } from '@/components/profile/CareerTimeline';
import { ProfileSettingsSection } from '@/components/profile/ProfileSettingsSection';
import { ProfileFeedbackCard } from '@/components/profile/ProfileFeedbackCard';
import { ProfileSocialSection } from '@/components/profile/ProfileSocialSection';
import { ProfileMoreSection } from '@/components/profile/ProfileMoreSection';
import { useUnreadChatsCount } from '@/hooks/useBadgeCounts';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { useTournamentsAccess } from '@/hooks/useTournamentsAccess';
import { Logger } from '@/lib/logger';
import { TABLE_WIDTH } from '@/constants/layout';

export default function ProfileScreen() {
  const { signOut, profile } = useAuth();
  // Perfil › Mensajes (rediseño, etapa 5): el contador que antes estaba en el header del Mercado.
  const unreadMessages = useUnreadChatsCount(profile?.id ?? null);
  const tabBarInset = useTabBarInset();
  const tournamentsAccess = useTournamentsAccess();
  const { fetchMyTeams, activeTeamId, setActiveTeam } = useTeamStore();
  const [loading, setLoading] = useState(true);
  const [viewData, setViewData] = useState<ProfileViewData | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  // Abandonar equipo (ConfirmDialog custom, no Alert nativo).
  const [teamToLeave, setTeamToLeave] = useState<TeamItem | null>(null);
  // Cerrar sesión pide confirmación: con un solo toque era fácil salir sin
  // querer (reporte #7761 de PrimeTestLab, S-02).
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  const { showAlert, AlertComponent } = useCustomAlert();

  const loadProfileData = useCallback(async () => {
    if (!profile) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const data = await fetchProfileViewData(profile);
      setViewData(data);
    } catch (error) {
      Logger.error('No se pudo cargar la pantalla de perfil', {
        scope: 'tabs.profile.loadProfileData',
        profileId: profile.id,
        error,
      });
      showAlert('Error al cargar perfil', getGenericSupabaseErrorMessage(error, 'No se pudo cargar la informacion de perfil.'));
    } finally {
      setLoading(false);
    }
  }, [profile, showAlert]);

  useFocusEffect(
    useCallback(() => {
      void loadProfileData();
    }, [loadProfileData])
  );

  const handleConfirmLeaveTeam = useCallback(async () => {
    if (!teamToLeave || !profile || isLeaving) return;
    setIsLeaving(true);
    try {
      await leaveTeam(teamToLeave.id);
      await fetchMyTeams(profile.id);
      await loadProfileData();
      setTeamToLeave(null);
      Logger.info('El usuario abandonó el equipo desde el perfil', {
        scope: 'tabs.profile.handleConfirmLeaveTeam',
        teamId: teamToLeave.id,
        profileId: profile.id,
      });
      showAlert('Saliste del equipo', `Tu ciclo en ${teamToLeave.name} quedó cerrado en tu trayectoria.`);
    } catch (error) {
      // CAPTAIN_MUST_TRANSFER / ACTIVE_MATCH llegan tipados desde la RPC.
      Logger.error('No se pudo abandonar el equipo desde el perfil', {
        scope: 'tabs.profile.handleConfirmLeaveTeam',
        teamId: teamToLeave.id,
        profileId: profile.id,
        error,
      });
      setTeamToLeave(null);
      showAlert('No pudimos sacarte del equipo', getTeamActionErrorMessage(error, 'No se pudo abandonar el equipo.'));
    } finally {
      setIsLeaving(false);
    }
  }, [teamToLeave, profile, isLeaving, fetchMyTeams, loadProfileData, showAlert]);

  const handleSignOut = async () => {
    try {
      setIsSigningOut(true);
      await signOut();
      Logger.info('Sesión cerrada desde el perfil', {
        scope: 'tabs.profile.handleSignOut',
      });
    } catch (error) {
      Logger.error('Fallo el cierre de sesión desde el perfil', {
        scope: 'tabs.profile.handleSignOut',
        error,
      });
      showAlert('Error al cerrar sesión', getAuthErrorMessage(error, 'login'));
    } finally {
      setIsSigningOut(false);
    }
  };

  // Esqueleto solo en la carga inicial; los refrescos por foco conservan el
  // contenido para no parpadear. GlobalLoader queda reservado para acciones
  // bloqueantes (cerrar sesion), que si justifican tapar la pantalla.
  if (loading && !viewData) {
    return (
      <View className="flex-1 bg-surface-base">
        <GlobalHeader />
        <ProfileSkeleton />
      </View>
    );
  }

  if (!profile || !viewData) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-base px-6">
        <Text className="font-displayBlack text-xl uppercase text-neutral-on-surface">Perfil no disponible</Text>
        <Text className="font-ui mt-2 text-center text-neutral-on-surface-variant">No se pudo obtener la informacion de perfil en este momento.</Text>

        {AlertComponent}
      </View>
    );
  }

  const isEmbajador = viewData.badges.some((b) => b.slug === 'embajador' && b.isEarned);

  return (
    <View className="flex-1 bg-surface-base">
      <GlobalHeader />
      {/* `paddingBottom: 114` fijo dejaba el boton de Cerrar Sesion debajo de
          la Tab Bar en los equipos con inset grande. */}
      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 18, paddingBottom: tabBarInset }}>
        <ProfileHeader profile={viewData.profile} isEmbajador={isEmbajador} />
        <ProfileStatsGrid stats={viewData.stats} />
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.push({ pathname: '/profile-stats', params: { profileId: viewData.profile.id } })}
          className="min-h-[48px] flex-row items-center gap-3 border-b border-surface-variant"
        >
          <AppIcon family="material-community" name="chart-timeline-variant" size={18} color="#A0AEA3" />
          <Text className="font-uiBold flex-1 text-sm text-neutral-on-surface">Ver stats detalladas</Text>
          <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
        </TouchableOpacity>
        <ProfileTeamsSection
          teams={viewData.teams}
          onCreateTeam={() => router.push('/team-create')}
          onJoinTeam={() => router.push('/team-join')}
          onOpenRequests={() => router.push('/team-requests')}
          onTeamPress={(teamId) => router.push({ pathname: '/team-manage', params: { teamId } })}
          onLeaveTeam={setTeamToLeave}
          activeTeamId={activeTeamId}
          onSetActiveTeam={(team) => setActiveTeam(team.id, team.name)}
        />
        <ProfileMoreSection
          unreadMessages={unreadMessages}
          onMessages={() => router.push('/market-chats')}
          onCensus={() => router.push('/censo')}
          onAmbassador={() => router.push('/ambassador')}
          onTournaments={tournamentsAccess.isOrganizer || tournamentsAccess.isStaff ? () => router.push('/organizer' as never) : undefined}
        />
        <ProfileBadgesSection badges={viewData.badges} />
        <ProfileTournamentsSection profileId={viewData.profile.id} />
        <ProfileInviteCard
          profileId={viewData.profile.id}
          username={viewData.profile.username}
          displayName={viewData.profile.full_name}
          isEmbajador={isEmbajador}
          onError={(message) => showAlert('No se pudo compartir', message)}
        />
        <CareerTimeline profileId={viewData.profile.id} />
        {profile.is_admin && (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => router.push('/admin' as never)}
            className="mt-6 min-h-[44px] flex-row items-center justify-center gap-2 rounded-lg border border-surface-variant"
          >
            <AppIcon family="material-community" name="shield-account" size={16} color="#FABD32" />
            <Text className="font-uiBold text-sm text-warning-tertiary">
              Panel de administración
            </Text>
          </TouchableOpacity>
        )}
        <ProfileFeedbackCard profileId={profile?.id} />
        <ProfileSocialSection
          onError={(message) => showAlert('No pudimos abrir la red', message)}
        />
        <ProfileSettingsSection isSigningOut={isSigningOut} onSignOut={() => setConfirmSignOut(true)} />
      </ScrollView>

      <ConfirmDialog
        visible={teamToLeave !== null}
        title="Abandonar equipo"
        message={`Tu ciclo en ${teamToLeave?.name ?? 'este equipo'} se cerrará y quedará registrado en tu trayectoria. Las estadísticas ganadas se conservan.`}
        confirmLabel="Abandonar"
        cancelLabel="Cancelar"
        confirmTone="danger"
        loading={isLeaving}
        onConfirm={() => void handleConfirmLeaveTeam()}
        onCancel={() => setTeamToLeave(null)}
      />

      <ConfirmDialog
        visible={confirmSignOut}
        title="Cerrar sesión"
        message="¿Querés cerrar sesión en este dispositivo?"
        confirmLabel="Cerrar sesión"
        cancelLabel="Cancelar"
        confirmTone="danger"
        onConfirm={() => {
          setConfirmSignOut(false);
          void handleSignOut();
        }}
        onCancel={() => setConfirmSignOut(false)}
      />

      {AlertComponent}

      {isSigningOut && <GlobalLoader label="Cerrando sesión" />}
    </View>
  );
}
