import { Text, View } from 'react-native';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatsRanking, type StatsRankingRow } from './StatsRanking';
import type { ScorerRow, StatRow } from './types';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Goles en contra por partido: «0», «1,5». */
const perMatch = (total: number, played: number) => (Math.round((total / played) * 10) / 10).toString().replace('.', ',');

interface Section {
  key: string;
  title: string;
  hint: string;
  rows: StatsRankingRow[];
}

function buildSections(stats: StatRow[], scorers: ScorerRow[]): Section[] {
  const of = (kind: string) => stats.filter((s) => s.kind === kind);
  return [
    {
      key: 'valla',
      title: 'Valla menos vencida',
      hint: 'Goles en contra por partido. Los WO no cuentan.',
      rows: of('VALLA').map((s) => {
        const avg = perMatch(s.total, s.played);
        return {
          key: s.team_id,
          position: s.position,
          name: s.team_name,
          detail: `${count(s.total, 'gol', 'goles')} en ${count(s.played, 'partido', 'partidos')}`,
          value: avg,
          valueLabel: `${avg} por partido`,
          shieldUrl: s.shield_url ?? null,
        };
      }),
    },
    {
      key: 'figuras',
      title: 'Figuras',
      hint: 'Veces elegido figura del partido.',
      rows: of('FIGURA').map((s) => ({
        key: s.player_id,
        position: s.position,
        name: s.player_name,
        detail: s.team_name,
        value: String(s.total),
        valueLabel: count(s.total, 'vez figura', 'veces figura'),
      })),
    },
    {
      key: 'goleadores',
      title: 'Goleadores',
      hint: 'Goles cargados por jugador.',
      rows: scorers.map((s) => ({
        key: s.player_id,
        position: s.position,
        name: s.display_name,
        detail: s.team_name,
        value: String(s.goals),
        valueLabel: count(s.goals, 'gol', 'goles'),
      })),
    },
    {
      key: 'fair-play',
      title: 'Fair play',
      hint: 'Amarilla 1 punto, roja 3. Gana el que menos suma.',
      rows: of('FAIR_PLAY').map((s) => ({
        key: s.team_id,
        position: s.position,
        name: s.team_name,
        detail: count(s.played, 'partido', 'partidos'),
        value: String(s.total),
        valueLabel: count(s.total, 'punto', 'puntos'),
        shieldUrl: s.shield_url ?? null,
      })),
    },
  ].filter((section) => section.rows.length > 0);
}

/** Pestaña «Estadísticas» de la división: cada bloque aparece solo si tiene datos (P3-20). */
export function DivisionStats({ stats, scorers }: { stats: StatRow[]; scorers: ScorerRow[] }) {
  const sections = buildSections(stats, scorers);
  if (sections.length === 0) {
    return (
      <EmptyState
        compact
        icon="chart-bar"
        title="TODAVÍA NO HAY ESTADÍSTICAS"
        description="Se arman solas cuando el organizador carga los resultados."
      />
    );
  }
  return (
    <View className="gap-6">
      {sections.map((s) => (
        <View key={s.key} className="gap-2">
          <View>
            <Text className="font-uiBold text-base text-neutral-on-surface" accessibilityRole="header">
              {s.title}
            </Text>
            <Text className="font-ui text-xs text-neutral-on-surface-variant">{s.hint}</Text>
          </View>
          <StatsRanking rows={s.rows} />
        </View>
      ))}
    </View>
  );
}
