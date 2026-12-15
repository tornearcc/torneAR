import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';

import { AppIcon } from '@/components/ui/AppIcon';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { TeamManageSkeleton } from '@/components/team-manage/TeamManageSkeleton';
import { useAuth } from '@/context/AuthContext';
import { useTeamStore } from '@/stores/teamStore';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { resizeForUpload } from '@/lib/image-resize';
import { Logger } from '@/lib/logger';
import { shareTeamInvite } from '@/lib/share-team-invite';
import { supabase } from '@/lib/supabase';
import { TEAM_CATEGORY_OPTIONS, TEAM_FORMAT_OPTIONS, getTeamRoleLabel, TeamCategory, TeamFormat, TeamRole } from '@/lib/team-options';
import { allowedRolesToAssign, canManageMember } from '@/lib/team-helpers';
import { useCustomAlert } from '@/hooks/useCustomAlert';

import { TeamManageHeader } from '@/components/team-manage/TeamManageHeader';
import { TeamManagePendingRequests } from '@/components/team-manage/TeamManagePendingRequests';
import { TeamManageHistoryRequests } from '@/components/team-manage/TeamManageHistoryRequests';
import { TeamMembersList } from '@/components/team-manage/TeamMembersList';
import { MixedCompositionCard } from '@/components/team-manage/MixedCompositionCard';
import { TeamAmbassadorLinkCard } from '@/components/team-manage/TeamAmbassadorLinkCard';
import { ShieldPickerDialog } from '@/components/team-manage/ShieldPickerDialog';
import { playersNeeded } from '@/lib/home-next-step';
import { TeamManageViewData, TeamMemberRow, TeamJoinRequestRow } from '@/components/team-manage/types';
import {
  fetchTeamManageViewData,
  uploadTeamShield,
  setTeamShieldPreset,
  updateTeam,
  acceptJoinRequest,
  isTeamMember,
  rejectJoinRequest,
  updateMemberRole,
  removeMember,
  leaveTeam,
  transferCaptain,
  grantCaptainRole,
  deleteTeam,
  setTeamActive,
  getTeamActionErrorMessage,
} from '@/lib/team-manage-data';
import {
  canSetTeamAmbassador,
  fetchAmbassadorProgramEnabled,
  fetchTeamAmbassadorLinkInfo,
  fetchTeamCreateAmbassadorPrefill,
  setTeamAmbassador,
  teamAmbassadorOutcomeMessage,
} from '@/lib/ambassador-data';
import { TABLE_WIDTH } from '@/constants/layout';

export default function TeamManageScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ teamId?: string | string[] }>();
  const { profile } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();
  const { fetchMyTeams } = useTeamStore();

  const teamId = useMemo(() => {
    if (Array.isArray(params.teamId)) {
      return params.teamId[0];
    }
    return params.teamId;
  }, [params.teamId]);

  const [loading, setLoading] = useState(true);
  const [viewData, setViewData] = useState<TeamManageViewData | null>(null);

  const team = viewData?.team ?? null;
  const mixedComposition = viewData?.mixedComposition ?? null;
  const members = useMemo(() => viewData?.members ?? [], [viewData?.members]);
  const pendingRequests = useMemo(() => viewData?.pendingRequests ?? [], [viewData?.pendingRequests]);
  const historyRequests = useMemo(() => viewData?.historyRequests ?? [], [viewData?.historyRequests]);
  // Permite distinguir "ACEPTADA y ya entró" de "ACEPTADA esperando al jugador".
  const memberProfileIds = useMemo(
    () => new Set(members.map((member) => member.profile_id)),
    [members],
  );

  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);
  const [processingMemberId, setProcessingMemberId] = useState<string | null>(null);
  const [savingTeam, setSavingTeam] = useState(false);
  const [uploadingShield, setUploadingShield] = useState(false);
  const [showShieldPicker, setShowShieldPicker] = useState(false);

  const [showEditTeamModal, setShowEditTeamModal] = useState(false);
  // Rediseño, etapa 5: «Ajustes del equipo» plegado y el aviso que lleva a las solicitudes.
  const [showSettings, setShowSettings] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const [requestsY, setRequestsY] = useState(0);
  const [showZonePicker, setShowZonePicker] = useState(false);
  const [zones, setZones] = useState<string[]>([]);
  const [loadingZones, setLoadingZones] = useState(false);
  const [editName, setEditName] = useState('');
  const [editZone, setEditZone] = useState('');
  const [editCategory, setEditCategory] = useState<TeamCategory>('HOMBRES');
  const [editFormat, setEditFormat] = useState<TeamFormat>('FUTBOL_7');

  const [showRoleModal, setShowRoleModal] = useState(false);
  const [memberForRoleUpdate, setMemberForRoleUpdate] = useState<TeamMemberRow | null>(null);
  const [selectedRoleToAssign, setSelectedRoleToAssign] = useState<TeamRole>('JUGADOR');

  const [showRemoveConfirmModal, setShowRemoveConfirmModal] = useState(false);
  const [memberForRemove, setMemberForRemove] = useState<TeamMemberRow | null>(null);

  const [showTransferCaptainModal, setShowTransferCaptainModal] = useState(false);
  const [transferCaptainToProfileId, setTransferCaptainToProfileId] = useState<string | null>(null);

  const [showLeaveConfirmModal, setShowLeaveConfirmModal] = useState(false);
  const [showDeleteTeamModal, setShowDeleteTeamModal] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);
  // «¿Quién los invitó?» (programa de embajadores): sólo mientras el capitán
  // todavía lo puede cargar. Guarda el teamId para no mostrar el de otro equipo.
  const [ambassadorLink, setAmbassadorLink] = useState<{ teamId: string; prefill: string | null } | null>(null);
  const [savingAmbassador, setSavingAmbassador] = useState(false);

  const myRole = useMemo(() => {
    if (!profile) return null;
    return members.find((member) => member.profile_id === profile.id)?.role ?? null;
  }, [members, profile]);

  const canEditTeam = myRole === 'CAPITAN' || myRole === 'SUBCAPITAN';
  const showAmbassadorLink = myRole === 'CAPITAN' && !!teamId && ambassadorLink?.teamId === teamId;

  useEffect(() => {
    if (!teamId || myRole !== 'CAPITAN') return;
    let cancelled = false;
    void (async () => {
      const [enabled, info] = await Promise.all([
        fetchAmbassadorProgramEnabled(),
        fetchTeamAmbassadorLinkInfo(teamId),
      ]);
      if (cancelled || !info) return;
      if (!canSetTeamAmbassador({ ...info, programEnabled: enabled, role: myRole }, new Date())) return;
      const prefill = await fetchTeamCreateAmbassadorPrefill();
      if (!cancelled) setAmbassadorLink({ teamId, prefill });
    })();
    return () => {
      cancelled = true;
    };
  }, [teamId, myRole]);

  const handleSaveAmbassador = useCallback(async (username: string) => {
    if (!teamId || savingAmbassador) return;
    setSavingAmbassador(true);
    const outcome = await setTeamAmbassador(teamId, username);
    setSavingAmbassador(false);
    const message = teamAmbassadorOutcomeMessage(outcome);
    if (!message) {
      setAmbassadorLink(null);
      showAlert('Embajador cargado', 'Quedó registrado quién los invitó a TorneAR.');
      return;
    }
    // Ya no se puede cargar: la fila desaparece.
    if (outcome === 'noop_too_late' || outcome === 'noop_already_set' || outcome === 'noop_disabled') {
      setAmbassadorLink(null);
    }
    showAlert('No pudimos vincular al embajador', message);
  }, [teamId, savingAmbassador, showAlert]);
  const canModerateRequests = myRole === 'CAPITAN' || myRole === 'SUBCAPITAN';
  const allowedRoleOptions = allowedRolesToAssign(myRole);
  const transferableCaptainCandidates = useMemo(() => {
    if (!profile) return [];
    return members.filter((member) => member.profile_id !== profile.id);
  }, [members, profile]);

  // Se extraen los valores antes de los callbacks: con `team?.zone` o
  // `profile?.id` directo en el array de deps, el React Compiler infiere el
  // objeto entero (`team`, `profile`) como dependencia —menos específica que
  // la declarada— y desactiva la memoización de la pantalla. Con las
  // variables, lo inferido y lo declarado coinciden.
  const teamZone = team?.zone ?? null;
  const profileId = profile?.id;

  const loadZoneOptions = useCallback(async () => {
    try {
      setLoadingZones(true);
      const { data, error } = await supabase
        .from('zones')
        .select('name')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;
      setZones((data ?? []).map((zoneRow) => zoneRow.name));
    } catch (error) {
      // Degradar a la zona actual deja el selector casi vacío sin avisar a
      // nadie: el usuario cree que no hay más zonas disponibles.
      Logger.warn('No se pudieron cargar las zonas; se usa la zona actual como único fallback', {
        scope: 'team-manage.loadZoneOptions',
        fallbackZone: editZone ?? teamZone,
        error,
      });
      setZones(editZone ? [editZone] : teamZone ? [teamZone] : []);
    } finally {
      setLoadingZones(false);
    }
  }, [editZone, teamZone]);

  const loadTeamData = useCallback(async () => {
    if (!teamId) return;
    try {
      const data = await fetchTeamManageViewData(teamId, profileId);
      setViewData(data);
    } catch (error) {
      Logger.error('No se pudo cargar la gestión del equipo', {
        scope: 'team-manage.loadTeamData',
        teamId,
        profileId,
        error,
      });
      showAlert('Error al cargar equipo', getGenericSupabaseErrorMessage(error, 'No se pudo cargar la gestion del equipo.'));
    }
  }, [teamId, profileId, showAlert]);

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      setLoading(true);
      void loadTeamData().finally(() => {
        if (isMounted) setLoading(false);
      });
      return () => { isMounted = false; };
    }, [loadTeamData])
  );

  // Tocar el escudo abre «Escudo del equipo»: los prediseñados (P3-26) o subir una foto.
  const handlePickShield = useCallback(() => {
    if (!team || !teamId || !canEditTeam) {
      showAlert('Sin permisos', 'Solo el capitán y el subcapitán pueden actualizar el escudo.');
      return;
    }
    setShowShieldPicker(true);
  }, [team, teamId, canEditTeam, showAlert]);

  const handleSelectShieldPreset = useCallback(async (presetPath: string) => {
    if (!teamId) return;
    setShowShieldPicker(false);
    if (presetPath === team?.shield_url) return;
    try {
      setUploadingShield(true);
      await setTeamShieldPreset(teamId, presetPath);
      await loadTeamData();
      Logger.info('Escudo prediseñado elegido', { scope: 'team-manage.handleSelectShieldPreset', teamId, presetPath });
    } catch (error) {
      Logger.error('Fallo elegir el escudo prediseñado', { scope: 'team-manage.handleSelectShieldPreset', teamId, presetPath, error });
      showAlert('Error', getGenericSupabaseErrorMessage(error, 'No se pudo cambiar el escudo del equipo.'));
    } finally {
      setUploadingShield(false);
    }
  }, [teamId, team?.shield_url, loadTeamData, showAlert]);

  const handleUploadShieldPhoto = useCallback(async () => {
    setShowShieldPicker(false);
    if (!team || !teamId || !canEditTeam) return;

    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        showAlert('Permiso denegado', 'Se necesita acceso a la galería para seleccionar una imagen.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        // Igual que el avatar: el peso lo baja resizeForUpload (512 px, JPEG 0,8).
        quality: 0.9,
      });

      if (result.canceled || !result.assets[0]) return;

      const { uri, mimeType } = await resizeForUpload(result.assets[0]);

      setUploadingShield(true);
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      
      await uploadTeamShield(teamId, base64, mimeType);

      await loadTeamData();
      Logger.info('Escudo del equipo actualizado', {
        scope: 'team-manage.handleUploadShield',
        teamId,
        mimeType,
      });
      showAlert('Escudo actualizado', 'El escudo del equipo se actualizo correctamente.');
    } catch (error) {
      Logger.error('Fallo la subida del escudo del equipo', {
        scope: 'team-manage.handleUploadShield',
        teamId,
        error,
      });
      showAlert('Error al subir escudo', getGenericSupabaseErrorMessage(error, 'No se pudo subir el escudo del equipo.'));
    } finally {
      setUploadingShield(false);
    }
  }, [team, teamId, canEditTeam, showAlert, loadTeamData]);

  const openEditTeamModal = useCallback(async () => {
    if (!team) return;
    if (!canEditTeam) {
      Logger.warn('Intento de editar el equipo sin permisos', {
        scope: 'team-manage.openEditTeamModal',
        teamId: team.id,
      });
      showAlert('Sin permisos', 'Solo el capitán y el subcapitán pueden editar los datos del equipo.');
      return;
    }

    setEditName(team.name);
    setEditZone(team.zone);
    setEditCategory(team.category);
    setEditFormat(team.preferred_format);
    setShowEditTeamModal(true);
    await loadZoneOptions();
  }, [team, canEditTeam, showAlert, loadZoneOptions]);

  const handleSaveTeam = useCallback(async () => {
    if (!teamId) return;

    const sanitizedName = editName.trim();
    const sanitizedZone = editZone.trim();

    if (sanitizedName.length < 3) {
      showAlert('Nombre inválido', 'El nombre del equipo debe tener al menos 3 caracteres.');
      return;
    }
    if (!sanitizedZone) {
      showAlert('Zona requerida', 'Seleccioná una zona para el equipo.');
      return;
    }

    try {
      setSavingTeam(true);
      await updateTeam(teamId, {
        name: sanitizedName,
        zone: sanitizedZone,
        category: editCategory,
        preferred_format: editFormat,
      });

      await loadTeamData();
      setShowEditTeamModal(false);
      Logger.info('Datos del equipo actualizados', {
        scope: 'team-manage.handleSaveTeam',
        teamId,
        category: editCategory,
        format: editFormat,
      });
      showAlert('Equipo actualizado', 'Los datos principales del equipo fueron actualizados.');
    } catch (error) {
      Logger.error('No se pudieron actualizar los datos del equipo', {
        scope: 'team-manage.handleSaveTeam',
        teamId,
        error,
      });
      showAlert('Error al guardar', getGenericSupabaseErrorMessage(error, 'No se pudieron actualizar los datos del equipo.'));
    } finally {
      setSavingTeam(false);
    }
  }, [teamId, editName, editZone, editCategory, editFormat, loadTeamData, showAlert]);

  const handleApproveRequest = useCallback(async (request: TeamJoinRequestRow) => {
    if (!teamId || !team) return;
    try {
      setProcessingRequestId(request.id);
      await acceptJoinRequest(request, { id: team.id, name: team.name });
      await loadTeamData();
      if (profile?.id) {
        await fetchMyTeams(profile.id);
      }
      // Sin equipo, la base lo suma en el momento (P3-52). Con equipo, el alta la
      // dispara él desde "Mis solicitudes" con transfer_to_team, que cierra su
      // ciclo anterior como TRANSFERENCIA. El mensaje dice cuál de las dos pasó.
      const joined = await isTeamMember(team.id, request.profile_id);
      Logger.info('Solicitud de unión aprobada', {
        scope: 'team-manage.handleApproveRequest',
        teamId,
        requestId: request.id,
        applicantProfileId: request.profile_id,
        joined,
      });
      const playerName = request.profiles?.full_name ?? 'El jugador';
      showAlert(
        joined ? '¡Ya está en el equipo!' : 'Solicitud aprobada',
        joined
          ? `${playerName} ya aparece en el plantel y le avisamos.`
          : `Le avisamos a ${request.profiles?.full_name ?? 'el jugador'} que puede sumarse. Va a aparecer en el plantel cuando confirme el traspaso desde "Mis solicitudes".`,
      );
    } catch (error) {
      Logger.error('No se pudo aprobar la solicitud de unión', {
        scope: 'team-manage.handleApproveRequest',
        teamId,
        requestId: request.id,
        error,
      });
      showAlert('Error al aprobar', getGenericSupabaseErrorMessage(error, 'No se pudo aprobar la solicitud.'));
    } finally {
      setProcessingRequestId(null);
    }
  }, [teamId, team, profile, loadTeamData, fetchMyTeams, showAlert]);

  const handleRejectRequest = useCallback(async (request: TeamJoinRequestRow) => {
    try {
      setProcessingRequestId(request.id);
      await rejectJoinRequest(request.id);
      
      await loadTeamData();
      Logger.info('Solicitud de unión rechazada', {
        scope: 'team-manage.handleRejectRequest',
        requestId: request.id,
        applicantProfileId: request.profile_id,
      });
      showAlert('Solicitud rechazada', 'La solicitud fue rechazada.');
    } catch (error) {
      Logger.error('No se pudo rechazar la solicitud de unión', {
        scope: 'team-manage.handleRejectRequest',
        requestId: request.id,
        error,
      });
      showAlert('Error al rechazar', getGenericSupabaseErrorMessage(error, 'No se pudo rechazar la solicitud.'));
    } finally {
      setProcessingRequestId(null);
    }
  }, [loadTeamData, showAlert]);

  const openRoleModal = (member: TeamMemberRow, isSelf: boolean) => {
    if (!canManageMember(myRole, member.role, isSelf)) {
      Logger.warn('Intento de cambiar el rol de un miembro sin permisos', {
        scope: 'team-manage.openRoleModal',
        teamId,
        myRole,
        memberProfileId: member.profile_id,
        memberRole: member.role,
      });
      showAlert('Sin permisos', 'No tenés permisos para cambiar el rol de este miembro.');
      return;
    }
    const options = allowedRoleOptions;
    const defaultRole = options.includes(member.role) ? member.role : options[0] ?? 'JUGADOR';
    setMemberForRoleUpdate(member);
    setSelectedRoleToAssign(defaultRole);
    setShowRoleModal(true);
  };

  const handleConfirmRoleChange = useCallback(async () => {
    if (!teamId || !memberForRoleUpdate || !team || !profile) return;
    try {
      setProcessingMemberId(memberForRoleUpdate.profile_id);

      if (selectedRoleToAssign === 'CAPITAN') {
        // Ceder capitanía: el capitán actual queda como SUBCAPITÁN.
        // R5: una sola RPC atómica; el capitán saliente lo deriva el servidor
        // de auth.uid(), por eso ya no se pasan `profile.id` ni el rol previo.
        await grantCaptainRole(teamId, memberForRoleUpdate.profile_id);
        await loadTeamData();
        if (profile?.id) await fetchMyTeams(profile.id);
        setShowRoleModal(false);
        setMemberForRoleUpdate(null);
        Logger.info('Capitanía cedida desde la gestión del equipo', {
          scope: 'team-manage.handleConfirmRoleChange',
          teamId,
          newCaptainProfileId: memberForRoleUpdate.profile_id,
        });
        showAlert('Capitanía cedida', `${memberForRoleUpdate.profiles?.full_name ?? 'El jugador'} es el nuevo Capitán. Vos quedás como Subcapitán.`);
      } else {
        await updateMemberRole(
          teamId,
          memberForRoleUpdate.profile_id,
          selectedRoleToAssign,
          { id: team.id, name: team.name },
        );
        await loadTeamData();
        setShowRoleModal(false);
        setMemberForRoleUpdate(null);
        Logger.info('Rol de miembro actualizado', {
          scope: 'team-manage.handleConfirmRoleChange',
          teamId,
          memberProfileId: memberForRoleUpdate.profile_id,
          newRole: selectedRoleToAssign,
        });
        showAlert('Rol actualizado', `Nuevo rol: ${getTeamRoleLabel(selectedRoleToAssign)}.`);
      }
    } catch (error) {
      // getTeamActionErrorMessage (y no el genérico): la cesión de capitanía
      // pasa por `grant_captain_role`, que devuelve los mismos códigos con
      // prefijo estable que el resto de las RPCs de membresía (R5).
      Logger.error('Fallo el cambio de rol de un miembro', {
        teamId,
        memberProfileId: memberForRoleUpdate.profile_id,
        targetRole: selectedRoleToAssign,
        error,
      });
      showAlert('Error al cambiar rol', getTeamActionErrorMessage(error, 'No se pudo actualizar el rol del miembro.'));
    } finally {
      setProcessingMemberId(null);
    }
  }, [teamId, memberForRoleUpdate, team, profile, selectedRoleToAssign, loadTeamData, fetchMyTeams, showAlert]);

  const askRemoveMember = (member: TeamMemberRow, isSelf: boolean) => {
    if (!canManageMember(myRole, member.role, isSelf)) {
      showAlert('Sin permisos', 'No tenés permisos para remover a este miembro.');
      return;
    }
    setMemberForRemove(member);
    setShowRemoveConfirmModal(true);
  };

  const handleConfirmRemoveMember = useCallback(async () => {
    if (!teamId || !memberForRemove || !team) return;
    try {
      setProcessingMemberId(memberForRemove.profile_id);
      await removeMember(
        teamId,
        memberForRemove.profile_id,
        { id: team.id, name: team.name },
      );

      await loadTeamData();
      setShowRemoveConfirmModal(false);
      setMemberForRemove(null);
      Logger.info('Miembro removido del plantel', {
        scope: 'team-manage.handleConfirmRemoveMember',
        teamId,
        memberProfileId: memberForRemove.profile_id,
      });
      showAlert('Miembro removido', 'El jugador fue removido del plantel.');
    } catch (error) {
      Logger.error('No se pudo remover al miembro del plantel', {
        scope: 'team-manage.handleConfirmRemoveMember',
        teamId,
        memberProfileId: memberForRemove.profile_id,
        error,
      });
      showAlert('Error al remover', getTeamActionErrorMessage(error, 'No se pudo remover al miembro.'));
    } finally {
      setProcessingMemberId(null);
    }
  }, [teamId, memberForRemove, team, loadTeamData, showAlert]);

  const handleConfirmLeaveTeam = useCallback(async () => {
    if (!teamId || !profile) return;
    if (myRole === 'CAPITAN') {
      showAlert('Acción no disponible', 'El capitán no puede abandonar el equipo sin transferir la capitanía.');
      return;
    }
    try {
      setProcessingMemberId(profile.id);
      // El perfil lo deriva la RPC de auth.uid(); ya no se envía desde el cliente.
      await leaveTeam(teamId);

      setShowLeaveConfirmModal(false);
      if (profile?.id) await fetchMyTeams(profile.id);
      Logger.info('El usuario abandonó el equipo', {
        scope: 'team-manage.handleConfirmLeaveTeam',
        teamId,
        profileId: profile.id,
        role: myRole,
      });
      showAlert('Equipo abandonado', 'Saliste del equipo correctamente.', () => {
        router.replace('/(tabs)/profile');
      });
    } catch (error) {
      // CAPTAIN_MUST_TRANSFER / ACTIVE_MATCH llegan tipados desde la RPC.
      Logger.error('No se pudo abandonar el equipo', {
        scope: 'team-manage.handleConfirmLeaveTeam',
        teamId,
        profileId: profile.id,
        error,
      });
      showAlert('No pudimos sacarte del equipo', getTeamActionErrorMessage(error, 'No se pudo abandonar el equipo.'));
    } finally {
      setProcessingMemberId(null);
    }
  }, [teamId, profile, myRole, router, showAlert, fetchMyTeams]);

  const startLeaveFlow = () => {
    if (!myRole) return;
    if (myRole === 'CAPITAN') {
      if (transferableCaptainCandidates.length === 0) {
        // Capitán es el único miembro → ofrecer eliminar el equipo
        setShowDeleteTeamModal(true);
        return;
      }
      setTransferCaptainToProfileId((current) => current ?? transferableCaptainCandidates[0].profile_id);
      setShowTransferCaptainModal(true);
      return;
    }
    setShowLeaveConfirmModal(true);
  };

  const handleConfirmDeleteTeam = useCallback(async () => {
    if (!teamId || !profile) return;
    try {
      setProcessingMemberId(profile.id);
      await deleteTeam(teamId);
      setShowDeleteTeamModal(false);
      if (profile?.id) await fetchMyTeams(profile.id);
      Logger.info('Equipo eliminado', {
        scope: 'team-manage.handleConfirmDeleteTeam',
        teamId,
        profileId: profile.id,
      });
      showAlert('Equipo eliminado', 'El equipo fue eliminado correctamente.', () => {
        router.replace('/(tabs)/profile');
      });
    } catch (error) {
      Logger.error('No se pudo eliminar el equipo; se ofrece la baja lógica', {
        scope: 'team-manage.handleConfirmDeleteTeam',
        teamId,
        profileId: profile.id,
        error,
      });
      // El caso más común acá NO es un fallo técnico: es el equipo con historial
      // deportivo (23503), que por diseño no se puede borrar. Antes eso era un
      // callejón sin salida — el mensaje sugería "dejalo inactivo" y esa opción
      // no existía. Ahora se ofrece la baja lógica en el mismo lugar.
      setShowDeleteTeamModal(false);
      setShowDeactivateModal(true);
      showAlert('No se puede eliminar', getGenericSupabaseErrorMessage(error, 'No se pudo eliminar el equipo.'));
    } finally {
      setProcessingMemberId(null);
    }
  }, [teamId, profile, fetchMyTeams, router, showAlert]);

  // E3: baja lógica. No borra nada — saca al equipo del ranking, la búsqueda,
  // el Mercado y los desafíos, conservando historial y ELO. Reversible.
  const handleToggleTeamActive = useCallback(async (nextActive: boolean) => {
    if (!teamId) return;
    try {
      setTogglingActive(true);
      await setTeamActive(teamId, nextActive);
      setShowDeactivateModal(false);
      await loadTeamData();
      if (profile?.id) await fetchMyTeams(profile.id);
      Logger.info(nextActive ? 'Equipo reactivado' : 'Equipo dado de baja', {
        scope: 'team-manage.handleToggleTeamActive',
        teamId,
        nextActive,
      });
      showAlert(
        nextActive ? 'Equipo reactivado' : 'Equipo dado de baja',
        nextActive
          ? 'Tu equipo vuelve a aparecer en el ranking, el mercado y los desafíos.'
          : 'El equipo ya no aparece en el ranking, el mercado ni los desafíos. Su historial y su Rating quedan intactos, y podés reactivarlo cuando quieras.',
      );
    } catch (error) {
      Logger.error('No se pudo cambiar el estado activo del equipo', {
        scope: 'team-manage.handleToggleTeamActive',
        teamId,
        nextActive,
        error,
      });
      showAlert('No pudimos actualizar el equipo', getGenericSupabaseErrorMessage(error));
    } finally {
      setTogglingActive(false);
    }
  }, [teamId, profile, loadTeamData, fetchMyTeams, showAlert]);

  const handleConfirmTransferCaptainAndLeave = useCallback(async () => {
    if (!teamId || !profile || !transferCaptainToProfileId) return;
    const newCaptain = transferableCaptainCandidates.find((m) => m.profile_id === transferCaptainToProfileId);
    if (!newCaptain) {
      showAlert('Selección requerida', 'Seleccioná un miembro para transferir la capitanía.');
      return;
    }

    try {
      setProcessingMemberId(profile.id);
      // Promoción + salida en una sola transacción del servidor: ya no hace
      // falta pasar el rol previo para un rollback manual.
      await transferCaptain(teamId, transferCaptainToProfileId);

      setShowTransferCaptainModal(false);
      if (profile?.id) await fetchMyTeams(profile.id);
      Logger.info('Capitanía transferida y salida del equipo', {
        scope: 'team-manage.handleConfirmTransferCaptainAndLeave',
        teamId,
        profileId: profile.id,
        newCaptainProfileId: transferCaptainToProfileId,
      });
      showAlert('Capitanía transferida', 'Transferiste la capitanía y saliste del equipo correctamente.', () => {
        router.replace('/(tabs)/profile');
      });
    } catch (error) {
      Logger.error('No se pudo transferir la capitanía ni abandonar el equipo', {
        scope: 'team-manage.handleConfirmTransferCaptainAndLeave',
        teamId,
        profileId: profile.id,
        newCaptainProfileId: transferCaptainToProfileId,
        error,
      });
      showAlert('Error al transferir', getTeamActionErrorMessage(error, 'No se pudo transferir la capitanía y abandonar el equipo.'));
    } finally {
      setProcessingMemberId(null);
    }
  }, [teamId, profile, transferCaptainToProfileId, transferableCaptainCandidates, router, showAlert, fetchMyTeams]);

  const handleShareInvite = async () => {
    if (!team) return;
    try {
      // Link + código (Tanda 7): el link abre la landing del equipo en la web o,
      // con la app instalada, «Unirme a un equipo» con el código cargado.
      await shareTeamInvite({
        team: { id: team.id, name: team.name, inviteCode: team.invite_code },
        profile: profile ?? null,
        surface: 'team_manage',
      });
    } catch (error) {
      Logger.error('No se pudo compartir la invitación del equipo', {
        scope: 'team-manage.handleShareInvite',
        teamId,
        error,
      });
      showAlert('No se pudo compartir', getGenericSupabaseErrorMessage(error, 'Intentá de nuevo en unos segundos.'));
    }
  };

  const handleCopyInviteCode = async () => {
    if (!team) return;
    try {
      await Clipboard.setStringAsync(team.invite_code);
      showAlert('Código copiado', 'El código de invitación fue copiado al portapapeles.');
    } catch (error) {
      Logger.error('No se pudo copiar el código de invitación', {
        scope: 'team-manage.handleCopyInviteCode',
        teamId,
        error,
      });
      showAlert('No se pudo copiar', getGenericSupabaseErrorMessage(error, 'Intentá de nuevo en unos segundos.'));
    }
  };

  if (loading && !team) {
    return <TeamManageSkeleton />;
  }

  if (!team) {
    return (
      <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
        <SecondaryHeader title="Gestión de equipo" />
        <View className="flex-1 items-center justify-center px-6">
          <Text className="font-displayBlack text-xl uppercase text-neutral-on-surface">Equipo no disponible</Text>
          <Text className="font-ui mt-2 text-center text-neutral-on-surface-variant">No encontramos información para este equipo.</Text>
        </View>
        {AlertComponent}
      </SafeAreaView>
    );
  }

  return (
    // `edges={['bottom']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      <SecondaryHeader title="Tu equipo" />

      <ScrollView ref={scrollRef} className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 18, paddingBottom: 36 }}>
        <TeamManageHeader
          team={team}
          myRole={myRole}
          canEditTeam={canEditTeam}
          uploadingShield={uploadingShield}
          members={members}
          onEditTeam={openEditTeamModal}
          onPickShield={handlePickShield}
          onCopyInviteCode={handleCopyInviteCode}
          onShareInvite={handleShareInvite}
        />

        {/* Rediseño, etapa 5: alguien quiere entrar → aviso amarillo arriba (lleva a las solicitudes). */}
        {canModerateRequests && pendingRequests.length > 0 && (
          <TouchableOpacity
            onPress={() => scrollRef.current?.scrollTo({ y: requestsY, animated: true })}
            activeOpacity={0.85}
            className="mt-4 min-h-[48px] flex-row items-center gap-3 rounded-lg bg-warning-tertiary/10 px-3 py-2.5"
          >
            <View className="h-7 min-w-[28px] items-center justify-center rounded-full bg-warning-tertiary px-1.5">
              <Text className="font-uiBold text-sm text-surface-lowest">{pendingRequests.length}</Text>
            </View>
            <Text className="font-uiBold flex-1 text-sm text-neutral-on-surface">
              {pendingRequests.length === 1 ? 'Alguien quiere sumarse al equipo' : 'Quieren sumarse al equipo'}
            </Text>
            <Text className="font-uiBold text-sm text-warning-tertiary">Revisar</Text>
          </TouchableOpacity>
        )}

        {!team.is_active && (
          <View className="mt-4 flex-row items-start gap-2 rounded-lg bg-warning-tertiary/10 p-3">
            <AppIcon family="material-community" name="archive-outline" size={18} color="#FABD32" />
            <View className="flex-1">
              <Text className="font-uiBold text-sm text-warning-tertiary">Equipo dado de baja</Text>
              <Text className="font-ui mt-1 text-xs text-neutral-on-surface-variant">
                No aparece en el ranking, el mercado ni los desafíos. Su historial y su Rating
                están intactos{myRole === 'CAPITAN' ? '; podés reactivarlo desde el plantel.' : '.'}
              </Text>
            </View>
          </View>
        )}

        {mixedComposition && <MixedCompositionCard status={mixedComposition} />}

        {/* El Plantel va PRIMERO y las solicitudes debajo. Al reves, un capitan
            con solicitudes pendientes tenia que scrollear por encima de ellas
            cada vez que entraba a ver a su propio equipo — y las solicitudes
            son la excepcion, no lo que se viene a mirar todos los dias. */}
        <View className="mt-6">
          <View className="flex-row items-center justify-between gap-3 border-b border-surface-variant pb-2.5">
            <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">{`Plantel · ${members.length} de ${playersNeeded(team.preferred_format)}`}</Text>
            <TouchableOpacity onPress={handleShareInvite} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text className="font-uiBold text-sm text-brand-primary">Invitar</Text>
            </TouchableOpacity>
          </View>

          <TeamMembersList
            members={members}
            myRole={myRole}
            profileId={profile?.id}
            processingMemberId={processingMemberId}
            openRoleModal={openRoleModal}
            askRemoveMember={askRemoveMember}
          />

          {members.length < playersNeeded(team.preferred_format) && (
            <TouchableOpacity onPress={handleShareInvite} activeOpacity={0.85} className="min-h-[64px] flex-row items-center gap-3 border-b border-surface-variant py-2.5">
              <View className="h-11 w-11 items-center justify-center rounded-full border border-dashed border-brand-primary/60">
                <Text className="font-uiBold text-lg text-brand-primary">+</Text>
              </View>
              <Text className="font-uiBold text-sm text-brand-primary">Invitar jugador</Text>
            </TouchableOpacity>
          )}
        </View>

        {canModerateRequests && (
          <View onLayout={(e) => setRequestsY(e.nativeEvent.layout.y)}>
          <TeamManagePendingRequests
            requests={pendingRequests}
            processingRequestId={processingRequestId}
            onApprove={handleApproveRequest}
            onReject={handleRejectRequest}
          />
          </View>
        )}

        {/* Ajustes del equipo (rediseño, etapa 5): lo que no se usa todos los días, plegado. */}
        <TouchableOpacity
          onPress={() => setShowSettings((v) => !v)}
          activeOpacity={0.85}
          className="mt-3 min-h-[56px] flex-row items-center gap-3 border-b border-surface-variant py-3"
        >
          <AppIcon family="material-community" name="cog-outline" size={20} color="#A0AEA3" />
          <View className="flex-1">
            <Text className="font-uiBold text-sm text-neutral-on-surface">Ajustes del equipo</Text>
            <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant">Embajador, historial de solicitudes, salir o dar de baja</Text>
          </View>
          <AppIcon family="material-community" name={showSettings ? 'chevron-up' : 'chevron-down'} size={20} color="#869585" />
        </TouchableOpacity>
        {showSettings && (
          <View>
        {showAmbassadorLink && (
          <TeamAmbassadorLinkCard
            key={teamId}
            initialUsername={ambassadorLink?.prefill ?? null}
            saving={savingAmbassador}
            onSave={(username) => void handleSaveAmbassador(username)}
          />
        )}

        {canModerateRequests && (
          <TeamManageHistoryRequests requests={historyRequests} memberProfileIds={memberProfileIds} />
        )}
            <View className="mt-5 gap-2.5">
          {myRole && (
            <View>
              <TouchableOpacity
                onPress={startLeaveFlow}
                disabled={processingMemberId === profile?.id}
                activeOpacity={0.9}
                className={`min-h-[44px] flex-row items-center justify-center rounded-lg border px-3 ${myRole === 'CAPITAN' ? 'border-surface-variant' : 'border-danger-error/35'}`}
              >
                <AppIcon family="material-community" name="exit-to-app" size={16} color={myRole === 'CAPITAN' ? '#A0AEA3' : '#FFB4AB'} />
                <Text className={`font-uiBold ml-2 text-sm ${myRole === 'CAPITAN' ? 'text-neutral-on-surface' : 'text-danger-error'}`}>
                  {myRole === 'CAPITAN' ? 'Transferir capitanía y salir' : 'Abandonar equipo'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* E3: baja lógica. Decisión de capitán — la RLS también deja al
              subcapitán, pero cerrar el club no es una acción de segunda línea. */}
          {myRole === 'CAPITAN' && (
            <View>
              <TouchableOpacity
                onPress={() => (team.is_active ? setShowDeactivateModal(true) : void handleToggleTeamActive(true))}
                disabled={togglingActive}
                activeOpacity={0.9}
                className="min-h-[44px] flex-row items-center justify-center rounded-lg border border-surface-variant px-3"
              >
                {togglingActive ? (
                  <ActivityIndicator size="small" color="#A0AEA3" />
                ) : (
                  <>
                    <AppIcon
                      family="material-community"
                      name={team.is_active ? 'archive-arrow-down-outline' : 'archive-arrow-up-outline'}
                      size={16}
                      color="#A0AEA3"
                    />
                    <Text className="font-uiBold ml-2 text-sm text-neutral-on-surface">
                      {team.is_active ? 'Dar de baja el equipo' : 'Reactivar equipo'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
            </View>
          </View>
        )}

      </ScrollView>

      {/* MODALS */}
      <Modal transparent animationType="fade" visible={showEditTeamModal} onRequestClose={() => setShowEditTeamModal(false)}>
        {/* KeyboardAvoidingView y no View: la card está centrada y tiene el campo
            de nombre, así que en iPhone el teclado la tapaba. El KAV tiene que
            estar DENTRO del <Modal>: la ventana nativa que crea iOS ignora
            cualquiera que viva en la pantalla padre.

            `enabled` sólo en iOS. En Android la Activity ya redimensiona sola,
            así que el KAV queda como un View de paso y el modal se comporta
            exactamente igual que antes de este arreglo. Los otros modales de
            esta pantalla no necesitan nada: ninguno tiene campos de texto. */}
        <TouchableWithoutFeedback onPress={() => setShowEditTeamModal(false)}>
          <KeyboardAvoidingView
            behavior="padding"
            enabled={Platform.OS === 'ios'}
            className="flex-1 items-center justify-center bg-black/80 px-6"
          >
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                <Text className="mb-4 font-displayBlack text-xl uppercase text-neutral-on-surface">Editar equipo</Text>
                <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">Nombre</Text>
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Nombre del equipo"
                  placeholderTextColor="#869585"
                  className="font-ui min-h-[48px] rounded-lg border border-surface-variant bg-surface-base px-4 text-[15px] text-neutral-on-surface"
                  maxLength={36}
                />
                <Text className="font-uiBold mb-2 mt-4 text-sm text-neutral-on-surface">Zona</Text>
                <TouchableOpacity onPress={() => setShowZonePicker(true)} activeOpacity={0.9} className="min-h-[48px] justify-center rounded-lg border border-surface-variant bg-surface-base px-4">
                  <View className="flex-row items-center justify-between">
                    <Text className={`font-ui flex-1 text-[15px] ${editZone ? 'text-neutral-on-surface' : 'text-neutral-outline'}`}>{editZone || 'Seleccioná una zona'}</Text>
                    {loadingZones ? (
                      <ActivityIndicator size="small" color="#50D675" />
                    ) : (
                      <AppIcon family="material-icons" name="keyboard-arrow-down" size={20} color="#A0AEA3" />
                    )}
                  </View>
                </TouchableOpacity>
                {/* D-55: el servidor rechaza la segunda mudanza de la temporada (ZONE_LOCKED). */}
                <Text className="font-ui mt-1.5 text-[11px] leading-4 text-neutral-on-surface-variant">
                  Podés cambiar la zona una vez por temporada.
                </Text>

                <Text className="font-uiBold mb-2 mt-4 text-sm text-neutral-on-surface">Categoría</Text>
                <View className="mb-4 flex-row flex-wrap gap-2">
                  {TEAM_CATEGORY_OPTIONS.map((option) => {
                    const active = editCategory === option.value;
                    return (
                      <TouchableOpacity
                        key={option.value}
                        activeOpacity={0.9}
                        onPress={() => setEditCategory(option.value)}
                        className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${active ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`}
                      >
                        <Text className={`font-uiBold text-[13px] ${active ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>{option.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">Formato</Text>
                <View className="flex-row flex-wrap gap-2">
                  {TEAM_FORMAT_OPTIONS.map((option) => {
                    const active = editFormat === option.value;
                    return (
                      <TouchableOpacity
                        key={option.value}
                        activeOpacity={0.9}
                        onPress={() => setEditFormat(option.value)}
                        className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${active ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`}
                      >
                        <Text className={`font-uiBold text-[13px] ${active ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>{option.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View className="mt-5 flex-row gap-2.5">
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setShowEditTeamModal(false)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-2">
                    <Text className="font-uiBold text-sm text-neutral-on-surface">Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    disabled={savingTeam}
                    onPress={handleSaveTeam}
                    className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${savingTeam ? 'bg-brand-primary/45' : 'bg-brand-primary'}`}
                  >
                    {savingTeam ? <ActivityIndicator size="small" color="#003914" /> : <Text className="font-uiBold text-center text-sm text-[#003914]">Guardar</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal transparent animationType="fade" visible={showZonePicker} onRequestClose={() => setShowZonePicker(false)}>
        <TouchableWithoutFeedback onPress={() => setShowZonePicker(false)}>
          <View className="flex-1 items-center justify-center bg-black/80 px-6">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                <Text className="mb-3 font-displayBlack text-xl uppercase text-neutral-on-surface">Seleccioná una zona</Text>
                {loadingZones ? (
                  <View className="py-6"><ActivityIndicator size="small" color="#50D675" /></View>
                ) : (
                  <FlatList
                    data={zones}
                    keyExtractor={(item) => item}
                    style={{ maxHeight: 320 }}
                    ItemSeparatorComponent={() => <View className="h-2" />}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        activeOpacity={0.9}
                        onPress={() => { setEditZone(item); setShowZonePicker(false); }}
                        className={`rounded-lg border px-3 py-3 ${editZone === item ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-variant'}`}
                      >
                        <Text className={`font-ui ${editZone === item ? 'text-brand-primary' : 'text-neutral-on-surface'}`}>{item}</Text>
                      </TouchableOpacity>
                    )}
                    ListEmptyComponent={() => <Text className="py-2 text-sm text-neutral-on-surface-variant">No hay zonas activas.</Text>}
                  />
                )}
                <TouchableOpacity onPress={() => setShowZonePicker(false)} activeOpacity={0.9} className="mt-4 min-h-[44px] items-center justify-center rounded-lg border border-surface-variant">
                  <Text className="font-uiBold text-sm text-neutral-on-surface">Cerrar</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal transparent animationType="fade" visible={showRoleModal} onRequestClose={() => setShowRoleModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowRoleModal(false)}>
          <View className="flex-1 items-center justify-center bg-black/80 px-6">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                <Text className="mb-4 font-displayBlack text-xl uppercase text-neutral-on-surface">Seleccionar rol</Text>
                <Text className="font-ui mb-3 text-xs text-neutral-on-surface-variant">Miembro: {memberForRoleUpdate?.profiles?.full_name ?? memberForRoleUpdate?.profiles?.username ?? 'Jugador'}</Text>
                <View className="gap-2">
                  {allowedRoleOptions.map((role) => {
                    const active = selectedRoleToAssign === role;
                    return (
                      <TouchableOpacity
                        key={role}
                        activeOpacity={0.9}
                        onPress={() => setSelectedRoleToAssign(role)}
                        className={`rounded-lg border px-3 py-3 ${active ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-variant'}`}
                      >
                        <Text className={`font-uiBold text-sm ${active ? 'text-brand-primary' : 'text-neutral-on-surface'}`}>{getTeamRoleLabel(role)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {selectedRoleToAssign === 'CAPITAN' && (
                  <View className="mt-3 rounded-lg bg-warning-tertiary/10 px-3 py-2.5">
                    <Text className="font-ui text-[11px] text-warning-tertiary">
                      ⚠️ Cederás la capitanía y quedarás automáticamente como Subcapitán.
                    </Text>
                  </View>
                )}
                <View className="mt-5 flex-row gap-2.5">
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setShowRoleModal(false)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-2">
                    <Text className="font-uiBold text-sm text-neutral-on-surface">Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.9} disabled={!!processingMemberId} onPress={handleConfirmRoleChange} className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${processingMemberId ? 'bg-brand-primary/45' : 'bg-brand-primary'}`}>
                    {processingMemberId ? <ActivityIndicator size="small" color="#003914" /> : <Text className="font-uiBold text-center text-sm text-[#003914]">Guardar rol</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal transparent animationType="fade" visible={showRemoveConfirmModal} onRequestClose={() => setShowRemoveConfirmModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowRemoveConfirmModal(false)}>
          <View className="flex-1 items-center justify-center bg-black/80 px-6">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                <Text className="mb-2 font-displayBlack text-xl uppercase text-neutral-on-surface">Confirmar remoción</Text>
                <Text className="font-ui text-sm text-neutral-on-surface-variant">Vas a remover a {memberForRemove?.profiles?.full_name ?? memberForRemove?.profiles?.username ?? 'este miembro'} del equipo.</Text>
                <View className="mt-5 flex-row gap-2.5">
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setShowRemoveConfirmModal(false)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-2">
                    <Text className="font-uiBold text-sm text-neutral-on-surface">Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.9} disabled={!!processingMemberId} onPress={handleConfirmRemoveMember} className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${processingMemberId ? 'bg-danger-error/35' : 'bg-danger-error/80'}`}>
                    {processingMemberId ? <ActivityIndicator size="small" color="#1A0E0D" /> : <Text className="font-uiBold text-center text-sm text-[#1A0E0D]">Remover</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal transparent animationType="fade" visible={showTransferCaptainModal} onRequestClose={() => setShowTransferCaptainModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowTransferCaptainModal(false)}>
          <View className="flex-1 items-center justify-center bg-black/80 px-6">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                <Text className="mb-2 font-displayBlack text-xl uppercase text-neutral-on-surface">Transferir capitanía</Text>
                <Text className="font-ui text-sm text-neutral-on-surface-variant">Seleccioná quién será el nuevo capitán antes de abandonar el equipo.</Text>
                <View className="mt-4 gap-2">
                  {transferableCaptainCandidates.map((member) => (
                    <TouchableOpacity key={member.profile_id} activeOpacity={0.9} onPress={() => setTransferCaptainToProfileId(member.profile_id)} className={`rounded-lg border px-3 py-3 ${transferCaptainToProfileId === member.profile_id ? 'border-info-secondary bg-info-secondary/15' : 'border-surface-variant bg-surface-low'}`}>
                      <View className="flex-row items-center justify-between">
                        <View>
                          <Text className={`font-uiBold text-sm ${transferCaptainToProfileId === member.profile_id ? 'text-info-secondary' : 'text-neutral-on-surface'}`}>{member.profiles?.full_name ?? member.profiles?.username ?? 'Jugador'}</Text>
                          <Text className="font-ui mt-1 text-xs text-neutral-on-surface-variant">@{member.profiles?.username ?? 'sin_usuario'}</Text>
                        </View>
                        <Text className="font-uiBold rounded bg-brand-primary/15 px-2 py-1 text-[11px] text-brand-primary">{getTeamRoleLabel(member.role)}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
                <View className="mt-5 flex-row gap-2.5">
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setShowTransferCaptainModal(false)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-2">
                    <Text className="font-uiBold text-sm text-neutral-on-surface">Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.9} disabled={!transferCaptainToProfileId || processingMemberId === profile?.id} onPress={handleConfirmTransferCaptainAndLeave} className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${processingMemberId === profile?.id ? 'bg-info-secondary/35' : 'bg-info-secondary/80'}`}>
                    {processingMemberId === profile?.id ? <ActivityIndicator size="small" color="#001F2B" /> : <Text className="font-uiBold text-center text-sm text-[#001F2B]">Transferir y salir</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal transparent animationType="fade" visible={showLeaveConfirmModal} onRequestClose={() => setShowLeaveConfirmModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowLeaveConfirmModal(false)}>
          <View className="flex-1 items-center justify-center bg-black/80 px-6">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                <Text className="mb-2 font-displayBlack text-xl uppercase text-neutral-on-surface">Abandonar equipo</Text>
                <Text className="font-ui text-sm text-neutral-on-surface-variant">Vas a salir de este equipo y perderás acceso a su gestión.</Text>
                <View className="mt-5 flex-row gap-2.5">
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setShowLeaveConfirmModal(false)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-2">
                    <Text className="font-uiBold text-sm text-neutral-on-surface">Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.9} disabled={processingMemberId === profile?.id} onPress={handleConfirmLeaveTeam} className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${processingMemberId === profile?.id ? 'bg-danger-error/35' : 'bg-danger-error/80'}`}>
                    {processingMemberId === profile?.id ? <ActivityIndicator size="small" color="#1A0E0D" /> : <Text className="font-uiBold text-center text-sm text-[#1A0E0D]">Abandonar</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal transparent animationType="fade" visible={showDeleteTeamModal} onRequestClose={() => setShowDeleteTeamModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowDeleteTeamModal(false)}>
          <View className="flex-1 items-center justify-center bg-black/80 px-6">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                <Text className="mb-2 font-displayBlack text-xl uppercase text-neutral-on-surface">Eliminar equipo</Text>
                <Text className="font-ui text-sm text-neutral-on-surface-variant">
                  Sos el único miembro. Si eliminás el equipo, se perderán todos sus datos permanentemente.
                </Text>
                <View className="mt-5 flex-row gap-2.5">
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setShowDeleteTeamModal(false)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-2">
                    <Text className="font-uiBold text-sm text-neutral-on-surface">Cancelar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    disabled={processingMemberId === profile?.id}
                    onPress={handleConfirmDeleteTeam}
                    className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${processingMemberId === profile?.id ? 'bg-danger-error/35' : 'bg-danger-error/80'}`}
                  >
                    {processingMemberId === profile?.id
                      ? <ActivityIndicator size="small" color="#1A0E0D" />
                      : <Text className="font-uiBold text-center text-sm text-[#1A0E0D]">Eliminar</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* E3 — Baja lógica del equipo */}
      <Modal visible={showDeactivateModal} transparent animationType="fade" onRequestClose={() => setShowDeactivateModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowDeactivateModal(false)}>
          <View className="flex-1 items-center justify-center bg-black/70 px-6">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                <Text className="mb-2 font-displayBlack text-xl uppercase text-neutral-on-surface">Dar de baja el equipo</Text>
                <Text className="font-ui text-sm text-neutral-on-surface-variant">
                  El equipo deja de aparecer en el ranking, en el mercado y como rival desafiable.
                  No se borra nada: su historial, sus partidos y su Rating quedan intactos, y podés
                  reactivarlo cuando quieras.
                </Text>
                <View className="mt-5 flex-row gap-2.5">
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setShowDeactivateModal(false)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-2">
                    <Text className="font-uiBold text-sm text-neutral-on-surface">Volver</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    disabled={togglingActive}
                    onPress={() => void handleToggleTeamActive(false)}
                    className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${togglingActive ? 'bg-warning-tertiary/35' : 'bg-warning-tertiary/80'}`}
                  >
                    {togglingActive
                      ? <ActivityIndicator size="small" color="#1A0E0D" />
                      : <Text className="font-uiBold text-center text-sm text-[#1A0E0D]">Dar de baja</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <ShieldPickerDialog
        visible={showShieldPicker}
        current={team.shield_url}
        onClose={() => setShowShieldPicker(false)}
        onSelectPreset={handleSelectShieldPreset}
        onUploadPhoto={handleUploadShieldPhoto}
      />

      {AlertComponent}
    </SafeAreaView>
  );
}
