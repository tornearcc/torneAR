import { Text, TouchableOpacity, View } from 'react-native';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import type { TournamentLiveRow } from '@/lib/tournaments-api';

/** «En vivo ahora»: los partidos del torneo que se están jugando, con su marcador (etapa 4). */
export function LiveStrip({ rows, onPressMatch }: { rows: TournamentLiveRow[]; onPressMatch: (matchId: string) => void }) {
  if (rows.length === 0) return null;
  return (
    <View className="gap-2">
      <View className="flex-row items-center gap-2">
        <View className="h-2.5 w-2.5 rounded-full bg-danger-error" />
        <Text className="font-uiBold text-[12px] uppercase tracking-wider text-danger-error">En vivo ahora</Text>
      </View>
      {rows.map((r) => (
        <TouchableOpacity
          key={r.match_id}
          onPress={() => onPressMatch(r.match_id)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`En vivo: ${r.team_a_name} ${r.goals_a ?? 0}, ${r.team_b_name} ${r.goals_b ?? 0}`}
          className="flex-row items-center rounded-2xl border border-danger-error/30 bg-danger-error/5 px-3 py-2.5"
        >
          <View className="flex-1 flex-row items-center gap-2 pr-1">
            <TeamShield shieldUrl={resolveShieldUrl(r.team_a_shield)} size={28} name={r.team_a_name} />
            <Text className="flex-1 font-uiBold text-[13px] leading-4 text-neutral-on-surface" numberOfLines={2}>
              {r.team_a_name}
            </Text>
          </View>
          <Text className="w-[68px] text-center font-displayBlack text-[24px] text-danger-error">
            {`${r.goals_a ?? 0}-${r.goals_b ?? 0}`}
          </Text>
          <View className="flex-1 flex-row items-center justify-end gap-2 pl-1">
            <Text className="flex-1 text-right font-uiBold text-[13px] leading-4 text-neutral-on-surface" numberOfLines={2}>
              {r.team_b_name}
            </Text>
            <TeamShield shieldUrl={resolveShieldUrl(r.team_b_shield)} size={28} name={r.team_b_name} />
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}
