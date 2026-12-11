import { ScrollView, Text, View } from 'react-native';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import type { StandingRow } from './types';

interface Props {
  rows: StandingRow[];
  highlightTeamIds?: string[];
  /** Cuántos clasifican a la fase siguiente (raya verde a la izquierda). */
  qualifyCount?: number | null;
}

const COL = 36;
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
 * nombre: la columna del equipo queda fija y los números se deslizan.
 */
export function StandingsTable({ rows, highlightTeamIds = [], qualifyCount }: Props) {
  const rowBg = (row: StandingRow) =>
    highlightTeamIds.includes(row.team_id) ? 'bg-brand-primary/10' : '';
  const qualifies = (row: StandingRow) => !!qualifyCount && row.position <= qualifyCount;

  return (
    <View>
      <View className="flex-row overflow-hidden rounded-2xl bg-surface-container">
        <View style={{ width: FIXED_W }}>
          <View className="h-8 justify-center px-3">
            <Text className="font-ui text-[11px] text-neutral-on-surface-variant">Equipo</Text>
          </View>
          {rows.map((row) => (
            <View
              key={row.team_id}
              className={`flex-row items-center gap-2 border-t border-neutral-outline/10 pr-2 ${rowBg(row)}`}
              style={{ height: ROW_H }}
              accessible
              accessibilityLabel={`${row.position}. ${row.team_name}, ${row.points} puntos, ${row.played} jugados`}
            >
              <View className={`h-full w-[3px] ${qualifies(row) ? 'bg-brand-primary' : 'bg-transparent'}`} />
              <Text className="w-5 text-center font-uiBold text-[12px] text-neutral-on-surface-variant">{row.position}</Text>
              <TeamShield shieldUrl={resolveShieldUrl(row.shield_url)} size={24} name={row.team_name} />
              <Text className="flex-1 font-uiBold text-[12px] leading-[14px] text-neutral-on-surface" numberOfLines={2}>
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
                  className="text-center font-ui text-[11px] text-neutral-on-surface-variant"
                  style={{ width: COL }}
                  accessibilityLabel={c.a11y}
                >
                  {c.label}
                </Text>
              ))}
            </View>
            {rows.map((row) => (
              <View
                key={row.team_id}
                className={`flex-row items-center border-t border-neutral-outline/10 ${rowBg(row)}`}
                style={{ height: ROW_H }}
                importantForAccessibility="no-hide-descendants"
              >
                {COLUMNS.map((c) => (
                  <Text
                    key={c.key}
                    className={`text-center text-[13px] ${
                      c.key === 'points' ? 'font-uiBlack text-brand-primary' : 'font-ui text-neutral-on-surface'
                    }`}
                    style={{ width: COL }}
                  >
                    {fmt(c.key, row[c.key])}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
      {qualifyCount ? (
        <View className="mt-2 flex-row items-center gap-2 px-1">
          <View className="h-2.5 w-2.5 rounded-sm bg-brand-primary" />
          <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
            Clasifican los {qualifyCount} primeros
          </Text>
        </View>
      ) : null}
    </View>
  );
}
