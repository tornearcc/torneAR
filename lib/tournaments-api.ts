import { supabase } from '@/lib/supabase';
import { Logger } from '@/lib/logger';
import { getTournamentErrorMessage } from '@/lib/tournament-helpers';
import {
  tournamentDetailSchema,
  tournamentMatchDetailSchema,
  tournamentByCodeSchema,
  divisionBracketSchema,
  bracketProposalSchema,
  type BracketProposal,
  type DivisionBracket,
  type TournamentByCode,
  type TournamentDetail,
  type TournamentMatchDetail,
} from '@/lib/schemas/tournament';
import type { TournamentEventInput } from '@/lib/tournament-helpers';
import type { Database, Json } from '@/types/supabase';

/**
 * Capa de datos del módulo de torneos: una función por RPC de las
 * migraciones 20261211160000–166000. Todas devuelven `{ data, error }` con el
 * error ya traducido para mostrar (`getTournamentErrorMessage`): la pantalla
 * solo decide si lo muestra en un `useCustomAlert`.
 */

type Fns = Database['public']['Functions'];
type Enums = Database['public']['Enums'];

export type TournamentResult<T> = { data: T; error: null } | { data: null; error: string };

export type DivisionStandingRow = Fns['get_division_standings']['Returns'][number];
export type DivisionScorerRow = Fns['get_division_scorers']['Returns'][number];
export type DivisionEntryRow = Fns['get_division_entries']['Returns'][number];
export type EntryPlayerRow = Fns['get_entry_players']['Returns'][number];
export type TournamentListRow = Fns['list_tournaments']['Returns'][number];
export type MyTournamentRow = Fns['get_my_tournaments']['Returns'][number];
export type TournamentInviteRow = Fns['get_my_tournament_invites']['Returns'][number];
export type TeamTournamentRow = Fns['get_team_tournaments']['Returns'][number];
export type { DivisionFixtureRow } from '@/lib/tournament-helpers';

export type DivisionTemplate = 'LIGA' | 'LIGA_PLAYOFFS' | 'ZONAS_LLAVE' | 'ELIMINACION' | 'ORO_PLATA';

export interface DivisionInput {
  id?: string;
  name: string;
  category: Enums['team_category'];
  format: Enums['team_format'];
  points_win?: number;
  points_draw?: number;
  points_loss?: number;
  tiebreakers?: string[];
  counts_for_ranking?: boolean;
  min_roster?: number | null;
}

/** Campos que acepta `update_tournament` (cualquier otro levanta INVALID_FIELD). */
export interface TournamentPatch {
  name?: string;
  shield_url?: string | null;
  description?: string | null;
  rules_text?: string | null;
  prizes?: string | null;
  contact?: string | null;
  instagram?: string | null;
  venue_ids?: string[];
  sponsors?: { name: string; url?: string | null }[];
}

export interface FixtureOptions {
  legs: 1 | 2;
  start_date: string;
  weekdays: number[];
  start_time: string;
  match_minutes: number;
  venue_ids: string[];
  skip_dates?: string[];
}

async function run<T>(label: string, call: PromiseLike<{ data: unknown; error: unknown }>): Promise<TournamentResult<T>> {
  try {
    const { data, error } = await call;
    if (error) {
      Logger.warn(`Torneos: falló ${label}`, { error: getTournamentErrorMessage(error) });
      return { data: null, error: getTournamentErrorMessage(error) };
    }
    return { data: data as T, error: null };
  } catch (error) {
    Logger.warn(`Torneos: excepción en ${label}`, { error: String(error) });
    return { data: null, error: getTournamentErrorMessage(error) };
  }
}

async function runParsed<T>(
  label: string,
  call: PromiseLike<{ data: unknown; error: unknown }>,
  parse: (raw: unknown) => { success: true; data: T } | { success: false }
): Promise<TournamentResult<T>> {
  const result = await run<unknown>(label, call);
  if (result.error !== null) return result;
  const parsed = parse(result.data);
  if (!parsed.success) {
    Logger.warn(`Torneos: ${label} llegó con una forma inesperada`);
    return { data: null, error: 'No se pudo leer el torneo. Intentalo de nuevo.' };
  }
  return { data: parsed.data, error: null };
}

// ── Acceso ──────────────────────────────────────────────────────────────
export const canSeeTournaments = () => run<boolean>('can_see_tournaments', supabase.rpc('can_see_tournaments'));
export const isTournamentOrganizer = () =>
  run<boolean>('is_tournament_organizer', supabase.rpc('is_tournament_organizer'));

// ── Torneo y divisiones ─────────────────────────────────────────────────
export const createTournament = (name: string, zone: string, description?: string) =>
  run<string>('create_tournament', supabase.rpc('create_tournament', { p_name: name, p_zone: zone, p_description: description }));

export const updateTournament = (tournamentId: string, patch: TournamentPatch) =>
  run<null>('update_tournament', supabase.rpc('update_tournament', { p_tournament_id: tournamentId, p_patch: patch as unknown as Json }));

export const upsertTournamentDivision = (tournamentId: string, division: DivisionInput, template?: DivisionTemplate) =>
  run<string>(
    'upsert_tournament_division',
    supabase.rpc('upsert_tournament_division', {
      p_tournament_id: tournamentId,
      p_division: division as unknown as Json,
      p_template: template,
    })
  );

export const updateTournamentStage = (stageId: string, legs: 1 | 2, groupCount: number, qualifyPerGroup?: number) =>
  run<null>(
    'update_tournament_stage',
    supabase.rpc('update_tournament_stage', {
      p_stage_id: stageId,
      p_legs: legs,
      p_group_count: groupCount,
      p_qualify_per_group: qualifyPerGroup,
    })
  );

export const setTournamentStatus = (tournamentId: string, status: Enums['tournament_status']) =>
  run<null>('set_tournament_status', supabase.rpc('set_tournament_status', { p_tournament_id: tournamentId, p_status: status }));

// ── Equipos y planteles ─────────────────────────────────────────────────
export const createTournamentTeam = (divisionId: string, name: string, shieldUrl?: string) =>
  run<string>(
    'create_tournament_team',
    supabase.rpc('create_tournament_team', { p_division_id: divisionId, p_name: name, p_shield_url: shieldUrl })
  );

export const addTournamentPlayer = (entryId: string, displayName: string, shirtNumber?: number) =>
  run<string>(
    'add_tournament_player',
    supabase.rpc('add_tournament_player', { p_entry_id: entryId, p_display_name: displayName, p_shirt_number: shirtNumber })
  );

export const updateTournamentPlayer = (playerId: string, displayName: string, shirtNumber: number | null) =>
  run<null>(
    'update_tournament_player',
    supabase.rpc('update_tournament_player', {
      p_player_id: playerId,
      p_display_name: displayName,
      p_shirt_number: shirtNumber as number,
    })
  );

export const removeTournamentPlayer = (playerId: string) =>
  run<null>('remove_tournament_player', supabase.rpc('remove_tournament_player', { p_player_id: playerId }));

export const inviteTeamToTournament = (divisionId: string, teamId: string) =>
  run<string>('invite_team_to_tournament', supabase.rpc('invite_team_to_tournament', { p_division_id: divisionId, p_team_id: teamId }));

export const requestTournamentEntry = (joinCode: string, divisionId: string, teamId: string) =>
  run<string>(
    'request_tournament_entry',
    supabase.rpc('request_tournament_entry', {
      p_join_code: joinCode.trim().toUpperCase(),
      p_division_id: divisionId,
      p_team_id: teamId,
    })
  );

export const respondTournamentEntry = (entryId: string, accept: boolean) =>
  run<null>('respond_tournament_entry', supabase.rpc('respond_tournament_entry', { p_entry_id: entryId, p_accept: accept }));

export const setEntryGroup = (entryId: string, groupLabel: string) =>
  run<null>('set_entry_group', supabase.rpc('set_entry_group', { p_entry_id: entryId, p_group_label: groupLabel }));

export const withdrawTournamentEntry = (entryId: string) =>
  run<null>('withdraw_tournament_entry', supabase.rpc('withdraw_tournament_entry', { p_entry_id: entryId }));

// ── Fixture ─────────────────────────────────────────────────────────────
export const generateLeagueFixture = (stageId: string, options: FixtureOptions) =>
  run<number>(
    'generate_league_fixture',
    supabase.rpc('generate_league_fixture', { p_stage_id: stageId, p_options: options as unknown as Json })
  );

export const createTournamentRound = (stageId: string, name?: string, groupLabel?: string) =>
  run<string>(
    'create_tournament_round',
    supabase.rpc('create_tournament_round', { p_stage_id: stageId, p_name: name, p_group_label: groupLabel })
  );

export const createTournamentMatch = (
  roundId: string,
  teamA: string,
  teamB: string,
  scheduledAt?: string,
  venueId?: string
) =>
  run<string>(
    'create_tournament_match',
    supabase.rpc('create_tournament_match', {
      p_round_id: roundId,
      p_team_a: teamA,
      p_team_b: teamB,
      p_scheduled_at: scheduledAt,
      p_venue_id: venueId,
    })
  );

export const updateTournamentMatch = (
  matchId: string,
  scheduledAt: string | null,
  venueId: string | null,
  matchType: Enums['match_type']
) =>
  run<null>(
    'update_tournament_match',
    supabase.rpc('update_tournament_match', {
      p_match_id: matchId,
      p_scheduled_at: scheduledAt as string,
      p_venue_id: venueId as string,
      p_match_type: matchType,
    })
  );

export const deleteTournamentMatch = (matchId: string) =>
  run<null>('delete_tournament_match', supabase.rpc('delete_tournament_match', { p_match_id: matchId }));

// ── Resultados ──────────────────────────────────────────────────────────
export interface ResultInput {
  matchId: string;
  goalsA: number;
  goalsB: number;
  events: TournamentEventInput[];
  wo?: 'A' | 'B' | null;
  /** Solo en un empate de llave. */
  penaltiesA?: number | null;
  penaltiesB?: number | null;
}

function resultArgs(input: ResultInput) {
  return {
    p_match_id: input.matchId,
    p_goals_a: input.goalsA,
    p_goals_b: input.goalsB,
    p_events: input.events as unknown as Json,
    p_wo: input.wo ?? undefined,
    p_penalties_a: input.penaltiesA ?? undefined,
    p_penalties_b: input.penaltiesB ?? undefined,
  };
}

export const submitTournamentResult = (input: ResultInput) =>
  run<null>('submit_tournament_result', supabase.rpc('submit_tournament_result', resultArgs(input)));

export const correctTournamentResult = (input: ResultInput) =>
  run<null>('correct_tournament_result', supabase.rpc('correct_tournament_result', resultArgs(input)));

export const annulTournamentMatch = (matchId: string, reason?: string) =>
  run<null>('annul_tournament_match', supabase.rpc('annul_tournament_match', { p_match_id: matchId, p_reason: reason }));

// ── Llave ───────────────────────────────────────────────────────────────
export const proposeBracket = (stageId: string) =>
  runParsed<BracketProposal>('propose_bracket', supabase.rpc('propose_bracket', { p_stage_id: stageId }), (raw) =>
    bracketProposalSchema.safeParse(raw)
  );

/** Arma la llave en el orden del cuadro (null = pasa directo). Devuelve los partidos creados. */
export const createBracket = (stageId: string, slots: (string | null)[], plata?: (string | null)[]) =>
  run<number>(
    'create_bracket',
    supabase.rpc('create_bracket', {
      p_stage_id: stageId,
      p_slots: slots as string[],
      p_plata: plata ? (plata as string[]) : undefined,
    })
  );

export const updateBracketOptions = (stageId: string, thirdPlace: boolean, splitAfterRound?: number | null) =>
  run<null>(
    'update_bracket_options',
    supabase.rpc('update_bracket_options', {
      p_stage_id: stageId,
      p_third_place: thirdPlace,
      p_split_after_round: splitAfterRound ?? undefined,
    })
  );

export const getDivisionBracket = (divisionId: string) =>
  runParsed<DivisionBracket | null>('get_division_bracket', supabase.rpc('get_division_bracket', { p_division_id: divisionId }), (raw) =>
    divisionBracketSchema.safeParse(raw)
  );

// ── Lecturas ────────────────────────────────────────────────────────────
export const getTournament = (tournamentId: string) =>
  runParsed<TournamentDetail>('get_tournament', supabase.rpc('get_tournament', { p_tournament_id: tournamentId }), (raw) =>
    tournamentDetailSchema.safeParse(raw)
  );

export const findTournamentByCode = (code: string) =>
  runParsed<TournamentByCode>('find_tournament_by_code', supabase.rpc('find_tournament_by_code', { p_code: code }), (raw) =>
    tournamentByCodeSchema.safeParse(raw)
  );

/** Invitaciones pendientes de los equipos que capitaneo (todas, o las de un torneo). */
export const getMyTournamentInvites = (tournamentId?: string) =>
  run<TournamentInviteRow[]>(
    'get_my_tournament_invites',
    supabase.rpc('get_my_tournament_invites', tournamentId ? { p_tournament_id: tournamentId } : {})
  );

export const getTournamentMatch = (matchId: string) =>
  runParsed<TournamentMatchDetail>(
    'get_tournament_match',
    supabase.rpc('get_tournament_match', { p_match_id: matchId }),
    (raw) => tournamentMatchDetailSchema.safeParse(raw)
  );

export const getDivisionFixture = (divisionId: string) =>
  run<Fns['get_division_fixture']['Returns']>('get_division_fixture', supabase.rpc('get_division_fixture', { p_division_id: divisionId }));

export const getDivisionStandings = (divisionId: string) =>
  run<DivisionStandingRow[]>('get_division_standings', supabase.rpc('get_division_standings', { p_division_id: divisionId }));

export const getDivisionScorers = (divisionId: string, limit?: number) =>
  run<DivisionScorerRow[]>('get_division_scorers', supabase.rpc('get_division_scorers', { p_division_id: divisionId, p_limit: limit }));

export const getDivisionEntries = (divisionId: string) =>
  run<DivisionEntryRow[]>('get_division_entries', supabase.rpc('get_division_entries', { p_division_id: divisionId }));

export const getEntryPlayers = (entryId: string) =>
  run<EntryPlayerRow[]>('get_entry_players', supabase.rpc('get_entry_players', { p_entry_id: entryId }));

export const listTournaments = (zone?: string) =>
  run<TournamentListRow[]>('list_tournaments', supabase.rpc('list_tournaments', { p_zone: zone }));

export const getMyTournaments = () => run<MyTournamentRow[]>('get_my_tournaments', supabase.rpc('get_my_tournaments'));

export const getTeamTournaments = (teamId: string) =>
  run<TeamTournamentRow[]>('get_team_tournaments', supabase.rpc('get_team_tournaments', { p_team_id: teamId }));

export type InviteCandidateRow = Fns['search_teams']['Returns'][number];

/** Equipos de la app para invitar (search_teams ya excluye los «solo torneo»). */
export const searchTeamsToInvite = (search: string, category: Enums['team_category'], format?: Enums['team_format']) =>
  run<InviteCandidateRow[]>(
    'search_teams',
    supabase.rpc('search_teams', { p_search: search.trim() || undefined, p_category: category, p_format: format })
  );

export interface CaptainTeam {
  id: string;
  name: string;
  category: Enums['team_category'];
  shield_url: string | null;
}

/** Equipos activos que el perfil capitanea o subcapitanea: los que puede anotar en un torneo. */
export async function getMyCaptainTeams(profileId: string): Promise<TournamentResult<CaptainTeam[]>> {
  const result = await run<{ teams: CaptainTeam & { is_active: boolean } | null }[]>(
    'mis equipos como capitán',
    supabase
      .from('team_members')
      .select('teams:team_id (id, name, category, shield_url, is_active)')
      .eq('profile_id', profileId)
      .in('role', ['CAPITAN', 'SUBCAPITAN'])
  );
  if (result.error !== null) return result;
  const teams = result.data
    .map((row) => row.teams)
    .filter((t): t is CaptainTeam & { is_active: boolean } => t !== null && t.is_active)
    .map(({ id, name, category, shield_url }) => ({ id, name, category, shield_url }));
  return { data: teams, error: null };
}
