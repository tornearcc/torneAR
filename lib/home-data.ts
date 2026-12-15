import { supabase } from '@/lib/supabase';
import { Logger } from '@/lib/logger';
import { getSupabaseStorageUrl } from '@/lib/supabase-storage';
import { fetchGuestMatchSides } from '@/lib/guest-matches-data';
import { resolveBestFormatRanking, type FormatRankingRow } from '@/lib/team-ranking-format';
import { fetchMembersToConfirm } from '@/lib/squad-requirements';
import type { Database } from '@/types/supabase';
import type {
  HomeViewData,
  HomeTeamSnapshot,
  HomeMatchEntry,
  HomeIncompleteTeam,
  PendingAction,
  PendingActionType,
} from '@/components/home/types';

type TeamRole = Database['public']['Enums']['team_role'];
type MatchStatus = Database['public']['Enums']['match_status'];

// ─── Raw DB row types ─────────────────────────────────────────────────────────

type TeamMemberRow = {
  team_id: string;
  role: TeamRole;
  teams: {
    id: string;
    name: string;
    elo_rating: number;
    shield_url: string | null;
    // Columns added by Phase 3 triggers — not yet in generated types
    fair_play_score: number;
    season_wins: number;
    season_draws: number;
    season_losses: number;
    preferred_format: Database['public']['Enums']['team_format'];
  } | null;
};

type MatchRow = {
  id: string;
  status: MatchStatus;
  match_type: string;
  scheduled_at: string | null;
  format: string | null;
  team_a_id: string;
  team_b_id: string;
  tournament_id: string | null;
};

type TeamSnapshotRow = {
  id: string;
  name: string;
  shield_url: string | null;
  elo_rating: number;
};

// ─── D12: filas de las señales nuevas de la bandeja ───────────────────────────

type OpenMatchRow = {
  id: string;
  status: MatchStatus;
  team_a_id: string;
  team_b_id: string;
};

type ProposalRow = { id: string; match_id: string; from_team_id: string };

type CancellationRow = { id: string; match_id: string; requested_by_team_id: string };

type ResultRow = { match_id: string; team_id: string };

// Status order for client-side sort: EN_VIVO always first
const STATUS_PRIORITY: Partial<Record<MatchStatus, number>> = {
  EN_VIVO: 0,
  CONFIRMADO: 1,
  PENDIENTE: 2,
};

/** Estados de un partido "vivo": los únicos sobre los que queda algo por hacer. */
const OPEN_MATCH_STATUSES: MatchStatus[] = ['PENDIENTE', 'CONFIRMADO', 'EN_VIVO'];

/** Una postulación sigue esperando respuesta mientras no la respondan (M6: `VISTA` cuenta). */
const OPEN_APPLICATION_STATUSES = ['PENDIENTE', 'VISTA'];

// ─── D12: armado de la bandeja ────────────────────────────────────────────────

/**
 * Entrada cruda de la bandeja: un conteo y, si la acción es única, el partido.
 * `buildPendingActions` se encarga del texto.
 */
export interface PendingActionInput {
  type: PendingActionType;
  count: number;
  matchId?: string | null;
  postType?: 'TEAM' | 'PLAYER';
  postId?: string | null;
}

/** Un partido de torneo que arrancó hace más de esto ya no es «la próxima fecha». */
const TOURNAMENT_MATCH_GRACE_MS = 3 * 60 * 60 * 1000;

/**
 * Saca del Inicio los partidos de torneo que no son la próxima fecha: los que
 * todavía no tienen día y los ya jugados a los que el organizador no les cargó
 * el resultado (siguen abiertos en la base). Los demás partidos no se tocan.
 */
export function keepUpcomingMatches<T extends { status: MatchStatus; scheduled_at: string | null; tournament_id: string | null }>(
  rows: T[],
  now: number,
): T[] {
  return rows.filter((m) => {
    if (!m.tournament_id || m.status === 'EN_VIVO') return true;
    return m.scheduled_at !== null && new Date(m.scheduled_at).getTime() > now - TOURNAMENT_MATCH_GRACE_MS;
  });
}

/**
 * En qué anda la propuesta de un partido común PENDIENTE que gestiono (P3-52: 19
 * de 41 pendientes no tenían ninguna). Con una cancelación en curso no se pide
 * proponer: el partido se está cayendo.
 */
export function resolveProposalState(
  match: OpenMatchRow,
  proposals: ProposalRow[],
  cancellations: CancellationRow[],
  managedTeamIds: ReadonlySet<string>,
): HomeMatchEntry['proposal'] {
  if (match.status !== 'PENDIENTE' || cancellations.some((c) => c.match_id === match.id)) return undefined;
  const open = proposals.filter((p) => p.match_id === match.id);
  if (open.length === 0) return 'MISSING';
  return open.every((p) => managedTeamIds.has(p.from_team_id)) ? 'SENT' : undefined;
}

type ApplicationRow = { id: string; post_id: string };

/**
 * Postulaciones abiertas → entrada de la bandeja. Si todas son de un mismo aviso,
 * se guarda cuál para que «Ver» abra su lista directo (26/11: 41 postulaciones sin
 * responder y solo 13 de 66 avisos leídos; el atajo al Mercado no alcanzaba).
 */
export function marketApplicationInput(rows: ApplicationRow[], postType: 'TEAM' | 'PLAYER'): PendingActionInput {
  const postIds = [...new Set(rows.map((r) => r.post_id))];
  return {
    type: 'MARKET_APPLICATION',
    count: rows.length,
    postType,
    postId: postIds.length === 1 ? postIds[0] : null,
  };
}

/** Postulaciones abiertas a mis avisos de «busco equipo». Va aparte porque también corre sin equipo. */
async function fetchOpenPlayerPostApplications(profileId: string): Promise<ApplicationRow[]> {
  const { data: posts, error: postsError } = await supabase
    .from('market_player_posts')
    .select('id')
    .eq('profile_id', profileId)
    .eq('is_active', true);
  if (postsError) throw postsError;
  const postIds = (posts ?? []).map((p) => p.id);
  if (postIds.length === 0) return [];

  const { data, error } = await supabase
    .from('market_player_post_applications')
    .select('id, post_id')
    .in('post_id', postIds)
    .in('status', OPEN_APPLICATION_STATUSES);
  if (error) throw error;
  return (data ?? []) as ApplicationRow[];
}

/**
 * Singular/plural de cada señal, en un solo lugar y sin tocar la base.
 *
 * Está exportado a propósito: es la única parte de `fetchHomeViewData` que se
 * puede probar sin fabricar seis respuestas de Supabase encadenadas, y es la
 * que concentra las decisiones de producto (qué se muestra, con qué palabras y
 * en qué orden).
 *
 * **El orden del array es el de la pantalla**, y es deliberado: primero lo que
 * está ocurriendo o a punto de vencer (partido en vivo, disputa), después lo
 * que espera una respuesta mía, y al final lo que puede esperar.
 */
export function buildPendingActions(inputs: PendingActionInput[]): PendingAction[] {
  const label = (type: PendingActionType, n: number, postType?: 'TEAM' | 'PLAYER'): string => {
    switch (type) {
      case 'LIVE_RESULT':
        return n === 1
          ? '1 partido en vivo sin resultado cargado'
          : `${n} partidos en vivo sin resultado cargado`;
      case 'DISPUTE':
        return n === 1 ? '1 partido en disputa' : `${n} partidos en disputa`;
      case 'MATCH_PROPOSAL':
        return n === 1
          ? '1 propuesta de partido esperando tu respuesta'
          : `${n} propuestas de partido esperando tu respuesta`;
      case 'CANCELLATION_REQUEST':
        return n === 1
          ? '1 pedido de cancelación esperando tu respuesta'
          : `${n} pedidos de cancelación esperando tu respuesta`;
      case 'CHALLENGE_RECEIVED':
        return n === 1 ? '1 desafío recibido' : `${n} desafíos recibidos`;
      case 'TEAM_REQUEST':
        return n === 1
          ? '1 solicitud de ingreso pendiente'
          : `${n} solicitudes de ingreso pendientes`;
      case 'MARKET_APPLICATION':
        // Quién espera y para qué, no «postulaciones en el Mercado» (26/11).
        if (postType === 'TEAM') {
          return n === 1 ? '1 jugador quiere sumarse a tu equipo' : `${n} jugadores quieren sumarse a tu equipo`;
        }
        if (postType === 'PLAYER') {
          return n === 1 ? '1 equipo te quiere sumar' : `${n} equipos te quieren sumar`;
        }
        return n === 1
          ? '1 postulación sin responder en el Mercado'
          : `${n} postulaciones sin responder en el Mercado`;
    }
  };

  const ORDER: PendingActionType[] = [
    'LIVE_RESULT',
    'DISPUTE',
    'MATCH_PROPOSAL',
    'CANCELLATION_REQUEST',
    'CHALLENGE_RECEIVED',
    'TEAM_REQUEST',
    'MARKET_APPLICATION',
  ];

  return inputs
    .filter((entry) => entry.count > 0)
    .sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))
    .map((entry) => ({
      type: entry.type,
      count: entry.count,
      label: label(entry.type, entry.count, entry.postType),
      // El atajo directo sólo tiene sentido cuando no hay ambigüedad.
      matchId: entry.count === 1 ? (entry.matchId ?? null) : null,
      ...(entry.postType ? { postType: entry.postType, postId: entry.postId ?? null } : {}),
    }));
}

// ─── Main fetch ───────────────────────────────────────────────────────────────

export async function fetchHomeViewData(profileId: string): Promise<HomeViewData> {
  // Step 1 — load team memberships (all subsequent queries depend on team IDs)
  const { data: memberData, error: memberError } = await supabase
    .from('team_members')
    .select(
      'team_id, role, teams(id, name, elo_rating, shield_url, fair_play_score, season_wins, season_draws, season_losses, preferred_format)',
    )
    .eq('profile_id', profileId);

  if (memberError) throw memberError;

  const memberRows = ((memberData as unknown as TeamMemberRow[]) ?? []).filter(
    (r) => r.teams !== null,
  );

  // Traspasos aprobados esperando confirmación del jugador. Se resuelve ANTES
  // del corte por "no tiene equipos": el jugador recién aceptado no pertenece a
  // ningún plantel todavía, así que si esto viviera más abajo nunca se
  // calcularía justo para quien más lo necesita.
  const myTeamIds = new Set(memberRows.map((r) => r.team_id));
  const { data: acceptedRequests, error: acceptedError } = await supabase
    .from('team_join_requests')
    .select('team_id')
    .eq('profile_id', profileId)
    .eq('status', 'ACEPTADA');

  if (acceptedError) throw acceptedError;

  // Una solicitud ACEPTADA no se cierra al entrar: filtramos las de equipos en
  // los que ya milita para no contar traspasos que en realidad ya se hicieron.
  const pendingTransfers = (acceptedRequests ?? []).filter(
    (r) => !myTeamIds.has(r.team_id),
  ).length;

  // Partidos donde entré con código de invitado. Se resuelve ANTES del corte por
  // "no tiene equipos" por el mismo motivo que los traspasos: el invitado no
  // pertenece a ningún plantel, así que más abajo nunca se calcularía justo para
  // quien sólo tiene estos partidos (auditoría E2E, módulo 6.3).
  const guestSideByMatchId = await fetchGuestMatchSides(profileId);
  const guestMatchIds = Object.keys(guestSideByMatchId);

  if (memberRows.length === 0 && guestMatchIds.length === 0) {
    // Sin equipo igual puede haber equipos que se postularon a mi «busco equipo»:
    // antes el corte los dejaba afuera y nadie se enteraba (26/11).
    const playerApps = await fetchOpenPlayerPostApplications(profileId);
    return {
      myTeams: [],
      upcomingMatches: [],
      pendingActions: buildPendingActions([marketApplicationInput(playerApps, 'PLAYER')]),
      pendingTransfers,
    };
  }

  const teamIds = memberRows.map((r) => r.team_id);
  const captainTeamIds = memberRows
    .filter((r) => r.role === 'CAPITAN' || r.role === 'SUBCAPITAN')
    .map((r) => r.team_id);

  // Filtro .or() de los partidos que me incumben: los de mis equipos y los que
  // canjeé como invitado. Se arma por partes porque cualquiera de las dos puede
  // venir vacía —un invitado sin club, o un jugador que nunca usó un código— y
  // un `in.()` sin elementos es sintaxis inválida para PostgREST.
  const matchOrClauses: string[] = [];
  if (teamIds.length > 0) {
    const teamInFilter = teamIds.join(',');
    matchOrClauses.push(`team_a_id.in.(${teamInFilter})`, `team_b_id.in.(${teamInFilter})`);
  }
  if (guestMatchIds.length > 0) {
    matchOrClauses.push(`id.in.(${guestMatchIds.join(',')})`);
  }
  const matchOrFilter = matchOrClauses.join(',');

  // El equipo del que soy CAPITAN/SUBCAPITAN es el único que puede responder
  // propuestas, cancelaciones, desafíos y disputas. Sin este filtro la bandeja
  // le pedía acciones imposibles a los jugadores (D12).
  const captainInFilter = captainTeamIds.join(',');
  const captainMatchOrFilter = `team_a_id.in.(${captainInFilter}),team_b_id.in.(${captainInFilter})`;

  // Step 2 — parallel queries that only depend on team IDs
  const parallelQueries = [
    // A: upcoming active matches
    supabase
      .from('matches')
      .select('id, status, match_type, scheduled_at, format, team_a_id, team_b_id, tournament_id')
      .in('status', OPEN_MATCH_STATUSES)
      .or(matchOrFilter)
      .order('scheduled_at', { ascending: true, nullsFirst: false })
      .limit(20),

    // B: matches in dispute
    // D12: sólo los de equipos que gestiono. La disputa la resuelve un capitán;
    // mostrarle la tarjeta a un jugador era pedirle algo que la RPC le rechaza.
    captainTeamIds.length > 0
      ? supabase
          .from('matches')
          .select('id')
          .eq('status', 'EN_DISPUTA')
          .or(captainMatchOrFilter)
      : Promise.resolve({ data: [], error: null }),

    // C: received challenges (ENVIADA → requires captain action)
    // Guardado por equipos: un invitado sin club llega hasta acá desde el corte
    // de arriba, y `in.()` vacío es sintaxis inválida.
    teamIds.length > 0
      ? supabase
          .from('challenges')
          .select('id')
          .in('to_team_id', teamIds)
          .eq('status', 'ENVIADA')
      : Promise.resolve({ data: [], error: null }),

    // D: pending team join requests (captains/subcaptains only)
    captainTeamIds.length > 0
      ? supabase
          .from('team_join_requests')
          .select('id')
          .in('team_id', captainTeamIds)
          .eq('status', 'PENDIENTE')
      : Promise.resolve({ data: [], error: null }),

    // E (D12): todos los partidos abiertos de los equipos que gestiono —sin el
    // `limit(10)` de A, que es para pintar la sección de próximos partidos y no
    // sirve como universo de acciones pendientes. Sin los de torneo: el
    // resultado lo carga el organizador, no el capitán.
    captainTeamIds.length > 0
      ? supabase
          .from('matches')
          .select('id, status, team_a_id, team_b_id')
          .in('status', OPEN_MATCH_STATUSES)
          .is('tournament_id', null)
          .or(captainMatchOrFilter)
      : Promise.resolve({ data: [], error: null }),

    // F (D12): mis avisos abiertos en el Mercado — de equipo (los gestiono) y
    // propios. Sus postulaciones sin responder son la cuarta señal que faltaba.
    captainTeamIds.length > 0
      ? supabase
          .from('market_team_posts')
          .select('id')
          .in('team_id', captainTeamIds)
          .eq('is_active', true)
      : Promise.resolve({ data: [], error: null }),

    supabase
      .from('market_player_posts')
      .select('id')
      .eq('profile_id', profileId)
      .eq('is_active', true),
  ] as const;

  const [
    matchesRes,
    disputesRes,
    challengesRes,
    requestsRes,
    openMatchesRes,
    myTeamPostsRes,
    myPlayerPostsRes,
  ] = await Promise.all(parallelQueries);

  // ─── Step 2b (D12) — señales que dependen de los partidos abiertos ─────────
  const captainTeamIdSet = new Set(captainTeamIds);

  const openMatchRows = ((openMatchesRes.data ?? []) as unknown as OpenMatchRow[]);
  const openMatchIds = openMatchRows.map((m) => m.id);
  // `myTeamId` por partido: es contra ESE equipo que se mide "ya cargué el
  // resultado" y "la propuesta la mandó el rival". Mismo criterio que R9 en el
  // detalle del partido: nunca se infiere del equipo activo del store.
  const myTeamByMatch = new Map<string, string>(
    openMatchRows.map((m) => [m.id, captainTeamIdSet.has(m.team_a_id) ? m.team_a_id : m.team_b_id]),
  );
  const liveMatchIds = openMatchRows.filter((m) => m.status === 'EN_VIVO').map((m) => m.id);

  const myPostIds = {
    TEAM: ((myTeamPostsRes.data ?? []) as { id: string }[]).map((p) => p.id),
    PLAYER: ((myPlayerPostsRes.data ?? []) as { id: string }[]).map((p) => p.id),
  };

  const [proposalsRes, cancellationsRes, liveResultsRes, teamAppsRes, playerAppsRes] =
    await Promise.all([
      // Propuestas que mandó el rival y todavía nadie respondió.
      openMatchIds.length > 0
        ? supabase
            .from('match_proposals')
            .select('id, match_id, from_team_id')
            .eq('status', 'PENDIENTE')
            .in('match_id', openMatchIds)
        : Promise.resolve({ data: [], error: null }),

      // Pedidos de cancelación del rival esperando mi respuesta (doble consentimiento).
      openMatchIds.length > 0
        ? supabase
            .from('cancellation_requests')
            .select('id, match_id, requested_by_team_id')
            .eq('status', 'PENDIENTE')
            .in('match_id', openMatchIds)
        : Promise.resolve({ data: [], error: null }),

      // Resultados ya cargados en los partidos EN_VIVO: lo que falta es la señal.
      liveMatchIds.length > 0
        ? supabase.from('match_results').select('match_id, team_id').in('match_id', liveMatchIds)
        : Promise.resolve({ data: [], error: null }),

      myPostIds.TEAM.length > 0
        ? supabase
            .from('market_team_post_applications')
            .select('id, post_id')
            .in('post_id', myPostIds.TEAM)
            .in('status', OPEN_APPLICATION_STATUSES)
        : Promise.resolve({ data: [], error: null }),

      myPostIds.PLAYER.length > 0
        ? supabase
            .from('market_player_post_applications')
            .select('id, post_id')
            .in('post_id', myPostIds.PLAYER)
            .in('status', OPEN_APPLICATION_STATUSES)
        : Promise.resolve({ data: [], error: null }),
    ]);

  // Una propuesta propia no requiere mi respuesta: la espero yo del rival.
  const incomingProposals = ((proposalsRes.data ?? []) as unknown as ProposalRow[]).filter(
    (p) => !captainTeamIdSet.has(p.from_team_id),
  );

  const incomingCancellations = (
    (cancellationsRes.data ?? []) as unknown as CancellationRow[]
  ).filter((c) => !captainTeamIdSet.has(c.requested_by_team_id));

  // Si la consulta falló no se sabe si hay propuesta: no se pide proponer de nuevo.
  const proposalByMatch = new Map(
    proposalsRes.error || cancellationsRes.error
      ? []
      : openMatchRows.map((m) => [
          m.id,
          resolveProposalState(
            m,
            (proposalsRes.data ?? []) as unknown as ProposalRow[],
            (cancellationsRes.data ?? []) as unknown as CancellationRow[],
            captainTeamIdSet,
          ),
        ]),
  );

  // "Sin resultado cargado por MI equipo": el del rival no me libera de cargar
  // el mío — es justamente lo que evita que el partido termine en disputa.
  const loadedByMe = new Set(
    ((liveResultsRes.data ?? []) as unknown as ResultRow[]).map(
      (r) => `${r.match_id}:${r.team_id}`,
    ),
  );
  const liveWithoutMyResult = liveMatchIds.filter(
    (matchId) => !loadedByMe.has(`${matchId}:${myTeamByMatch.get(matchId)}`),
  );

  // Una entrada por lado (jugadores que quieren sumarse / equipos que me quieren
  // sumar): el texto y el atajo son distintos para cada uno.
  const teamApplications = marketApplicationInput((teamAppsRes.data ?? []) as ApplicationRow[], 'TEAM');
  const playerApplications = marketApplicationInput((playerAppsRes.data ?? []) as ApplicationRow[], 'PLAYER');

  // Step 3 — fetch team details for all teams referenced in upcoming matches
  // (needed for opponent names/shields that aren't in my team list)
  const upcomingRows = keepUpcomingMatches((matchesRes.data ?? []) as unknown as MatchRow[], Date.now());
  const allMatchTeamIds = [
    ...new Set([...upcomingRows.map((m) => m.team_a_id), ...upcomingRows.map((m) => m.team_b_id)]),
  ];

  const teamsMap = new Map<string, TeamSnapshotRow>();
  if (allMatchTeamIds.length > 0) {
    const { data: teamsData } = await supabase
      .from('teams')
      .select('id, name, shield_url, elo_rating')
      .in('id', allMatchTeamIds);
    ((teamsData ?? []) as TeamSnapshotRow[]).forEach((t) => teamsMap.set(t.id, t));
  }

  // ─── Build HomeViewData ───────────────────────────────────────────────────

  const myTeamIdSet = new Set(teamIds);

  // Sort: EN_VIVO first, then by scheduled_at (already ordered by DB)
  const sortedMatches = upcomingRows
    .slice()
    .sort(
      (a, b) =>
        (STATUS_PRIORITY[a.status] ?? 3) - (STATUS_PRIORITY[b.status] ?? 3),
    )
    .slice(0, 5);

  const upcomingMatches: HomeMatchEntry[] = sortedMatches.map((m) => {
    // `HomeMatchEntry.myTeamId` ya era por entrada, así que el invitado entra sin
    // tocar el tipo: cuando ninguno de los dos equipos es mío, el lado sale de
    // por dónde entré. Sin esto caía siempre en `team_b_id` y la tarjeta se
    // orientaba desde el rival.
    const myTeamId = myTeamIdSet.has(m.team_a_id)
      ? m.team_a_id
      : myTeamIdSet.has(m.team_b_id)
        ? m.team_b_id
        : guestSideByMatchId[m.id] ?? m.team_b_id;
    const teamAData = teamsMap.get(m.team_a_id);
    const teamBData = teamsMap.get(m.team_b_id);
    return {
      id: m.id,
      status: m.status,
      matchType: m.match_type as HomeMatchEntry['matchType'],
      scheduledAt: m.scheduled_at,
      format: m.format as HomeMatchEntry['format'],
      teamA: {
        id: m.team_a_id,
        name: teamAData?.name ?? 'Equipo A',
        shieldUrl: teamAData?.shield_url
          ? getSupabaseStorageUrl('shields', teamAData.shield_url)
          : null,
        eloRating: teamAData?.elo_rating ?? 1000,
      },
      teamB: {
        id: m.team_b_id,
        name: teamBData?.name ?? 'Equipo B',
        shieldUrl: teamBData?.shield_url
          ? getSupabaseStorageUrl('shields', teamBData.shield_url)
          : null,
        eloRating: teamBData?.elo_rating ?? 1000,
      },
      myTeamId,
      tournamentId: m.tournament_id,
      proposal: proposalByMatch.get(m.id),
    };
  });

  // El nombre del torneo no se puede leer de la tabla (solo por RPC). Se pide
  // únicamente si hay un partido de torneo; si falla, la tarjeta dice «Torneo».
  const tournamentTeamIds = [...new Set(upcomingMatches.filter((m) => m.tournamentId).map((m) => m.myTeamId))];
  if (tournamentTeamIds.length > 0) {
    const lists = await Promise.all(tournamentTeamIds.map((id) => supabase.rpc('get_team_tournaments', { p_team_id: id })));
    const names = new Map(lists.flatMap((r) => r.data ?? []).map((t) => [t.tournament_id, t.tournament_name]));
    upcomingMatches.forEach((m) => {
      if (m.tournamentId) m.tournamentName = names.get(m.tournamentId) ?? null;
    });
  }

  const disputeRows = (disputesRes.data ?? []) as { id: string }[];

  const pendingActions = buildPendingActions([
    {
      type: 'LIVE_RESULT',
      count: liveWithoutMyResult.length,
      matchId: liveWithoutMyResult[0] ?? null,
    },
    { type: 'DISPUTE', count: disputeRows.length, matchId: disputeRows[0]?.id ?? null },
    {
      type: 'MATCH_PROPOSAL',
      count: incomingProposals.length,
      matchId: incomingProposals[0]?.match_id ?? null,
    },
    {
      type: 'CANCELLATION_REQUEST',
      count: incomingCancellations.length,
      matchId: incomingCancellations[0]?.match_id ?? null,
    },
    { type: 'CHALLENGE_RECEIVED', count: (challengesRes.data ?? []).length },
    { type: 'TEAM_REQUEST', count: (requestsRes.data ?? []).length },
    teamApplications,
    playerApplications,
  ]);

  /*
   * RANKING de la tarjeta: el del MEJOR formato, no `teams.elo_rating`.
   *
   * El widget de Top 3 de esta misma pantalla resuelve el puntaje contra
   * `team_rankings` por formato, y la tarjeta leía el ELO global: el mismo
   * equipo aparecía con 1000 arriba y 961 abajo, a dos bloques de distancia.
   * Los dos números eran ciertos y por eso la incoherencia parecía un bug de
   * datos y no de criterio.
   *
   * Una sola consulta para todos los equipos del usuario en vez de una por
   * tarjeta: son pocas filas y ya se conocen los `teamIds`.
   */
  const { data: formatRankings, error: formatRankingsError } = await supabase
    .from('team_rankings')
    .select('team_id, format, elo_score')
    .in('team_id', teamIds);

  if (formatRankingsError) {
    // Degradar al ELO global es exactamente el comportamiento anterior, así que
    // la Home se muestra igual. Queda registrado porque el síntoma —la cifra
    // vuelve a discrepar con el widget— es idéntico al bug que esto arregla.
    Logger.warn('No se pudieron leer los ELO por formato; se usa el ELO global del equipo', {
      scope: 'home-data.fetchHomeViewData',
      profileId,
      error: formatRankingsError,
    });
  }

  const rankingsByTeam = new Map<string, FormatRankingRow[]>();
  for (const row of (formatRankings ?? []) as (FormatRankingRow & { team_id: string })[]) {
    const current = rankingsByTeam.get(row.team_id) ?? [];
    current.push({ format: row.format, elo_score: row.elo_score });
    rankingsByTeam.set(row.team_id, current);
  }

  const myTeams: HomeTeamSnapshot[] = memberRows.map((r) => {
    const team = r.teams!;
    const ranking = resolveBestFormatRanking(rankingsByTeam.get(team.id) ?? [], {
      eloRating: team.elo_rating,
      format: team.preferred_format,
    });

    return {
      id: team.id,
      name: team.name,
      shieldUrl: team.shield_url ? getSupabaseStorageUrl('shields', team.shield_url) : null,
      eloRating: ranking.eloRating,
      // `null` cuando el equipo nunca jugó un partido de ranking: la tarjeta no
      // rotula con un formato que todavía no disputó.
      rankingFormat: ranking.isFallback ? null : ranking.format,
      fairPlayScore: team.fair_play_score ?? 100,
      seasonWins: team.season_wins ?? 0,
      seasonDraws: team.season_draws ?? 0,
      seasonLosses: team.season_losses ?? 0,
      role: r.role,
    };
  });

  const incompleteTeam = await fetchIncompleteCaptainTeam(profileId, captainTeamIds);

  return { myTeams, upcomingMatches, pendingActions, pendingTransfers, incompleteTeam };
}

/**
 * Jugadores con un «busco equipo» activo cuya zona de perfil es `zone`. Embudo
 * 10/12: 419 equipos incompletos tenían a alguien libre en su zona y nadie se
 * los mostraba. Un error cuenta 0: es un extra de Inicio.
 */
async function countPlayersLookingInZone(zone: string): Promise<number> {
  const { count, error } = await supabase
    .from('market_player_posts')
    .select('id, profiles!inner(zone)', { count: 'exact', head: true })
    .eq('is_active', true)
    .eq('post_type', 'BUSCA_EQUIPO')
    .eq('profiles.zone', zone);
  return error ? 0 : count ?? 0;
}

/**
 * De los equipos que la persona capitanea o subcapitanea, el que no llega a los
 * miembros que hacen falta para confirmar un partido en su formato (embudo
 * 10/12; antes se pedía el equipo completo). Si hay varios, el que está más cerca de completarse.
 * Generaliza el «equipo de un solo integrante» de la Tanda 7. Un fallo acá
 * devuelve `null` y queda registrado: es un extra, no puede tirar abajo la Home.
 *
 * Exportada para el test.
 */
export async function fetchIncompleteCaptainTeam(
  profileId: string,
  captainTeamIds: string[],
): Promise<HomeIncompleteTeam | null> {
  if (captainTeamIds.length === 0) return null;

  try {
    const { data: members, error: membersError } = await supabase
      .from('team_members')
      .select('team_id')
      .in('team_id', captainTeamIds);
    if (membersError) throw membersError;

    const countByTeam = new Map<string, number>();
    for (const row of members ?? []) {
      countByTeam.set(row.team_id, (countByTeam.get(row.team_id) ?? 0) + 1);
    }

    const { data: teams, error: teamsError } = await supabase
      .from('teams')
      .select('id, name, invite_code, is_active, preferred_format, shield_url, zone')
      .in('id', captainTeamIds);
    if (teamsError) throw teamsError;

    // Embudo 10/12: la meta es poder JUGAR (lo que exige confirm_match_proposal),
    // no el F5 completo. «1 de 5» espantaba; con 3 ya se confirma un partido.
    const toPlay = await fetchMembersToConfirm();

    const incompletos = (teams ?? [])
      .filter((t) => t.is_active)
      .map((t) => ({ t, members: countByTeam.get(t.id) ?? 0, needed: toPlay[t.preferred_format ?? 'FUTBOL_5'] }))
      .filter((x) => x.members < x.needed)
      .sort((x, y) => (x.needed - x.members) - (y.needed - y.members));
    const elegido = incompletos[0];
    if (!elegido) return null;

    const zone = elegido.t.zone ?? null;
    const playersLookingInZone = zone ? await countPlayersLookingInZone(zone) : 0;

    return {
      id: elegido.t.id,
      name: elegido.t.name,
      inviteCode: elegido.t.invite_code,
      shieldUrl: elegido.t.shield_url ? getSupabaseStorageUrl('shields', elegido.t.shield_url) : null,
      members: elegido.members,
      needed: elegido.needed,
      format: elegido.t.preferred_format,
      zone,
      playersLookingInZone,
    };
  } catch (error) {
    Logger.warn('No se pudo calcular el equipo incompleto para la Home', {
      scope: 'home-data.fetchIncompleteCaptainTeam',
      profileId,
      error,
    });
    return null;
  }
}

