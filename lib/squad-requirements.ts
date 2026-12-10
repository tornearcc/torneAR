import { supabase } from '@/lib/supabase';
import { buildMembersToConfirm, DEFAULT_MEMBERS_TO_CONFIRM } from '@/lib/squad-rules';
import type { Database } from '@/types/supabase';

type TeamFormat = Database['public']['Enums']['team_format'];

/**
 * Cuántos miembros necesita un plantel para poder confirmar un partido, por
 * formato. Misma cuenta que `confirm_match_proposal`. Si las reglas no se
 * pueden leer, los valores de producción: es un dato para mostrar, no un permiso.
 */
export async function fetchMembersToConfirm(): Promise<Record<TeamFormat, number>> {
  const [{ data: rules, error }, { data: slotsRow }] = await Promise.all([
    supabase.from('format_rules').select('format, min_players_to_start'),
    supabase.from('app_settings').select('value').eq('key', 'confirm_guest_slots').maybeSingle(),
  ]);
  if (error || !rules) return { ...DEFAULT_MEMBERS_TO_CONFIRM };
  const guestSlots = slotsRow ? Number(slotsRow.value) : 1;
  return buildMembersToConfirm(rules, guestSlots);
}
