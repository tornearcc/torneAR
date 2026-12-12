import { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import { useTournamentsAccess } from '@/hooks/useTournamentsAccess';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { getProfileTournaments, type ProfileTournamentRow } from '@/lib/tournaments-api';
import { HONOR_LABEL } from './types';

/**
 * Perfil › Torneos (etapa 4): en qué torneos jugó, con qué equipo, sus goles,
 * figuras e insignias (campeón, goleador…). No se muestra sin acceso a torneos
 * o si no jugó ninguno.
 */
export function ProfileTournamentsSection({ profileId, className = 'mt-6' }: { profileId: string | null | undefined; className?: string }) {
  const { canSee } = useTournamentsAccess();
  const [rows, setRows] = useState<ProfileTournamentRow[]>([]);

  useEffect(() => {
    if (!canSee || !profileId) return;
    let active = true;
    void getProfileTournaments(profileId).then((r) => {
      if (active) setRows(r.data ?? []);
    });
    return () => {
      active = false;
    };
  }, [canSee, profileId]);

  if (!canSee || rows.length === 0) return null;

  return (
    <View className={`${className} gap-2`}>
      <Text className="font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant">Torneos</Text>
      {rows.map((r) => (
        <TouchableOpacity
          key={r.entry_id}
          onPress={() => router.push(`/tournament/${r.tournament_id}`)}
          activeOpacity={0.85}
          accessibilityRole="button"
          className="gap-2 rounded-2xl bg-surface-container p-3"
        >
          <View className="flex-row items-center gap-3">
            <TeamShield shieldUrl={resolveShieldUrl(r.shield_url)} size={40} name={r.tournament_name} />
            <View className="flex-1">
              <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={1}>
                {r.tournament_name}
              </Text>
              <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={1}>
                {`${r.team_name} · ${r.division_name}`}
              </Text>
            </View>
            <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
          </View>
          <View className="flex-row flex-wrap gap-x-4 gap-y-1">
            <Stat icon="soccer" color="#53E076" value={r.goals} label={r.goals === 1 ? 'gol' : 'goles'} />
            <Stat icon="star-circle" color="#8CCDFF" value={r.mvps} label={r.mvps === 1 ? 'vez figura' : 'veces figura'} />
            {r.yellows > 0 ? <Stat icon="card" color="#FABD32" value={r.yellows} label={r.yellows === 1 ? 'amarilla' : 'amarillas'} /> : null}
            {r.reds > 0 ? <Stat icon="card" color="#FF5449" value={r.reds} label={r.reds === 1 ? 'roja' : 'rojas'} /> : null}
          </View>
          {r.honors.length > 0 ? (
            <View className="flex-row flex-wrap gap-2">
              {r.honors.map((h) => {
                const honor = HONOR_LABEL[h];
                if (!honor) return null;
                return (
                  <View key={h} className="flex-row items-center gap-1.5 rounded-full bg-surface-high px-3 py-1">
                    <AppIcon name={honor.icon} size={14} color={honor.color} />
                    <Text className="font-uiBold text-[12px] text-neutral-on-surface">{honor.label}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Stat({ icon, color, value, label }: { icon: string; color: string; value: number; label: string }) {
  return (
    <View className="flex-row items-center gap-1">
      <AppIcon name={icon} size={14} color={color} />
      <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
        <Text className="font-uiBold text-neutral-on-surface">{value}</Text> {label}
      </Text>
    </View>
  );
}
