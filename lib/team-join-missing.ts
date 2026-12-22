import type { Database } from '@/types/supabase';
import type { TeamCategory, TeamFormat } from '@/lib/team-options';

/**
 * «Sumarme a un equipo»: equipos de la zona a los que les faltan jugadores.
 *
 * Embudo 10/12: la pantalla solo mostraba avisos del Mercado mientras 771
 * equipos tenían menos de 3 jugadores, así que se sumó esta lista. El 22/12
 * (P3-52, mejora 9) se vio que mandaba a la gente a equipos abandonados: 673 de
 * los 1.009 equipos activos tenían el capitán sin abrir la app hacía más de 14
 * días, y ahí se trababan los pedidos. Ahora elige la base
 * (`teams_looking_for_players`): solo equipos con capitán o subcapitán activo,
 * que no completan su formato, primero los que tienen más gente.
 *
 * Puro (sin Supabase) para poder probarlo: la consulta vive en `team-join-data`.
 */
export type TeamLookingForPlayersRow =
  Database['public']['Functions']['teams_looking_for_players']['Returns'][number];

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

export function toTeamMissingPlayers(row: TeamLookingForPlayersRow): TeamMissingPlayers {
  return {
    id: row.id,
    name: row.name,
    zone: row.zone,
    category: row.category as TeamCategory,
    preferred_format: row.preferred_format as TeamFormat,
    elo_rating: row.elo_rating,
    shieldUrl: row.shield_url ?? null,
    members: row.members,
    missing: row.missing,
  };
}
