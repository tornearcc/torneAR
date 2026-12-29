import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { bracketLabel, CUP_COLOR, cupForPosition, positionRange, tableTies } from '@/lib/tournament-helpers';
import type { StandingRow } from './types';

interface Props {
  rows: StandingRow[];
  highlightTeamIds?: string[];
  /** Cuántos clasifican a la fase siguiente (raya verde a la izquierda). */
  qualifyCount?: number | null;
  /** Cuántos de los que siguen van directo a la Copa de Plata (rayas dorada y plateada). */
  plataCount?: number | null;
}

const MIN_COL = 36;
const ROW_H = 44;
const FIXED_W = 156;
// Pts primero: en 360 dp es la que tiene que verse sin deslizar.
const COLUMNS: { key: keyof StandingRow; label: string; a11y: string }[] = [
  { key: 'points', label: 'Pts', a11y: 'puntos' },
  { key: 'played', label: 'PJ', a11y: 'jugados' },
  { key: 'won', label: 'G', a11y: 'ganados' },
  { key: 'drawn', label: 'E', a11y: 'empatados' },
  { key: 'lost', label: 'P', a11y: 'perdidos' },
  { key: 'goals_for', label: 'GF', a11y: 'goles a favor' },
  { key: 'goals_against', label: 'GC', a11y: 'goles en contra' },
  { key: 'goal_diff', label: 'DG', a11y: 'diferencia de gol' },
];

function fmt(key: keyof StandingRow, value: StandingRow[keyof StandingRow]): string {
  if (key === 'goal_diff' && typeof value === 'number' && value > 0) return `+${value}`;
  return String(value ?? 0);
}

/**
 * Tabla de posiciones de una zona. En 360 dp no entran 8 columnas al lado del
 * nombre: la columna del equipo queda fija y los números se deslizan. En tablet
 * las columnas se estiran hasta ocupar todo el ancho.
 */
export function StandingsTable({ rows, highlightTeamIds = [], qualifyCount, plataCount }: Props) {
  const [width, setWidth] = useState(0);
  // Si las 8 columnas entran con aire, el equipo se lleva hasta el 40 % y el resto se reparte parejo.
  const fits = width >= FIXED_W + MIN_COL * COLUMNS.length;
  const fixedWidth = fits ? Math.max(FIXED_W, Math.min(Math.floor(width * 0.4), width - MIN_COL * COLUMNS.length)) : FIXED_W;
  const col = fits ? (width - fixedWidth) / COLUMNS.length : MIN_COL;

  const rowBg = (row: StandingRow) =>
    highlightTeamIds.includes(row.team_id) ? 'bg-brand-primary/10' : '';
  const openTies = tableTies(rows).filter((t) => !t.resolved);
  const isTied = (row: StandingRow) => openTies.some((t) => t.teams.some((x) => x.team_id === row.team_id));
  const cupOf = (row: StandingRow) => cupForPosition(row.position, qualifyCount ?? null, plataCount ?? null);
  const qualifies = (row: StandingRow) => !!qualifyCount && row.position <= qualifyCount;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View className="flex-row overflow-hidden">
        <View style={{ width: fixedWidth }}>
          <View className="h-8 justify-center px-3">
            <Text className="font-uiBold text-xs text-neutral-on-surface-variant">Equipo</Text>
          </View>
          {rows.map((row) => (
            <View
              key={row.team_id}
              className={`flex-row items-center gap-2 border-t border-surface-variant pr-2 ${rowBg(row)}`}
              style={{ height: ROW_H }}
              accessible
              accessibilityLabel={`${row.position}. ${row.team_name}, ${row.points} puntos, ${row.played} jugados${cupOf(row) ? `, ${bracketLabel(cupOf(row)!)}` : ''}${isTied(row) ? ', empate sin definir' : ''}`}
            >
              <View
                className={`h-full w-[3px] ${qualifies(row) ? 'bg-brand-primary' : 'bg-transparent'}`}
                style={cupOf(row) ? { backgroundColor: CUP_COLOR[cupOf(row)!] } : undefined}
              />
              <Text className={`w-5 text-center font-uiBold text-[12px] ${isTied(row) ? 'text-warning-tertiary' : 'text-neutral-on-surface-variant'}`}>{row.position}</Text>
              <TeamShield shieldUrl={resolveShieldUrl(row.shield_url)} size={24} name={row.team_name} />
              <Text className="flex-1 font-uiBold text-[13px] leading-4 text-neutral-on-surface" numberOfLines={2}>
                {row.team_name}
              </Text>
            </View>
          ))}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} bounces={false}>
          <View>
            <View className="h-8 flex-row items-center">
              {COLUMNS.map((c) => (
                <Text
                  key={c.key}
                  className="text-center font-uiBold text-xs text-neutral-on-surface-variant"
                  style={{ width: col }}
                  accessibilityLabel={c.a11y}
                >
                  {c.label}
                </Text>
              ))}
            </View>
            {rows.map((row) => (
              <View
                key={row.team_id}
                className={`flex-row items-center border-t border-surface-variant ${rowBg(row)}`}
                style={{ height: ROW_H }}
                importantForAccessibility="no-hide-descendants"
              >
                {COLUMNS.map((c) => (
                  <Text
                    key={c.key}
                    className={`text-center text-[13px] ${
                      c.key === 'points' ? 'font-uiBold text-brand-primary' : 'font-ui text-neutral-on-surface'
                    }`}
                    style={{ width: col, fontVariant: ['tabular-nums'] }}
                  >
                    {fmt(c.key, row[c.key])}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      {qualifyCount && plataCount ? (
        <View className="mt-2 flex-row flex-wrap gap-x-4 gap-y-1 px-1">
          {(['ORO', 'PLATA'] as const).map((cup) => (
            <View key={cup} className="flex-row items-center gap-2">
              <View className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: CUP_COLOR[cup] }} />
              <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
                {`${bracketLabel(cup)}: ${(cup === 'ORO' ? positionRange(1, qualifyCount) : positionRange(qualifyCount + 1, plataCount)).toLowerCase()}`}
              </Text>
            </View>
          ))}
        </View>
      ) : qualifyCount ? (
        <View className="mt-2 flex-row items-center gap-2 px-1">
          <View className="h-2.5 w-2.5 rounded-sm bg-brand-primary" />
          <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
            Clasifican los {qualifyCount} primeros
          </Text>
        </View>
      ) : null}
      {openTies.map((t) => (
        <Text key={t.from} className="mt-2 px-1 font-ui text-[12px] text-warning-tertiary">
          {`Empate sin definir: ${t.teams.map((x) => x.team_name).join(', ')} son iguales en todo. El orden lo decide el organizador.`}
        </Text>
      ))}
    </View>
  );
}
