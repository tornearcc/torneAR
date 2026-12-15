import type { ReactNode } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';

interface Side {
  name: string;
  shieldUrl: string | null;
}

interface Props {
  teamA: Side;
  teamB: Side;
  /** Horario, marcador o acción. Va en el medio o, si no hay ancho, a la derecha. */
  children: ReactNode;
  shieldSize?: number;
}

/** Ancho útil (descontando el tamaño de letra del sistema) desde el que entran los dos nombres lado a lado. */
const MIN_SIDE_BY_SIDE = 380;

/**
 * Los dos equipos de un partido y lo que va entre ellos. En pantallas angostas, o con la
 * letra agrandada, los equipos van uno abajo del otro para que el nombre se lea entero.
 */
export function MatchTeamsRow({ teamA, teamB, children, shieldSize = 28 }: Props) {
  const { width, fontScale } = useWindowDimensions();

  if (width / fontScale < MIN_SIDE_BY_SIDE) {
    return (
      <View className="flex-row items-center gap-3">
        <View className="min-w-0 flex-1 gap-1.5">
          {[teamA, teamB].map((t, i) => (
            <View key={i} className="flex-row items-center gap-2">
              <TeamShield shieldUrl={resolveShieldUrl(t.shieldUrl)} size={Math.min(shieldSize, 24)} name={t.name} />
              <Text className="min-w-0 flex-1 font-uiBold text-sm leading-[18px] text-neutral-on-surface" numberOfLines={2}>
                {t.name}
              </Text>
            </View>
          ))}
        </View>
        <View className="min-w-[60px] shrink-0 items-center">{children}</View>
      </View>
    );
  }

  return (
    <View className="flex-row items-center gap-1">
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        <TeamShield shieldUrl={resolveShieldUrl(teamA.shieldUrl)} size={shieldSize} name={teamA.name} />
        <Text className="min-w-0 flex-1 font-uiBold text-sm leading-[18px] text-neutral-on-surface" numberOfLines={2}>
          {teamA.name}
        </Text>
      </View>
      <View className="min-w-[60px] shrink-0 items-center">{children}</View>
      <View className="min-w-0 flex-1 flex-row items-center justify-end gap-2">
        <Text className="min-w-0 flex-1 text-right font-uiBold text-sm leading-[18px] text-neutral-on-surface" numberOfLines={2}>
          {teamB.name}
        </Text>
        <TeamShield shieldUrl={resolveShieldUrl(teamB.shieldUrl)} size={shieldSize} name={teamB.name} />
      </View>
    </View>
  );
}
