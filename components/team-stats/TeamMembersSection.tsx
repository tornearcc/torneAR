import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { formatAge } from '@/lib/age';
import { Avatar } from '@/components/ui/Avatar';
import { resolveAvatarUrl } from '@/lib/supabase-storage';
import { getTeamRoleLabel } from '@/lib/team-options';
import type { TeamMemberStat } from './types';

function positionLabel(pos: string): string {
  switch (pos) {
    case 'ARQUERO': return 'ARQ';
    case 'DEFENSOR': return 'DEF';
    case 'MEDIOCAMPISTA': return 'MED';
    case 'DELANTERO': return 'DEL';
    default: return 'CUA';
  }
}

function roleClass(role: TeamMemberStat['role']): string {
  if (role === 'CAPITAN') return 'bg-warning-tertiary/20 text-warning-tertiary';
  if (role === 'SUBCAPITAN') return 'bg-info-secondary/15 text-info-secondary';
  if (role === 'DIRECTOR_TECNICO') return 'bg-neutral-outline-variant/20 text-neutral-on-surface-variant';
  return 'bg-brand-primary/15 text-brand-primary';
}

type TeamMembersSectionProps = {
  members: TeamMemberStat[];
};

export function TeamMembersSection({ members }: TeamMembersSectionProps) {
  return (
    <View className="mt-6">
      <Text className="mb-1 font-displayBlack text-lg uppercase text-neutral-on-surface">
        Plantilla · {members.length}
      </Text>
      {members.length === 0 ? (
        <Text className="py-2 font-ui text-sm text-neutral-on-surface-variant">
          No hay miembros para mostrar.
        </Text>
      ) : (
        members.map((member) => {
          // `null` cuando el jugador no cargó la fecha: no se muestra nada en
          // vez de un "0 años" o un guion, que se leerían como un dato real.
          const detail = [positionLabel(member.position), formatAge(member.age), `${member.presencePercent} presencia`]
            .filter(Boolean)
            .join(' · ');
          return (
            <TouchableOpacity
              key={member.profileId}
              onPress={() => router.push({ pathname: '/profile-stats', params: { profileId: member.profileId } })}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Ver el perfil de ${member.fullName}`}
              className="min-h-[68px] flex-row items-center gap-3 border-b border-surface-variant py-2.5"
            >
              <Avatar uri={resolveAvatarUrl(member.avatarUrl)} size={40} backgroundClassName="bg-surface-variant" />
              <View className="min-w-0 flex-1">
                <Text className="font-uiBold text-sm text-neutral-on-surface" numberOfLines={2}>
                  {member.fullName}
                </Text>
                {member.role !== 'JUGADOR' ? (
                  <Text className={`mt-0.5 self-start rounded px-1.5 py-0.5 font-uiBold text-[11px] ${roleClass(member.role)}`}>
                    {getTeamRoleLabel(member.role)}
                  </Text>
                ) : null}
                <Text className="mt-0.5 font-ui text-xs text-neutral-on-surface-variant">
                  {detail}
                </Text>
              </View>
              <Stat value={member.matchesPlayed} label="PJ" />
              <Stat value={member.goals} label="Goles" />
              <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View className="w-9 items-center">
      <Text className="font-uiBold text-base text-neutral-on-surface" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text className="font-ui text-[11px] text-neutral-on-surface-variant">{label}</Text>
    </View>
  );
}
