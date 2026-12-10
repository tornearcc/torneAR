import { supabase } from '@/lib/supabase';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { Logger } from '@/lib/logger';
import type { VenueRequestInput } from '@/lib/schemas/venueRequestSchema';
import type { TablesInsert } from '@/types/supabase';

/**
 * Pedidos de canchas y ciudades («Sumar una cancha», 10/12). La app solo
 * crea pedidos y lee los propios (RLS); los resuelve el panel con RPCs admin_*.
 */

export type VenueRequestStatus = 'PENDIENTE' | 'APROBADO' | 'YA_EXISTIA' | 'RECHAZADO';

export interface MyVenueRequest {
  id: string;
  kind: 'CANCHA' | 'CIUDAD';
  name: string;
  status: VenueRequestStatus;
  rejectReason: string | null;
  venueName: string | null;
  zoneName: string | null;
  createdAt: string;
}

export type CreateVenueRequestResult = { ok: true } | { ok: false; message: string };

const LIMIT_MESSAGE = 'Ya tenés 5 pedidos esperando revisión. Te avisamos apenas los resolvamos.';

function cleanNotes(notes: string | undefined): string | null {
  const t = notes?.trim();
  return t ? t : null;
}

/** La fila a insertar. `profile_id` lo pone la base (default `current_profile_id()`). */
export function buildVenueRequestInsert(
  input: VenueRequestInput,
  zoneId: string | null,
): TablesInsert<'venue_requests'> {
  if (input.kind === 'CIUDAD') {
    return {
      kind: 'CIUDAD',
      name: input.name.trim(),
      province: input.province,
      zone_id: null,
      formats: [],
      lat: null,
      lng: null,
      location_source: null,
      maps_url: null,
      notes: cleanNotes(input.notes),
    };
  }

  const gps = input.location.source === 'GPS' ? input.location : null;
  return {
    kind: 'CANCHA',
    name: input.name.trim(),
    zone_id: zoneId,
    formats: input.formats,
    lat: gps ? gps.lat : null,
    lng: gps ? gps.lng : null,
    location_source: input.location.source,
    maps_url: input.location.source === 'MAPS_LINK' ? input.location.mapsUrl.trim() : null,
    province: null,
    notes: cleanNotes(input.notes),
  };
}

export async function createVenueRequest(input: VenueRequestInput): Promise<CreateVenueRequestResult> {
  let zoneId: string | null = null;

  if (input.kind === 'CANCHA') {
    const { data: zone, error: zoneError } = await supabase
      .from('zones')
      .select('id')
      .eq('name', input.zone.trim())
      .maybeSingle();
    if (zoneError) {
      return { ok: false, message: getGenericSupabaseErrorMessage(zoneError) };
    }
    if (!zone) return { ok: false, message: 'Elegí una zona de la lista.' };
    zoneId = zone.id;
  }

  const { error } = await supabase.from('venue_requests').insert(buildVenueRequestInsert(input, zoneId));

  if (error) {
    if (error.message?.includes('VENUE_REQUEST_LIMIT')) return { ok: false, message: LIMIT_MESSAGE };
    Logger.warn('No se pudo crear el pedido de cancha o ciudad', { scope: 'createVenueRequest', error });
    return { ok: false, message: getGenericSupabaseErrorMessage(error) };
  }

  Logger.info('Pedido de cancha o ciudad creado', { event: 'venue_request_created', kind: input.kind });
  return { ok: true };
}

/** Los pedidos propios, más nuevos primero (RLS deja ver solo los del usuario). */
export async function fetchMyVenueRequests(): Promise<MyVenueRequest[]> {
  const { data, error } = await supabase
    .from('venue_requests')
    .select('id, kind, name, status, reject_reason, created_at, venue:venues(name), zone:zones(name)')
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind as MyVenueRequest['kind'],
    name: row.name,
    status: row.status as VenueRequestStatus,
    rejectReason: row.reject_reason,
    venueName: row.venue?.name ?? null,
    zoneName: row.zone?.name ?? null,
    createdAt: row.created_at,
  }));
}
