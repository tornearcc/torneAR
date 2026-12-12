import { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { TeamShield } from '@/components/ui/TeamShield';
import { EmptyState } from '@/components/ui/EmptyState';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import {
  bracketLabel,
  formatMatchDay,
  formatMatchTime,
  formatScore,
  isMatchClosed,
  type DivisionFixtureRow,
  type FixtureRound,
} from '@/lib/tournament-helpers';
import { ScrollTabs } from './ScrollTabs';

interface Props {
  rounds: FixtureRound[];
  initialRoundIndex: number;
  onPressMatch: (matchId: string) => void;
  /** Equipos del usuario: su fila se resalta. */
  highlightTeamIds?: string[];
  /** Marcador de los partidos que se están jugando (etapa 4, «en vivo»). */
  live?: Record<string, LiveScore>;
}

export interface LiveScore {
  a: number;
  b: number;
}

function roundShortLabel(round: FixtureRound): string {
  const m = /(\d+)/.exec(round.name);
  return m ? `F${m[1]}` : round.name;
}

/** Fixture por fecha: selector de fechas deslizable y los partidos agrupados por día. */
export function FixtureList({ rounds, initialRoundIndex, onPressMatch, highlightTeamIds = [], live = {} }: Props) {
  // La fecha elegida a mano; sin elección, la que corresponde (initialRoundIndex).
  const [picked, setPicked] = useState<string | null>(null);
  const round =
    rounds.find((r) => r.roundId === picked) ?? rounds[initialRoundIndex] ?? rounds[0];

  const byDay = useMemo(() => {
    const groups: { day: string; matches: DivisionFixtureRow[] }[] = [];
    for (const m of round?.matches ?? []) {
      const day = formatMatchDay(m.scheduled_at);
      const last = groups[groups.length - 1];
      if (last && last.day === day) last.matches.push(m);
      else groups.push({ day, matches: [m] });
    }
    return groups;
  }, [round]);

  if (rounds.length === 0) {
    return (
      <EmptyState
        compact
        icon="calendar-blank-outline"
        title="TODAVÍA NO HAY FIXTURE"
        description="Cuando el organizador arme las fechas, vas a ver acá los partidos con su horario y cancha."
      />
    );
  }

  return (
    <View className="gap-4">
      <ScrollTabs
        variant="pill"
        tabs={rounds.map((r) => ({ key: r.roundId, label: roundShortLabel(r) }))}
        active={round.roundId}
        onChange={setPicked}
      />
      <Text className="font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant">
        {round.name}
      </Text>
      {byDay.map((group) => (
        <View key={group.day} className="gap-2">
          <Text className="font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant">
            {group.day}
          </Text>
          {group.matches.map((m) => (
            <FixtureMatchCard
              key={m.match_id}
              row={m}
              onPress={() => onPressMatch(m.match_id)}
              live={live[m.match_id] ?? null}
              highlight={highlightTeamIds.includes(m.team_a_id) || highlightTeamIds.includes(m.team_b_id)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function FixtureMatchCard({
  row,
  onPress,
  highlight,
  live,
}: {
  row: DivisionFixtureRow;
  onPress: () => void;
  highlight: boolean;
  live: LiveScore | null;
}) {
  const closed = isMatchClosed(row.status);
  const cancelled = row.status === 'CANCELADO';
  const isLive = row.status === 'EN_VIVO';
  const center = cancelled
    ? 'Anulado'
    : isLive
      ? `${live?.a ?? 0}-${live?.b ?? 0}`
      : closed
        ? formatScore(row)
        : formatMatchTime(row.scheduled_at);
  const group = !row.group_label
    ? null
    : row.stage_kind === 'LLAVE'
      ? bracketLabel(row.group_label === 'ORO' || row.group_label === 'PLATA' ? row.group_label : 'PRINCIPAL')
      : `Zona ${row.group_label}`;
  const caption = [row.venue_name, group].filter(Boolean).join(' · ');

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`${row.team_a_name} contra ${row.team_b_name}, ${closed ? `resultado ${center}` : `a las ${center}`}`}
      className={`rounded-2xl border bg-surface-container px-3 py-2.5 ${highlight ? 'border-brand-primary/50' : 'border-transparent'}`}
    >
      {caption || isLive ? (
        <Text className="mb-1.5 font-ui text-[11px] text-neutral-on-surface-variant" numberOfLines={1}>
          {isLive ? ['● En vivo', caption].filter(Boolean).join(' · ') : closed && !cancelled ? `Final · ${caption}` : caption}
        </Text>
      ) : null}
      <View className="flex-row items-center">
        <View className="flex-1 flex-row items-center gap-2 pr-1">
          <TeamShield shieldUrl={resolveShieldUrl(row.team_a_shield)} size={30} name={row.team_a_name} />
          <Text className="flex-1 font-uiBold text-[13px] leading-4 text-neutral-on-surface" numberOfLines={2}>
            {row.team_a_name}
          </Text>
        </View>
        <Text
          className={`w-[68px] text-center font-displayBlack ${cancelled ? 'text-[13px] text-danger-error' : isLive ? 'text-[24px] text-danger-error' : closed ? 'text-[24px] text-neutral-on-surface' : 'text-[22px] text-brand-primary'}`}
          numberOfLines={1}
        >
          {center}
        </Text>
        <View className="flex-1 flex-row items-center justify-end gap-2 pl-1">
          <Text className="flex-1 text-right font-uiBold text-[13px] leading-4 text-neutral-on-surface" numberOfLines={2}>
            {row.team_b_name}
          </Text>
          <TeamShield shieldUrl={resolveShieldUrl(row.team_b_shield)} size={30} name={row.team_b_name} />
        </View>
      </View>
    </TouchableOpacity>
  );
}
