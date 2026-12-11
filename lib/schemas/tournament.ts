import * as z from 'zod';

/**
 * Forma del JSON de `get_tournament` y `get_tournament_match`
 * (migración `20261211165000_torneos_lecturas.sql`). Las dos RPC devuelven
 * `jsonb`, que supabase-js tipa como `Json`: estos schemas lo vuelven un tipo
 * real y rechazan una forma rota en vez de dejarla llegar a la UI.
 */

export const TOURNAMENT_STATUSES = ['BORRADOR', 'INSCRIPCION', 'EN_CURSO', 'FINALIZADO', 'CANCELADO'] as const;
export const STAFF_ROLES = ['ORGANIZADOR', 'ADMINISTRADOR', 'ARBITRO'] as const;
export const STAGE_KINDS = ['LIGA', 'LLAVE'] as const;
export const TIEBREAKERS = ['DG', 'GF', 'ENTRE_ELLOS', 'FAIR_PLAY', 'SORTEO'] as const;

export const tournamentVenueSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string().nullable().optional(),
});

export const tournamentSponsorSchema = z.object({
  name: z.string(),
  url: z.string().nullable().optional(),
});

export const tournamentStageSchema = z.object({
  id: z.string(),
  kind: z.enum(STAGE_KINDS),
  name: z.string(),
  position: z.number(),
  legs: z.number(),
  group_count: z.number(),
  qualify_per_group: z.number().nullable(),
});

export const tournamentDivisionSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  format: z.string(),
  points_win: z.number(),
  points_draw: z.number(),
  points_loss: z.number(),
  tiebreakers: z.array(z.string()),
  counts_for_ranking: z.boolean(),
  min_roster: z.number().nullable(),
  team_count: z.number(),
  stages: z.array(tournamentStageSchema),
});

export const tournamentInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  zone: z.string(),
  status: z.enum(TOURNAMENT_STATUSES),
  description: z.string().nullable(),
  rules_text: z.string().nullable(),
  prizes: z.string().nullable(),
  contact: z.string().nullable(),
  instagram: z.string().nullable(),
  shield_url: z.string().nullable(),
  owner_name: z.string().nullable(),
  is_demo: z.boolean(),
  join_code: z.string().nullable().optional(),
  venues: z.array(tournamentVenueSchema).nullable().transform((v) => v ?? []),
  sponsors: z.array(tournamentSponsorSchema).nullable().transform((v) => v ?? []),
});

export const tournamentDetailSchema = z.object({
  tournament: tournamentInfoSchema,
  divisions: z.array(tournamentDivisionSchema).nullable().transform((v) => v ?? []),
  my_role: z.enum(STAFF_ROLES).nullable(),
  my_team_ids: z.array(z.string()).nullable().transform((v) => v ?? []),
});

export const tournamentMatchPlayerSchema = z.object({
  player_id: z.string(),
  profile_id: z.string().nullable(),
  display_name: z.string(),
  shirt_number: z.number().nullable(),
});

export const tournamentMatchTeamSchema = z.object({
  team_id: z.string(),
  side: z.enum(['A', 'B']),
  name: z.string(),
  shield_url: z.string().nullable(),
  players: z.array(tournamentMatchPlayerSchema).nullable().transform((v) => v ?? []),
});

export const tournamentMatchEventSchema = z.object({
  player_id: z.string(),
  team_id: z.string(),
  kind: z.enum(['JUGO', 'GOL', 'AMARILLA', 'ROJA', 'MVP']),
  quantity: z.number(),
});

export const tournamentMatchDetailSchema = z.object({
  match: z.object({
    id: z.string(),
    tournament_id: z.string(),
    division_id: z.string(),
    status: z.string(),
    match_type: z.string(),
    scheduled_at: z.string().nullable(),
    venue_id: z.string().nullable(),
    venue_name: z.string().nullable(),
    goals_a: z.number().nullable(),
    goals_b: z.number().nullable(),
  }),
  teams: z.array(tournamentMatchTeamSchema),
  events: z.array(tournamentMatchEventSchema).nullable().transform((v) => v ?? []),
  can_load: z.boolean(),
});

/** Lo que devuelve `find_tournament_by_code` (anotarse con código). */
export const tournamentByCodeSchema = z.object({
  id: z.string(),
  name: z.string(),
  shield_url: z.string().nullable(),
  zone: z.string().nullable(),
  status: z.string(),
  owner_name: z.string().nullable(),
  divisions: z.array(
    z.object({ id: z.string(), name: z.string(), category: z.string(), format: z.string(), min_roster: z.number().nullable() })
  ),
});

export type TournamentByCode = z.infer<typeof tournamentByCodeSchema>;
export type TournamentDetail = z.infer<typeof tournamentDetailSchema>;
export type TournamentInfo = z.infer<typeof tournamentInfoSchema>;
export type TournamentDivision = z.infer<typeof tournamentDivisionSchema>;
export type TournamentStage = z.infer<typeof tournamentStageSchema>;
export type TournamentMatchDetail = z.infer<typeof tournamentMatchDetailSchema>;
export type TournamentMatchTeam = z.infer<typeof tournamentMatchTeamSchema>;
export type TournamentMatchPlayer = z.infer<typeof tournamentMatchPlayerSchema>;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];
export type StaffRole = (typeof STAFF_ROLES)[number];
