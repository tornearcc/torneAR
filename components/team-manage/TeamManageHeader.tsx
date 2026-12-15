import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamDetailRow, TeamMemberRow } from './types';
import { getTeamCategoryLabel, getTeamFormatLabel, getTeamRoleLabel, TeamRole } from '@/lib/team-options';
import { averageOfAges } from '@/lib/age';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { ExpandablePhoto } from '@/components/ui/image-viewer/ExpandablePhoto';

interface TeamManageHeaderProps {
  team: TeamDetailRow;
  myRole: TeamRole | null;
  canEditTeam: boolean;
  uploadingShield: boolean;
  /** Plantel completo, para el promedio de edad. */
  members: TeamMemberRow[];
  onEditTeam: () => void;
  onPickShield: () => void;
  onCopyInviteCode: () => void;
  onShareInvite: () => void;
}

export function TeamManageHeader({
  team,
  myRole,
  canEditTeam,
  uploadingShield,
  members,
  onEditTeam,
  onPickShield,
  onCopyInviteCode,
  onShareInvite,
}: TeamManageHeaderProps) {
  const router = useRouter();
  const shieldUrl = resolveShieldUrl(team.shield_url);

  // Se calcula sobre quienes cargaron su fecha; `counted` permite aclarar la
  // muestra cuando no es todo el plantel, en vez de dar un promedio que parece
  // del equipo entero y no lo es.
  const squadAge = useMemo(
    () => averageOfAges(members.map((member) => member.profiles?.age)),
    [members],
  );

  const shieldBox = (
    <View className="relative">
      <View className="border border-surface-variant bg-surface-low p-1" style={{ height: 76, width: 76, borderRadius: 8 }}>
        {uploadingShield ? (
          <View className="h-full w-full items-center justify-center rounded-md bg-surface-high">
            <ActivityIndicator size="small" color="#50D675" />
          </View>
        ) : shieldUrl ? (
          <Image source={{ uri: shieldUrl }} style={{ width: '100%', height: '100%', borderRadius: 6 }} contentFit="cover" />
        ) : (
          <View className="h-full w-full items-center justify-center rounded-md bg-surface-high">
            <AppIcon family="material-community" name="shield-outline" size={24} color="#A0AEA3" />
          </View>
        )}
      </View>
      <View className="absolute -bottom-1 -right-1 rounded-md border-2 border-surface-base bg-brand-primary p-1">
        <AppIcon family="material-icons" name={shieldUrl ? 'verified' : 'add'} size={12} color="#003914" />
      </View>
    </View>
  );

  return (
    <View className="relative">
      <TouchableOpacity
        onPress={onEditTeam}
        accessibilityRole="button"
        accessibilityLabel="Editar equipo"
        disabled={!canEditTeam}
        activeOpacity={0.9}
        className={`absolute right-0 top-0 z-10 h-10 w-10 items-center justify-center rounded-lg ${canEditTeam ? 'bg-surface-high' : 'hidden'}`}
      >
        <AppIcon family="material-community" name="pencil-outline" size={16} color={canEditTeam ? '#A0AEA3' : '#7B7A79'} />
      </TouchableOpacity>

      <View className="flex-row items-center gap-4 pr-12">
        {/* Con escudo, tocarlo lo abre en el visor; quien puede editar el equipo
            ve ahí "Cambiar escudo". Sin escudo el toque va directo al selector,
            como antes (mismo criterio que la foto del perfil propio). */}
        {shieldUrl && !uploadingShield ? (
          <ExpandablePhoto
            uri={shieldUrl}
            subject={{ kind: 'shield', teamId: team.id }}
            title={team.name}
            onChangePhoto={canEditTeam ? onPickShield : undefined}
          >
            {shieldBox}
          </ExpandablePhoto>
        ) : (
          <TouchableOpacity onPress={onPickShield} disabled={uploadingShield} activeOpacity={0.85}>
            {shieldBox}
          </TouchableOpacity>
        )}

        <View className="flex-1">
          <Text className="font-displayBlack text-[26px] uppercase leading-7 text-neutral-on-surface">{team.name}</Text>
          <Text className="font-ui mt-1 text-sm text-neutral-on-surface-variant">{team.zone}</Text>
        </View>
      </View>

      {/* Rediseño, etapa 5 (spec §8.2): lo importante en dos líneas, el código para
          invitar y las stats a un toque. Antes: chips, tarjeta de código, tres
          baldosas de resumen y la fila de edad, una debajo de la otra. */}
      <Text className="font-ui mt-3 text-[13px] text-neutral-on-surface-variant">
        {[getTeamFormatLabel(team.preferred_format), getTeamCategoryLabel(team.category), myRole ? getTeamRoleLabel(myRole) : null].filter(Boolean).join(' · ')}
      </Text>
      <Text className="font-ui mt-1 text-[13px] text-neutral-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>
        {`Rating ${team.elo_rating} · ${team.matches_played} PJ · Fair play ${Number(team.fair_play_score).toFixed(0)}${squadAge ? ` · ${String(squadAge.average).replace('.', ',')} años de promedio` : ''}`}
      </Text>

      <View className="mt-4 min-h-[52px] flex-row items-center justify-between gap-3 border-y border-surface-variant py-1.5">
        <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
          Código <Text className="font-uiBold text-base text-brand-primary">{team.invite_code}</Text>
        </Text>
        <View className="flex-row items-center gap-2">
          <TouchableOpacity onPress={onCopyInviteCode} activeOpacity={0.9} accessibilityLabel="Copiar código" className="h-10 w-10 items-center justify-center rounded-lg bg-surface-high">
            <AppIcon family="material-icons" name="content-copy" size={16} color="#A0AEA3" />
          </TouchableOpacity>
          <TouchableOpacity onPress={onShareInvite} activeOpacity={0.9} accessibilityLabel="Compartir invitación" className="h-10 w-10 items-center justify-center rounded-lg bg-surface-high">
            <AppIcon family="material-community" name="share-variant" size={16} color="#A0AEA3" />
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => router.push({ pathname: '/team-stats', params: { teamId: team.id } })}
        className="min-h-[48px] flex-row items-center gap-3 border-b border-surface-variant"
      >
        <AppIcon family="material-community" name="chart-timeline-variant" size={18} color="#A0AEA3" />
        <Text className="font-uiBold flex-1 text-sm text-neutral-on-surface">Ver stats del equipo</Text>
        <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
      </TouchableOpacity>
    </View>
  );
}
