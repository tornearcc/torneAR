import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

import { Logger } from '@/lib/logger';
import { fetchTeamPulse, trendOf, type TeamPulse, type Trend } from '@/lib/team-pulse';
import type { FormResult } from '@/components/team-stats/types';
import type { RankingTeamEntry } from './types';

interface Props {
  entries: RankingTeamEntry[];
  activeTeamId: string | null;
  /** Nombre del equipo activo, para cuando no aparece en esta tabla. */
  activeTeamName: string | null;
  onPress: (teamId: string) => void;
}

const NEUTRAL = { box: 'border-surface-variant bg-surface-low', text: 'text-neutral-on-surface' };
const TREND: Record<Trend, { box: string; text: string }> = {
  up: { box: 'border-brand-primary/35 bg-brand-primary/10', text: 'text-brand-primary' },
  same: { box: 'border-warning-tertiary/35 bg-warning-tertiary/10', text: 'text-warning-tertiary' },
  down: { box: 'border-danger-error/35 bg-danger-error/10', text: 'text-danger-error' },
};

const RESULT: Record<FormResult, { box: string; text: string; label: string }> = {
  V: { box: 'bg-brand-primary', text: 'text-[#003914]', label: 'victoria' },
  E: { box: 'bg-warning-tertiary', text: 'text-[#412D00]', label: 'empate' },
  D: { box: 'bg-danger-error', text: 'text-[#690005]', label: 'derrota' },
};

function deltaLabel(delta: number): string {
  if (delta === 0) return 'Sin cambios hoy';
  return `${delta > 0 ? '▲ +' : '▼ −'}${Math.abs(delta)} hoy`;
}

/**
 * Ranking › tu puesto primero (rediseño de Juani, 14/12): puesto, rating,
 * últimos 5 resultados y cuánto cambió el rating hoy. El color sigue a ese
 * cambio: verde si subiste, amarillo si quedaste igual, rojo si bajaste. Con la
 * tabla filtrada, el puesto es el de esa tabla.
 */
export function MyPositionCard({ entries, activeTeamId, activeTeamName, onPress }: Props) {
  const mine = entries.find((e) => e.teamId === activeTeamId) ?? entries.find((e) => e.isMyTeam);
  const teamId = mine?.teamId ?? null;
  const [loaded, setLoaded] = useState<{ teamId: string; pulse: TeamPulse } | null>(null);

  // `entries` cambia en cada recarga del ranking: así también se refresca esto.
  useEffect(() => {
    if (!teamId) return;
    let cancelled = false;
    fetchTeamPulse(teamId)
      .then((pulse) => {
        if (!cancelled) setLoaded({ teamId, pulse });
      })
      .catch((error: unknown) => Logger.warn('No se pudo cargar cómo viene el equipo', { scope: 'ranking.teamPulse', teamId, error }));
    return () => {
      cancelled = true;
    };
  }, [teamId, entries]);

  if (!activeTeamName) return null;

  if (!mine) {
    return (
      <View className={`mb-4 rounded-lg border p-4 ${NEUTRAL.box}`}>
        <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={1}>{activeTeamName}</Text>
        <Text className="font-ui mt-1 text-[13px] text-neutral-on-surface-variant">
          Todavía no aparece en esta tabla: jugá tu primer partido por el ranking.
        </Text>
      </View>
    );
  }

  const pulse = loaded?.teamId === mine.teamId ? loaded.pulse : null;
  const colors = pulse ? TREND[trendOf(pulse.todayDelta)] : NEUTRAL;

  return (
    <TouchableOpacity onPress={() => onPress(mine.teamId)} activeOpacity={0.85} accessibilityRole="button" className={`mb-4 rounded-lg border p-4 ${colors.box}`}>
      <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={1}>{mine.teamName}</Text>

      <View className="mt-1 flex-row flex-wrap items-end justify-between gap-x-3">
        <View className="shrink flex-row items-baseline gap-1.5">
          <Text className={`font-displayBlack text-[44px] leading-[48px] ${colors.text}`} style={{ fontVariant: ['tabular-nums'] }}>{mine.rankPosition}</Text>
          <Text className="font-ui text-sm text-neutral-on-surface-variant">{`de ${entries.length}`}</Text>
        </View>
        <View className="items-end pb-1.5">
          <Text className="font-uiBold text-[15px] text-neutral-on-surface">{`Rating ${mine.eloRating}`}</Text>
          {pulse ? <Text className={`font-uiBold mt-0.5 text-[13px] ${colors.text}`}>{deltaLabel(pulse.todayDelta)}</Text> : null}
        </View>
      </View>

      <View className="mt-2 flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-surface-variant pt-3">
        <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
          {`${mine.matchesPlayed} PJ · ${mine.seasonWins}V ${mine.seasonDraws}E ${mine.seasonLosses}D`}
        </Text>
        {pulse && pulse.form.length > 0 ? (
          <View className="flex-row gap-1" accessible accessibilityLabel={`Últimos resultados: ${pulse.form.map((r) => RESULT[r].label).join(', ')}`}>
            {pulse.form.map((r, i) => (
              <View key={i} className={`h-6 w-6 items-center justify-center rounded ${RESULT[r].box}`}>
                <Text allowFontScaling={false} className={`font-uiBold text-xs ${RESULT[r].text}`}>{r}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}
