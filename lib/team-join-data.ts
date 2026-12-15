import { supabase } from '@/lib/supabase';
import { Logger } from '@/lib/logger';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { TeamCategory, TeamFormat, TeamRole } from '@/lib/team-options';
import { pickTeamsMissingPlayers, type TeamMissingPlayers, type TeamRowForJoin } from '@/lib/team-join-missing';

export type TeamPreview = {
  id: string;
  name: string;
  zone: string;
  category: TeamCategory;
  preferred_format: TeamFormat;
  elo_rating: number;
  /** Escudo ya resuelto a URL absoluta. `null` si el club no cargo uno. */
  shieldUrl: string | null;
};

type TeamPreviewRow = Omit<TeamPreview, 'shieldUrl'> & { shield_url: string | null };

export async function findTeamByCode(code: string): Promise<TeamPreview | null> {
  const { data, error } = await supabase
    .from('teams')
    .select('id, name, zone, category, preferred_format, elo_rating, shield_url')
    .eq('invite_code', code)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!data) return null;

  const { shield_url, ...team } = data as TeamPreviewRow;
  return { ...team, shieldUrl: resolveShieldUrl(shield_url) };
}

/** Pedido de ingreso propio que el capitán todavía no respondió. */
export type MyPendingJoinRequest = { id: string; createdAt: string; team: TeamPreview };

/**
 * Mis pedidos sin responder, del más nuevo al más viejo (P3-52: 21 personas
 * repitieron el pedido en 7 días porque la pantalla no les mostraba que ya estaba
 * enviado). `updated_at` y no `created_at`: repetir un pedido rechazado reusa la fila.
 */
export async function fetchMyPendingJoinRequests(profileId: string): Promise<MyPendingJoinRequest[]> {
  const { data, error } = await supabase
    .from('team_join_requests')
    .select('id, updated_at, teams(id, name, zone, category, preferred_format, elo_rating, shield_url)')
    .eq('profile_id', profileId)
    .eq('status', 'PENDIENTE')
    .order('updated_at', { ascending: false });
  if (error) throw error;

  return ((data ?? []) as unknown as { id: string; updated_at: string; teams: TeamPreviewRow | null }[]).flatMap((row) => {
    if (!row.teams) return [];
    const { shield_url, ...team } = row.teams;
    return [{ id: row.id, createdAt: row.updated_at, team: { ...team, shieldUrl: resolveShieldUrl(shield_url) } }];
  });
}

/**
 * Cancela un pedido propio. Devuelve `false` si ya no estaba pendiente (el capitán
 * respondió justo antes): la política de la base solo deja borrar los PENDIENTE.
 */
export async function cancelJoinRequest(requestId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('team_join_requests')
    .delete()
    .eq('id', requestId)
    .eq('status', 'PENDIENTE')
    .select('id');
  if (error) throw error;
  return (data ?? []).length > 0;
}

export async function sendJoinRequest(
  teamId: string,
  profile: { id: string; full_name: string | null; username: string | null },
  teamName: string
): Promise<void> {
  const [{ data: memberData, error: memberError }, { data: existingRequest, error: requestReadError }] = await Promise.all([
    supabase.from('team_members').select('id').eq('team_id', teamId).eq('profile_id', profile.id).maybeSingle(),
    supabase.from('team_join_requests').select('id, status').eq('team_id', teamId).eq('profile_id', profile.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);

  if (memberError) throw memberError;
  if (requestReadError) throw requestReadError;

  if (memberData) {
    throw new Error('ALREADY_MEMBER');
  }

  if (existingRequest?.status === 'PENDIENTE') {
    throw new Error('REQUEST_PENDING');
  }

  const { data: requestRow, error } = await supabase
    .from('team_join_requests')
    .upsert(
      {
        team_id: teamId,
        profile_id: profile.id,
        status: 'PENDIENTE',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'team_id,profile_id' }
    )
    .select('id')
    .single();

  if (error) throw error;

  try {
    const managerRoles: TeamRole[] = ['CAPITAN', 'SUBCAPITAN'];
    const { data: managers, error: managersError } = await supabase
      .from('team_members')
      .select('profile_id')
      .eq('team_id', teamId)
      .in('role', managerRoles)
      .neq('profile_id', profile.id);

    if (managersError) throw managersError;

    const notificationsPayload = (managers ?? []).map((manager) => ({
      profile_id: manager.profile_id,
      type: 'SOLICITUD_UNION_EQUIPO' as const,
      title: 'Nueva solicitud de unión',
      body: `${profile.full_name ?? profile.username ?? 'Un jugador'} envió una solicitud para unirse a ${teamName}.`,
      data: {
        team_id: teamId,
        team_name: teamName,
        request_id: requestRow?.id ?? null,
        requester_profile_id: profile.id,
      },
    }));

    if (notificationsPayload.length > 0) {
      const { error: notificationsError } = await supabase.from('notifications').insert(notificationsPayload);
      if (notificationsError) throw notificationsError;
    }
  } catch (notificationError) {
    // R8: la solicitud SÍ quedó creada (el throw de arriba ya pasó). Lo que se
    // pierde es el aviso al capitán, o sea que la solicitud queda esperando en
    // una bandeja que nadie sabe que tiene algo.
    Logger.error('Error enviando notificación: solicitud de unión a equipo', {
      scope: 'team-join-data.requestToJoinTeam',
      teamId,
      requesterProfileId: profile.id,
      error: notificationError,
    });
  }
}

/**
 * Equipos de la zona a los que les faltan jugadores (embudo 10/12). Se miran
 * los 200 más nuevos de la zona: alcanza para llenar la lista y evita traer
 * todo el padrón en las zonas grandes. Ver `pickTeamsMissingPlayers`.
 */
export async function fetchTeamsMissingPlayers(zone: string, myProfileId: string, limit = 8): Promise<TeamMissingPlayers[]> {
  const { data: teams, error } = await supabase
    .from('teams')
    .select('id, name, zone, category, preferred_format, elo_rating, shield_url, created_at')
    .eq('zone', zone)
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  if (!teams || teams.length === 0) return [];

  const { data: members, error: membersError } = await supabase
    .from('team_members')
    .select('team_id, profile_id')
    .in('team_id', teams.map((t) => t.id));
  if (membersError) throw membersError;

  return pickTeamsMissingPlayers(teams as TeamRowForJoin[], members ?? [], myProfileId, limit).map((t) => ({
    ...t,
    shieldUrl: resolveShieldUrl(t.shieldUrl),
  }));
}
