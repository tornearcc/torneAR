import { Image, Text, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { ExpandablePhoto } from '@/components/ui/image-viewer/ExpandablePhoto';
import { getSupabaseStorageUrl } from '@/lib/supabase-storage';
import { getTeamRoleLabel } from '@/lib/team-options';
import type { TeamEntry } from './types';

function roleClass(role: TeamEntry['role']): string {
  if (role === 'CAPITAN' || role === 'SUBCAPITAN') return 'bg-info-secondary/15 text-info-secondary';
  return 'bg-brand-primary/15 text-brand-primary';
}

type TeamsSectionProps = {
  teams: TeamEntry[];
};

export function TeamsSection({ teams }: TeamsSectionProps) {
  return (
    <View className="mt-6">
      <Text className="mb-1 font-displayBlack text-lg uppercase text-neutral-on-surface">
        Equipos
      </Text>
      {teams.length === 0 ? (
        <View className="py-2">
          <Text className="font-ui text-sm text-neutral-on-surface-variant">
            No pertenece a ningún equipo actualmente.
          </Text>
        </View>
      ) : (
        <View>
          {teams.map((team) => {
            const shieldUrl = team.shieldUrl
              ? team.shieldUrl.startsWith('http')
                ? team.shieldUrl
                : getSupabaseStorageUrl('shields', team.shieldUrl)
              : null;
            return (
              <View
                key={team.id}
                className="min-h-[64px] flex-row items-center gap-3 border-b border-surface-variant py-3"
              >
                <ExpandablePhoto uri={shieldUrl || null} subject={{ kind: 'shield', teamId: team.id }} title={team.name}>
                  <View className="h-11 w-11 items-center justify-center rounded-lg bg-surface-high">
                    {shieldUrl ? (
                      <Image source={{ uri: shieldUrl }} className="h-8 w-8" resizeMode="contain" />
                    ) : (
                      <AppIcon family="material-community" name="shield-outline" size={18} color="#A0AEA3" />
                    )}
                  </View>
                </ExpandablePhoto>
                <View className="flex-1">
                  <Text className="font-uiBold text-[15px] text-neutral-on-surface">{team.name}</Text>
                  <View className="mt-1 flex-row items-center gap-2">
                    <Text
                      className={`font-uiBold rounded px-2 py-0.5 text-[11px] ${roleClass(team.role)}`}
                    >
                      {getTeamRoleLabel(team.role)}
                    </Text>
                    <Text
                      className="font-ui text-xs text-neutral-on-surface-variant"
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      Rating {team.prRating}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
