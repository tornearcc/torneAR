import { supabase } from '@/lib/supabase';
import { TeamCategory, TeamFormat } from '@/lib/team-options';

// `fetchZones()` vivía acá y era un tercer camino para la misma query que
// `zones-data.ts`, sin caché. Quedó sin consumidores al unificar el selector;
// las zonas se piden con `fetchZoneCatalog()` / `fetchActiveZoneNames()`.

export type CreatedTeam = { id: string; name: string; inviteCode: string };

export async function createTeam(
  profileId: string,
  name: string,
  zone: string,
  category: TeamCategory,
  format: TeamFormat
): Promise<CreatedTeam> {
  const { data: teamData, error: teamError } = await supabase
    .from('teams')
    .insert({
      name,
      zone,
      category,
      preferred_format: format,
    })
    .select('id, name, invite_code')
    .single();

  if (teamError) throw teamError;

  const { error: memberError } = await supabase
    .from('team_members')
    .insert({
      team_id: teamData.id,
      profile_id: profileId,
      role: 'CAPITAN',
    });

  if (memberError) throw memberError;

  return { id: teamData.id, name: teamData.name, inviteCode: teamData.invite_code };
}
