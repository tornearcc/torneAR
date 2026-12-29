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
  /** Cuántos de cada zona, después de los que clasifican, van directo a la Copa de Plata. */
  plata_per_group: z.number().nullable().optional(),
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
  /** Máximo para el capitán. null = sin máximo. */
  max_roster: z.number().nullable().default(null),
  roster_open: z.boolean().default(true),
  result_mode: z.enum(['STAFF', 'CAPITANES']).default('STAFF'),
  checkin_required: z.boolean().default(false),
  /** Cada cuántas amarillas se cumple una fecha. null = apagado. */
  yellow_limit: z.number().nullable().default(5),
  red_suspension: z.number().default(1),
  double_yellow_suspension: z.number().default(1),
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
  /** Color del panel web del organizador (#rrggbb). La app no lo usa. */
  accent_color: z.string().nullable().default(null),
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

/** Lo que la ficha del partido le habilita a quien la mira (etapa 3). */
export const matchControlSchema = z.object({
  result_mode: z.enum(['STAFF', 'CAPITANES']),
  checkin_required: z.boolean(),
  my_captain_side: z.enum(['A', 'B']).nullable(),
  my_checkin_side: z.enum(['A', 'B']).nullable(),
  proposal_count: z.number(),
  my_proposal: z.boolean(),
  checkins: z.array(z.enum(['A', 'B'])),
});
export type MatchControl = z.infer<typeof matchControlSchema>;
export const NO_MATCH_CONTROL: MatchControl = {
  result_mode: 'STAFF',
  checkin_required: false,
  my_captain_side: null,
  my_checkin_side: null,
  proposal_count: 0,
  my_proposal: false,
  checkins: [],
};

export const tournamentMatchDetailSchema = z.object({
  control: matchControlSchema.optional(),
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
    penalties_a: z.number().nullable().optional(),
    penalties_b: z.number().nullable().optional(),
    stage_kind: z.enum(STAGE_KINDS).nullable().optional(),
    round_name: z.string().nullable().optional(),
    tournament_name: z.string().nullable().optional(),
    tournament_shield: z.string().nullable().optional(),
    division_name: z.string().nullable().optional(),
  }),
  teams: z.array(tournamentMatchTeamSchema),
  events: z.array(tournamentMatchEventSchema).nullable().transform((v) => v ?? []),
  can_load: z.boolean(),
});

// ── Llave ────────────────────────────────────────────────────────────────

export const BRACKET_NAMES = ['PRINCIPAL', 'ORO', 'PLATA'] as const;

const bracketTeamSchema = z.object({
  id: z.string(),
  name: z.string(),
  shield_url: z.string().nullable(),
  label: z.string().nullable(),
});

export const bracketSlotSchema = z.object({
  slot: z.number(),
  match_id: z.string().nullable(),
  status: z.string().nullable(),
  scheduled_at: z.string().nullable(),
  team_a: bracketTeamSchema.nullable(),
  team_b: bracketTeamSchema.nullable(),
  goals_a: z.number().nullable(),
  goals_b: z.number().nullable(),
  penalties_a: z.number().nullable(),
  penalties_b: z.number().nullable(),
  winner: z.enum(['A', 'B']).nullable(),
});

export const bracketRoundSchema = z.object({
  number: z.number(),
  name: z.string(),
  is_third_place: z.boolean(),
  slots: z.array(bracketSlotSchema).nullable().transform((v) => v ?? []),
});

export const divisionBracketSchema = z
  .object({
    stage_id: z.string(),
    /** La tabla cambió después de armar la llave. */
    table_changed: z.boolean().optional(),
    third_place: z.boolean(),
    split_after_round: z.number().nullable(),
    brackets: z.array(
      z.object({
        bracket: z.enum(BRACKET_NAMES),
        champion: z.object({ team_id: z.string(), name: z.string(), shield_url: z.string().nullable() }).nullable(),
        rounds: z.array(bracketRoundSchema).nullable().transform((v) => v ?? []),
      })
    ),
  })
  .nullable();

/** Lo que falta antes de terminar un torneo. */
export const closeCheckSchema = z.object({ pending_matches: z.number(), brackets_missing: z.number(), undefined_ties: z.number() });
export type CloseCheck = z.infer<typeof closeCheckSchema>;

const proposalSlotSchema = z.object({ team_id: z.string(), team_name: z.string(), label: z.string() }).nullable();

export const bracketProposalSchema = z.object({
  size: z.number(),
  slots: z.array(proposalSlotSchema),
  plata: z.array(proposalSlotSchema).optional(),
  third_place: z.boolean(),
  split: z.boolean(),
  split_after_round: z.number(),
});

export type DivisionBracket = NonNullable<z.infer<typeof divisionBracketSchema>>;
export type BracketRound = z.infer<typeof bracketRoundSchema>;
export type BracketSlot = z.infer<typeof bracketSlotSchema>;
export type BracketProposal = z.infer<typeof bracketProposalSchema>;
export type BracketProposalSlot = z.infer<typeof proposalSlotSchema>;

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

/** Una carga de capitán (get_match_proposals). */
export const matchProposalSchema = z.object({
  team_id: z.string(),
  team_name: z.string(),
  submitted_by_name: z.string().nullable(),
  goals_a: z.number(),
  goals_b: z.number(),
  wo: z.enum(['A', 'B']).nullable(),
  penalties_a: z.number().nullable(),
  penalties_b: z.number().nullable(),
  events: z.array(
    z.object({
      player_id: z.string(),
      player_name: z.string(),
      kind: z.enum(['JUGO', 'GOL', 'AMARILLA', 'ROJA', 'MVP']),
      quantity: z.number(),
    })
  ),
  created_at: z.string(),
});
export type MatchProposal = z.infer<typeof matchProposalSchema>;
export type TournamentStage = z.infer<typeof tournamentStageSchema>;
export type TournamentMatchDetail = z.infer<typeof tournamentMatchDetailSchema>;
export type TournamentMatchTeam = z.infer<typeof tournamentMatchTeamSchema>;
export type TournamentMatchPlayer = z.infer<typeof tournamentMatchPlayerSchema>;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];
export type StaffRole = (typeof STAFF_ROLES)[number];

// ── Etapa 4: ficha del equipo en el torneo y reclamos ──────────────────────
export const tournamentEntryPlayerSchema = z.object({
  player_id: z.string(),
  display_name: z.string(),
  shirt_number: z.number().nullable(),
  linked: z.boolean(),
  username: z.string().nullable(),
  goals: z.number(),
  mvps: z.number(),
});

export const tournamentPlayerClaimSchema = z.object({
  claim_id: z.string(),
  player_id: z.string(),
  player_name: z.string(),
  profile_id: z.string(),
  username: z.string().nullable(),
  full_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  created_at: z.string(),
});

export const tournamentEntryDetailSchema = z.object({
  entry_id: z.string(),
  tournament_id: z.string(),
  division_id: z.string(),
  group_label: z.string().nullable(),
  status: z.string(),
  team: z.object({ id: z.string(), name: z.string(), shield_url: z.string().nullable(), tournament_only: z.boolean() }),
  claim_code: z.string().nullable(),
  can_manage: z.boolean(),
  can_edit_roster: z.boolean().default(false),
  roster_open: z.boolean().default(true),
  is_member: z.boolean(),
  my_player_id: z.string().nullable(),
  my_pending_player_id: z.string().nullable(),
  players: z.array(tournamentEntryPlayerSchema),
  /** Dados de baja: conservan sus goles. */
  left_players: z.array(z.object({ player_id: z.string(), display_name: z.string(), goals: z.number() })).default([]),
  claims: z.array(tournamentPlayerClaimSchema),
});
export type TournamentEntryDetail = z.infer<typeof tournamentEntryDetailSchema>;
export type TournamentPlayerClaim = z.infer<typeof tournamentPlayerClaimSchema>;

export const rosterPlayerSchema = z.object({
  player_id: z.string(),
  display_name: z.string(),
  shirt_number: z.number().nullable(),
  profile_id: z.string().nullable(),
  left: z.boolean(),
  has_history: z.boolean(),
  has_document: z.boolean(),
  /** Solo le llega al staff; al capitán, siempre null. */
  document: z.string().nullable(),
  goals: z.number(),
});
export type RosterPlayer = z.infer<typeof rosterPlayerSchema>;

/** Plantel para editar (`get_entry_roster`). CERRADO: es el capitán, pero ahora solo mira. */
export const entryRosterSchema = z.object({
  access: z.enum(['STAFF', 'CAPITAN', 'CERRADO']),
  team_name: z.string(),
  roster_open: z.boolean(),
  min_roster: z.number().nullable(),
  max_roster: z.number().nullable(),
  uses_documents: z.boolean(),
  players: z.array(rosterPlayerSchema),
  members: z.array(z.object({ profile_id: z.string(), name: z.string(), username: z.string().nullable() })),
});
export type EntryRoster = z.infer<typeof entryRosterSchema>;

export const teamByClaimCodeSchema = z.object({
  team: z.object({ id: z.string(), name: z.string(), shield_url: z.string().nullable() }),
  tournaments: z.array(z.object({ id: z.string(), name: z.string(), shield_url: z.string().nullable(), division: z.string() })),
  players: z.array(z.object({ player_id: z.string(), display_name: z.string(), shirt_number: z.number().nullable() })),
});
export type TeamByClaimCode = z.infer<typeof teamByClaimCodeSchema>;

/** Código con el que ya se reclamó un equipo (`get_used_claim_code`). null: nunca se usó. */
export const usedClaimCodeSchema = z
  .object({ team_id: z.string(), team_name: z.string(), is_member: z.boolean() })
  .nullable();
export type UsedClaimCode = NonNullable<z.infer<typeof usedClaimCodeSchema>>;

/** Planilla de un partido (`get_match_sheets`). Trae DNI: solo la recibe el staff del torneo. */
export const matchSheetSchema = z.object({
  match_id: z.string(),
  tournament_name: z.string(),
  division_name: z.string(),
  round_number: z.number(),
  round_name: z.string(),
  stage_kind: z.enum(STAGE_KINDS),
  group_a: z.string().nullable(),
  group_b: z.string().nullable(),
  scheduled_at: z.string().nullable(),
  venue_name: z.string().nullable(),
  teams: z.array(
    z.object({
      side: z.enum(['A', 'B']),
      name: z.string(),
      players: z.array(
        z.object({
          name: z.string(),
          shirt_number: z.number().nullable(),
          document: z.string().nullable(),
          suspended: z.boolean(),
        })
      ),
    })
  ),
});
export type MatchSheet = z.infer<typeof matchSheetSchema>;
