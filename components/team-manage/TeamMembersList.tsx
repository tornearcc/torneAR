import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { Avatar } from '@/components/ui/Avatar';
import { resolveAvatarUrl } from '@/lib/supabase-storage';
import { getTeamRoleLabel, TeamRole } from '@/lib/team-options';
import { roleAppearance, firstLetterUpper, positionLabel, canManageMember } from '@/lib/team-helpers';
import { formatAge } from '@/lib/age';
import { router } from 'expo-router';

interface TeamMemberRow {
  profile_id: string;
  role: TeamRole;
  joined_at: string;
  profiles: {
    id: string;
    full_name: string | null;
    username: string | null;
    avatar_url: string | null;
    preferred_position: string | null;
    /** Ya calculada server-side — ver components/team-manage/types.ts. */
    age: number | null;
  } | null;
}

interface TeamMembersListProps {
  members: TeamMemberRow[];
  myRole: TeamRole | null;
  profileId?: string;
  processingMemberId: string | null;
  openRoleModal: (member: TeamMemberRow, isSelf: boolean) => void;
  askRemoveMember: (member: TeamMemberRow, isSelf: boolean) => void;
}

export function TeamMembersList({
  members,
  myRole,
  profileId,
  processingMemberId,
  openRoleModal,
  askRemoveMember,
}: TeamMembersListProps) {
  return (
    <View>
      {members.map((member) => {
        const isSelf = profileId === member.profile_id;
        const canManageThisMember = canManageMember(myRole, member.role, isSelf);
        const processingThisMember = processingMemberId === member.profile_id;
        const roleVisual = roleAppearance(member.role);
        const name = member.profiles?.full_name ?? member.profiles?.username ?? 'Jugador';
        // La edad se omite entera cuando no hay fecha cargada.
        const detail = [
          firstLetterUpper(positionLabel(member.profiles?.preferred_position ?? 'CUALQUIERA')),
          formatAge(member.profiles?.age ?? null),
        ].filter(Boolean).join(' · ');

        return (
          <View key={`${member.profile_id}-${member.joined_at}`} className="border-b border-surface-variant">
            <TouchableOpacity
              onPress={() => router.push({ pathname: '/profile-stats', params: { profileId: member.profile_id } })}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Ver el perfil de ${name}`}
              className="min-h-[68px] flex-row items-center gap-3 py-2.5"
            >
              <Avatar uri={resolveAvatarUrl(member.profiles?.avatar_url)} size={44} backgroundClassName="bg-surface-variant" />
              {/* min-w-0: un nombre largo empujaba el rol fuera de la pantalla. */}
              <View className="min-w-0 flex-1">
                <Text className="font-uiBold text-sm text-neutral-on-surface" numberOfLines={2}>
                  {name}
                  {isSelf ? ' (vos)' : ''}
                </Text>
                <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant" numberOfLines={1}>
                  @{member.profiles?.username ?? 'sin_usuario'}
                </Text>
                <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant" numberOfLines={2}>
                  {detail}
                </Text>
              </View>
              <Text
                className="font-uiBold shrink-0 rounded px-2 py-0.5 text-[11px]"
                style={{ backgroundColor: roleVisual.badgeBackground, color: roleVisual.badgeText }}
                numberOfLines={1}
              >
                {getTeamRoleLabel(member.role)}
              </Text>
              <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
            </TouchableOpacity>

            {canManageThisMember ? (
              <View className="flex-row gap-2.5 pb-3 pl-14">
                {processingThisMember ? (
                  <View className="min-h-[36px] flex-1 items-center justify-center">
                    <ActivityIndicator color="#A0AEA3" size="small" />
                  </View>
                ) : (
                  <>
                    <TouchableOpacity
                      onPress={() => openRoleModal(member, isSelf)}
                      activeOpacity={0.9}
                      className="min-h-[36px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-1"
                    >
                      <Text className="font-uiBold text-[13px] text-neutral-on-surface">Cambiar rol</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => askRemoveMember(member, isSelf)}
                      activeOpacity={0.9}
                      className="min-h-[36px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-1"
                    >
                      <Text className="font-uiBold text-[13px] text-danger-error">Remover</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
