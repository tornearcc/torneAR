import { Text, TouchableOpacity, View } from 'react-native';
import type { TournamentLiveRow } from '@/lib/tournaments-api';
import { MatchTeamsRow } from './MatchTeamsRow';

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
          className="rounded-lg border border-danger-error/30 bg-danger-error/5 px-3 py-2.5"
        >
          <MatchTeamsRow
            teamA={{ name: r.team_a_name, shieldUrl: r.team_a_shield }}
            teamB={{ name: r.team_b_name, shieldUrl: r.team_b_shield }}
          >
            <Text className="text-center font-uiBold text-xl text-danger-error" style={{ fontVariant: ['tabular-nums'] }}>
              {`${r.goals_a ?? 0}-${r.goals_b ?? 0}`}
            </Text>
          </MatchTeamsRow>
        </TouchableOpacity>
      ))}
    </View>
  );
}
