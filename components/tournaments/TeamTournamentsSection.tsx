import { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import { useTournamentsAccess } from '@/hooks/useTournamentsAccess';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { formatMatchDay, formatMatchTime } from '@/lib/tournament-helpers';
import { getTeamTournamentHonors, getTeamTournaments, type TeamHonorRow, type TeamTournamentRow } from '@/lib/tournaments-api';
import { HONOR_LABEL } from './types';

/** Ficha del equipo › Torneos que juega. No se muestra sin acceso a torneos o sin torneos. */
export function TeamTournamentsSection({ teamId }: { teamId: string }) {
  const { canSee } = useTournamentsAccess();
  const [rows, setRows] = useState<TeamTournamentRow[]>([]);
  const [honors, setHonors] = useState<TeamHonorRow[]>([]);

  useEffect(() => {
    if (!canSee || !teamId) return;
    let active = true;
    void getTeamTournaments(teamId).then((r) => {
      if (active) setRows(r.data ?? []);
    });
    void getTeamTournamentHonors(teamId).then((r) => {
      if (active) setHonors(r.data ?? []);
    });
    return () => {
      active = false;
    };
  }, [canSee, teamId]);

  if (!canSee || rows.length === 0) return null;

  return (
    <View className="mt-6 gap-2">
      <Text className="font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant">Torneos</Text>
      {honors.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {honors.map((h) => {
            const honor = HONOR_LABEL[h.kind];
            if (!honor) return null;
            return (
              <View key={`${h.tournament_id}-${h.division_name}-${h.kind}`} className="flex-row items-center gap-1.5 rounded-full bg-surface-high px-3 py-1.5">
                <AppIcon name={honor.icon} size={15} color={honor.color} />
                <Text className="font-uiBold text-[12px] text-neutral-on-surface">{`${honor.label} · ${h.tournament_name}`}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
      {rows.map((r) => (
        <TouchableOpacity
          key={r.division_id}
          onPress={() => router.push(`/tournament/${r.tournament_id}`)}
          activeOpacity={0.85}
          accessibilityRole="button"
          className="min-h-[64px] flex-row items-center gap-3 rounded-2xl bg-surface-container p-3"
        >
          <TeamShield shieldUrl={resolveShieldUrl(r.shield_url)} size={40} name={r.tournament_name} isMyTeam />
          <View className="flex-1">
            <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={1}>
              {r.tournament_name}
            </Text>
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
              {[
                r.division_name,
                r.position ? `${r.position}.° en la tabla` : null,
                r.next_match_at ? `Próximo: ${r.next_rival_name ?? 'a definir'}, ${formatMatchDay(r.next_match_at)} ${formatMatchTime(r.next_match_at)}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
        </TouchableOpacity>
      ))}
    </View>
  );
}
