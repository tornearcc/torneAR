import { View, Text, TouchableOpacity } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { canLoadResultFromDetail } from '@/lib/match-permissions';
import type { MatchDetailViewData, MatchResultEntry } from '@/components/matches/types';

interface Props {
  match: MatchDetailViewData;
  onLoadResult?: () => void;
}

function ResultCard({
  result,
  teamName,
  isMine,
}: {
  result: MatchResultEntry | null;
  teamName: string;
  isMine: boolean;
}) {
  return (
    <View className={`min-w-0 flex-1 py-3 ${isMine ? 'pr-2' : 'border-l border-surface-variant pl-2'}`}>
      <Text
        className={`mb-1 text-center font-uiBold text-[13px] leading-[17px] ${isMine ? 'text-brand-primary' : 'text-neutral-on-surface'}`}
        numberOfLines={2}
      >
        {teamName}
      </Text>
      {result ? (
        <View className="items-center gap-1">
          <Text className="font-uiBold text-2xl text-neutral-on-surface">
            {result.goalsScored}
          </Text>
          {result.scorers.length > 0 && (
            <View className="mt-1 gap-0.5">
              {result.scorers.map((s) => (
                <Text
                  key={s.profileId}
                  className="font-ui text-center text-xs leading-4 text-neutral-on-surface-variant"
                >
                  {s.fullName} ({s.goals})
                </Text>
              ))}
            </View>
          )}
          {result.mvp && (
            <View className="mt-1 flex-row items-center gap-1">
              <AppIcon family="material-community" name="star" size={12} color="#FABD32" />
              <Text className="font-ui text-xs text-warning-tertiary">
                {result.mvp.fullName}
              </Text>
            </View>
          )}
        </View>
      ) : (
        <View className="items-center">
          <Text className="font-ui text-lg text-neutral-outline">—</Text>
          <Text className="font-ui text-xs text-neutral-outline">Sin cargar</Text>
        </View>
      )}
    </View>
  );
}

export function ResultSection({ match, onLoadResult }: Props) {
  const { status, teamA, teamB, myTeamId, myResult, opponentResult } = match;

  const isMyTeamA = teamA.id === myTeamId;
  const myTeam = isMyTeamA ? teamA : teamB;
  const opponentTeam = isMyTeamA ? teamB : teamA;
  const myRes = myResult;
  const opponentRes = opponentResult;

  // D10: misma regla que usa la pantalla contenedora para habilitar el botón
  // "Finalizar Partido". Antes exigía `isResultLoader` a secas, así que el
  // capitán que no había hecho check-in veía un botón y no el otro.
  const canLoad = canLoadResultFromDetail(match);

  return (
    <View className="mt-3">
      <Text className="font-uiBold mb-1 text-base text-neutral-on-surface">Resultado</Text>
      <View className="mb-3 flex-row border-b border-surface-variant">
        <ResultCard result={myRes} teamName={myTeam.name} isMine />
        <ResultCard result={opponentRes} teamName={opponentTeam.name} isMine={false} />
      </View>

      {canLoad && onLoadResult && (
        <TouchableOpacity
          onPress={onLoadResult}
          activeOpacity={0.8}
          className="min-h-[44px] justify-center rounded-lg bg-brand-primary py-2"
        >
          <Text className="font-uiBold text-center text-sm text-[#003914]">Cargar resultado</Text>
        </TouchableOpacity>
      )}

      {status === 'FINALIZADO' && myRes && opponentRes && (
        <View className="flex-row items-center gap-2">
          <AppIcon family="material-community" name="handshake" size={16} color="#869585" />
          <Text className="font-ui flex-1 text-[13px] text-neutral-on-surface-variant">
            Ambos equipos confirmaron el resultado.
          </Text>
        </View>
      )}
    </View>
  );
}
