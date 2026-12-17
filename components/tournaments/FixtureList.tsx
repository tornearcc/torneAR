import { useMemo, useState, type ReactNode } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  bracketLabel,
  formatMatchDay,
  formatMatchTime,
  formatScore,
  isMatchClosed,
  type DivisionFixtureRow,
  type FixtureRound,
} from '@/lib/tournament-helpers';
import { MatchTeamsRow } from './MatchTeamsRow';
import { ScrollTabs } from './ScrollTabs';

interface Props {
  rounds: FixtureRound[];
  initialRoundIndex: number;
  /** Fecha elegida al entrar (la que trae un aviso). Si no existe, manda initialRoundIndex. */
  initialRoundId?: string | null;
  onPressMatch: (matchId: string) => void;
  /** Equipos del usuario: su fila se resalta. */
  highlightTeamIds?: string[];
  /** Marcador de los partidos que se están jugando (etapa 4, «en vivo»). */
  live?: Record<string, LiveScore>;
  /** Acción sobre la fecha elegida (p. ej. imprimir sus planillas), arriba de los partidos. */
  roundAction?: (round: FixtureRound) => ReactNode;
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
export function FixtureList({ rounds, initialRoundIndex, initialRoundId = null, onPressMatch, highlightTeamIds = [], live = {}, roundAction }: Props) {
  // La fecha elegida a mano; sin elección, la que corresponde (initialRoundIndex).
  const [picked, setPicked] = useState<string | null>(initialRoundId);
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
      <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">
        {round.name}
      </Text>
      {roundAction?.(round)}
      {byDay.map((group) => (
        <View key={group.day}>
          <Text className="border-b border-surface-variant pb-2 font-uiBold text-xs text-neutral-on-surface-variant">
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
      className={`py-3 ${highlight ? 'rounded-lg bg-brand-primary/10 px-2' : 'border-b border-surface-variant'}`}
    >
      {caption || isLive ? (
        <Text className="mb-1.5 font-ui text-[11px] text-neutral-on-surface-variant" numberOfLines={2}>
          {isLive ? ['● En vivo', caption].filter(Boolean).join(' · ') : closed && !cancelled ? `Final · ${caption}` : caption}
        </Text>
      ) : null}
      <MatchTeamsRow
        teamA={{ name: row.team_a_name, shieldUrl: row.team_a_shield }}
        teamB={{ name: row.team_b_name, shieldUrl: row.team_b_shield }}
        shieldSize={30}
      >
        <Text
          className={`text-center font-uiBold ${cancelled ? 'text-[13px] text-danger-error' : isLive ? 'text-xl text-danger-error' : closed ? 'text-xl text-neutral-on-surface' : 'text-lg text-brand-primary'}`}
          style={{ fontVariant: ['tabular-nums'] }}
          numberOfLines={1}
        >
          {center}
        </Text>
      </MatchTeamsRow>
    </TouchableOpacity>
  );
}
