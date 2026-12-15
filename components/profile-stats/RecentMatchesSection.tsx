import { Text, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import type { RecentMatchResult } from './types';

function formatDate(dateIso: string | null): string {
  if (!dateIso) return '';
  const d = new Date(dateIso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
}

function statusLabel(status: string): string {
  switch (status) {
    case 'CONFIRMADO': return 'Próx.';
    case 'CANCELADO': return 'Canc.';
    case 'WO_A': case 'WO_B': return 'W.O.';
    case 'EN_DISPUTA': return 'Disp.';
    case 'EN_VIVO': return 'En juego';
    default: return 'Pend.';
  }
}

function ResultBadge({ result }: { result: 'V' | 'E' | 'D' | null }) {
  if (result === 'V') {
    return (
      <View className="h-8 w-8 items-center justify-center rounded-md bg-brand-primary">
        <Text className="font-uiBold text-sm text-[#003914]">V</Text>
      </View>
    );
  }
  if (result === 'E') {
    return (
      <View className="h-8 w-8 items-center justify-center rounded-md bg-warning-tertiary">
        <Text className="font-uiBold text-sm text-[#412D00]">E</Text>
      </View>
    );
  }
  if (result === 'D') {
    return (
      <View className="h-8 w-8 items-center justify-center rounded-md bg-danger-error/75">
        <Text className="font-uiBold text-sm text-[#690005]">D</Text>
      </View>
    );
  }
  return (
    <View className="h-8 w-8 items-center justify-center rounded-md bg-surface-variant">
      <AppIcon family="material-community" name="clock-outline" size={16} color="#A0AEA3" />
    </View>
  );
}

/**
 * Movimiento de Ranking del partido.
 *
 * Texto plano debajo del marcador y no un badge con caja: al lado de la fecha
 * competia con el resultado por la atencion, y la caja lo hacia leer como una
 * etiqueta mas de la fila. El 0 va en gris y sin signo — "no se movio" es
 * informacion, y pintarlo de verde o rojo sugeriria un cambio que no hubo.
 */
function RankDelta({ delta }: { delta: number }) {
  const tone =
    delta > 0
      ? 'text-brand-primary'
      : delta < 0
        ? 'text-danger-error'
        : 'text-neutral-on-surface-variant';

  return (
    <Text
      className={`font-uiBold text-[11px] ${tone}`}
      style={{ fontVariant: ['tabular-nums'] }}
    >
      {delta > 0 ? `+${delta}` : delta} Rating
    </Text>
  );
}

type RecentMatchesSectionProps = {
  matches: RecentMatchResult[];
  /**
   * El perfil que se esta viendo es el del usuario logueado. Define la persona
   * del copy de goles: "Anotaste 2" contra "Anotó 2". Sin esto, la pantalla
   * publica le hablaba de vos al que mira el perfil de otro.
   */
  isOwnProfile: boolean;
};

export function RecentMatchesSection({ matches, isOwnProfile }: RecentMatchesSectionProps) {
  return (
    <View className="mt-6">
      <Text className="mb-1 font-displayBlack text-lg uppercase text-neutral-on-surface">
        Últimos partidos
      </Text>
      {matches.length === 0 ? (
        <View className="py-2">
          <Text className="font-ui text-sm text-neutral-on-surface-variant">
            Todavía no hay partidos para mostrar.
          </Text>
        </View>
      ) : (
        <View>
          {matches.map((match) => (
            <View
              key={match.id}
              className="flex-row items-center gap-3 border-b border-surface-variant py-3"
            >
              <ResultBadge result={match.result} />

              <View className="flex-1">
                {/* Orden de lectura natural: "vs <escudo> Rival". Con el escudo
                    primero, el "vs" quedaba partido al medio de la frase. */}
                <View className="flex-row items-center gap-2">
                  <Text className="font-ui text-sm text-neutral-on-surface-variant">vs</Text>
                  <TeamShield shieldUrl={match.rivalShieldUrl} name={match.rivalName} size={24} teamId={match.rivalTeamId} expandable />
                  <Text
                    className="font-uiBold flex-1 text-sm text-neutral-on-surface"
                    numberOfLines={2}
                  >
                    {match.rivalName}
                  </Text>
                </View>

                <View className="mt-1 flex-row flex-wrap items-center gap-1.5">
                  <Text className="font-uiBold rounded bg-surface-high px-1.5 py-0.5 text-[11px] text-neutral-on-surface-variant">
                    {match.matchType === 'RANKING' ? 'Ranking' : 'Amistoso'}
                  </Text>
                  {!!match.scheduledAt && (
                    <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
                      {formatDate(match.scheduledAt)}
                    </Text>
                  )}
                </View>

                {/* Hitos personales: solo aparecen cuando ocurrieron. Una fila
                    de "0 goles / no fuiste MVP" en cada partido seria ruido. */}
                {(match.playerGoals > 0 || match.isMvp) && (
                  <View className="mt-1 flex-row flex-wrap items-center gap-1.5">
                    {match.playerGoals > 0 && (
                      <Text className="font-uiBold rounded bg-brand-primary/15 px-1.5 py-0.5 text-[11px] text-brand-primary">
                        {isOwnProfile ? 'Anotaste' : 'Anotó'} {match.playerGoals}
                      </Text>
                    )}
                    {/* Dorado y no `warning-tertiary`: ser MVP es un logro, no
                        una advertencia. Comparten valor, pero el token dice de
                        qué se trata. */}
                    {match.isMvp && (
                      <Text className="font-uiBold rounded bg-brand-gold/15 px-1.5 py-0.5 text-[11px] text-brand-gold">
                        MVP
                      </Text>
                    )}
                  </View>
                )}
              </View>

              <View className="items-end gap-0.5">
                {match.goalsFor !== null && match.goalsAgainst !== null ? (
                  <Text
                    className="font-uiBold text-lg text-neutral-on-surface"
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {match.goalsFor}-{match.goalsAgainst}
                  </Text>
                ) : (
                  <Text className="font-ui text-xs text-neutral-on-surface-variant">
                    {statusLabel(match.status)}
                  </Text>
                )}
                {match.rankDelta !== null && <RankDelta delta={match.rankDelta} />}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
