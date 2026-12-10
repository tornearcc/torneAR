import type { TeamCategory, TeamFormat } from '@/lib/team-options';

/**
 * Embudo 10/12: «Sumarme a un equipo» solo mostraba avisos del Mercado (5 en todo
 * el país) mientras 771 equipos tenían menos de 3 jugadores. Esto elige, de los
 * equipos de la zona, los que todavía no completan su formato.
 *
 * Puro (sin Supabase) para poder probarlo: la consulta vive en `team-join-data`.
 */
const PLAYERS_ON_FIELD: Record<string, number> = {
  FUTBOL_5: 5, FUTBOL_6: 6, FUTBOL_7: 7, FUTBOL_8: 8, FUTBOL_9: 9, FUTBOL_11: 11,
};

export interface TeamRowForJoin {
  id: string;
  name: string;
  zone: string;
  category: string;
  preferred_format: string;
  elo_rating: number;
  shield_url: string | null;
  created_at: string;
}

export interface TeamMissingPlayers {
  id: string;
  name: string;
  zone: string;
  category: TeamCategory;
  preferred_format: TeamFormat;
  elo_rating: number;
  /** Path del bucket tal como viene; `team-join-data` lo resuelve a URL. */
  shieldUrl: string | null;
  members: number;
  missing: number;
}

export function pickTeamsMissingPlayers(
  teams: TeamRowForJoin[],
  memberRows: { team_id: string; profile_id: string }[],
  myProfileId: string,
  limit: number,
): TeamMissingPlayers[] {
  const count = new Map<string, number>();
  const mine = new Set<string>();
  for (const m of memberRows) {
    count.set(m.team_id, (count.get(m.team_id) ?? 0) + 1);
    if (m.profile_id === myProfileId) mine.add(m.team_id);
  }
  return teams
    .filter((t) => !mine.has(t.id))
    .map((t) => {
      const members = count.get(t.id) ?? 0;
      const full = PLAYERS_ON_FIELD[t.preferred_format] ?? 5;
      return { t, members, missing: Math.max(full - members, 0) };
    })
    .filter((x) => x.missing > 0)
    .sort((a, b) => b.members - a.members || b.t.created_at.localeCompare(a.t.created_at))
    .slice(0, limit)
    .map(({ t, members, missing }) => ({
      id: t.id,
      name: t.name,
      zone: t.zone,
      category: t.category as TeamCategory,
      preferred_format: t.preferred_format as TeamFormat,
      elo_rating: t.elo_rating,
      shieldUrl: t.shield_url,
      members,
      missing,
    }));
}
