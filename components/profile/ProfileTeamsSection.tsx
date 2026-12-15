import { Image, Text, TouchableOpacity, View } from 'react-native';
import { ExpandablePhoto } from '@/components/ui/image-viewer/ExpandablePhoto';
import { TeamItem } from './types';
import { getSupabaseStorageUrl } from '@/lib/supabase-storage';
import { AppIcon } from '@/components/ui/AppIcon';
import { getTeamRoleLabel } from '@/lib/team-options';

type ProfileTeamsSectionProps = {
  teams: TeamItem[];
  onCreateTeam?: () => void;
  onJoinTeam?: () => void;
  onOpenRequests?: () => void;
  onTeamPress?: (teamId: string) => void;
  onLeaveTeam?: (team: TeamItem) => void;
  /** Equipo activo del store. Con 2 equipos o más, cada fila muestra «Activo» o «Usar este equipo». */
  activeTeamId?: string | null;
  onSetActiveTeam?: (team: TeamItem) => void;
};

function roleClass(role: TeamItem['role']): string {
  if (role === 'CAPITAN' || role === 'SUBCAPITAN') {
    return 'bg-info-secondary/15 text-info-secondary';
  }
  return 'bg-brand-primary/15 text-brand-primary';
}

export function ProfileTeamsSection({
  teams,
  onCreateTeam,
  onJoinTeam,
  onOpenRequests,
  onTeamPress,
  onLeaveTeam,
  activeTeamId,
  onSetActiveTeam,
}: ProfileTeamsSectionProps) {
  // Rediseño (pendiente del 25/11): el selector salió del header y el cambio de
  // equipo vive acá. Con un solo equipo no hay nada que elegir.
  const canSwitch = Boolean(onSetActiveTeam) && teams.length > 1;

  // Helper para obtener URL de shield
  const getShieldImageUrl = (team: TeamItem): string => {
    if (!team.shieldUrl) return '';
    if (team.shieldUrl.startsWith('http')) return team.shieldUrl;
    return getSupabaseStorageUrl('shields', team.shieldUrl);
  };

  return (
    <View className="mt-6">
      <View className="mb-1 flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">Mis equipos</Text>
        {teams.length > 0 ? (
          <View className="flex-row items-center gap-4">
            <TouchableOpacity
              onPress={onOpenRequests}
              activeOpacity={0.9}
              className="min-h-[36px] justify-center"
            >
              <Text className="font-uiBold text-[13px] text-neutral-on-surface-variant">Solicitudes</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onJoinTeam}
              activeOpacity={0.9}
              className="min-h-[36px] justify-center"
            >
              <Text className="font-uiBold text-[13px] text-brand-primary">Unirme</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onCreateTeam}
              activeOpacity={0.9}
              className="min-h-[36px] justify-center"
            >
              <Text className="font-uiBold text-[13px] text-brand-primary">Crear</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
      <View>
        {teams.length === 0 ? (
          <View className="py-2">
            <Text className="font-ui text-sm text-neutral-on-surface-variant">Todavía no estás en ningún equipo.</Text>
            <View className="mt-3 flex-row gap-2.5">
              <TouchableOpacity onPress={onOpenRequests} activeOpacity={0.9} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-1">
                <Text className="font-uiBold text-[13px] text-neutral-on-surface">Solicitudes</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onCreateTeam} activeOpacity={0.9} className="min-h-[44px] flex-1 items-center justify-center rounded-lg bg-brand-primary px-1">
                <Text className="font-uiBold text-[13px] text-[#003914]">Crear</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onJoinTeam} activeOpacity={0.9} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-1">
                <Text className="font-uiBold text-[13px] text-neutral-on-surface">Unirme</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          teams.map((team) => {
            const isCaptain = team.role === 'CAPITAN';
            const isActive = team.id === activeTeamId;

            return (
              <View
                key={team.id}
                className="border-b border-surface-variant py-3"
              >
                {/* Fila principal: navega a gestión. Es un touchable propio para
                    que el botón "Abandonar" no comparta el área de tap. */}
                <TouchableOpacity
                  onPress={() => onTeamPress?.(team.id)}
                  activeOpacity={0.88}
                  className="flex-row items-center justify-between"
                >
                  {/* flex-1 en el contenedor: sin esto el nombre del equipo empuja
                      el layout y se come el chevron (equipos con nombres de 100+
                      caracteres). minWidth 0 es para el target web (react-native-web
                      usa flexbox CSS real, donde min-width:auto impide encoger). */}
                  <View className="flex-1 flex-row items-center gap-3" style={{ minWidth: 0 }}>
                    <ExpandablePhoto
                      uri={getShieldImageUrl(team) || null}
                      subject={{ kind: 'shield', teamId: team.id }}
                      title={team.name}
                    >
                      <View className="h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-high">
                        {getShieldImageUrl(team) ? (
                          <Image source={{ uri: getShieldImageUrl(team) }} className="h-8 w-8" resizeMode="contain" />
                        ) : (
                          <AppIcon family="material-community" name="shield-outline" size={18} color="#A0AEA3" />
                        )}
                      </View>
                    </ExpandablePhoto>

                    <View className="flex-1" style={{ minWidth: 0 }}>
                      <Text
                        className="font-uiBold text-[15px] text-neutral-on-surface"
                        numberOfLines={2}
                        ellipsizeMode="tail"
                      >
                        {team.name}
                      </Text>
                      <View className="mt-1 flex-row flex-wrap items-center gap-2">
                        <Text className={`font-uiBold rounded px-2 py-0.5 text-[11px] ${roleClass(team.role)}`}>
                          {getTeamRoleLabel(team.role)}
                        </Text>
                        <Text className="font-ui text-xs text-neutral-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>Rating {team.prRating}</Text>
                      </View>
                    </View>
                  </View>

                  {/* shrink-0: el chevron nunca cede ancho al nombre */}
                  <View className="shrink-0 pl-2">
                    <AppIcon family="material-icons" name="chevron-right" size={20} color="#A0AEA3" />
                  </View>
                </TouchableOpacity>

                {canSwitch && (
                  <View className="mt-2 pl-14">
                    {isActive ? (
                      <View className="flex-row items-center gap-2 py-1">
                        <AppIcon family="material-community" name="check-circle" size={16} color="#50D675" />
                        <Text className="font-ui flex-1 text-xs text-brand-primary">
                          Equipo activo: es el que ves en Inicio, Partidos y Buscar
                        </Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={() => onSetActiveTeam?.(team)}
                        activeOpacity={0.85}
                        className="min-h-[40px] flex-row items-center justify-center gap-2 rounded-lg border border-surface-variant"
                      >
                        <AppIcon family="material-community" name="swap-horizontal" size={16} color="#50D675" />
                        <Text className="font-uiBold text-[13px] text-brand-primary">
                          Usar este equipo
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {/* Abandonar equipo. El capitán no puede: debe ceder la
                    capitanía primero (la RPC lo rechazaría con
                    CAPTAIN_MUST_TRANSFER). Se muestra deshabilitado con el motivo
                    para que la restricción sea visible, no un error tras el tap. */}
                {onLeaveTeam && (
                  <View className="mt-1 pl-14">
                    <TouchableOpacity
                      onPress={() => onLeaveTeam(team)}
                      disabled={isCaptain}
                      activeOpacity={0.85}
                      className={`min-h-[36px] flex-row items-center gap-2 ${isCaptain ? 'opacity-60' : ''}`}
                    >
                      <AppIcon
                        family="material-community"
                        name="exit-run"
                        size={15}
                        color={isCaptain ? '#A0AEA3' : '#FFB4AB'}
                      />
                      <Text
                        className={`font-uiBold text-[13px] ${
                          isCaptain ? 'text-neutral-on-surface-variant' : 'text-danger-error'
                        }`}
                      >
                        Abandonar equipo
                      </Text>
                    </TouchableOpacity>
                    {isCaptain && (
                      <Text className="font-ui text-xs text-neutral-on-surface-variant">
                        Tenés que ceder la capitanía antes de salir.
                      </Text>
                    )}
                  </View>
                )}
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}
