import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildVenueRequestInsert,
  createVenueRequest,
  fetchMyVenueRequests,
} from './venue-requests-api';

/** Cadena de PostgREST mínima: cada método devuelve la cadena y `then` resuelve el resultado. */
function chain(result: { data: unknown; error: unknown }) {
  const c: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order', 'limit', 'insert']) {
    c[m] = vi.fn(() => c);
  }
  c.maybeSingle = vi.fn(() => Promise.resolve(result));
  c.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return c;
}

const { supabaseMock } = vi.hoisted(() => ({ supabaseMock: { from: vi.fn() } }));
vi.mock('@/lib/supabase', () => ({ supabase: supabaseMock }));
vi.mock('@/lib/logger', () => ({ Logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
});

const court = {
  kind: 'CANCHA' as const,
  name: ' El Predio ',
  formats: ['FUTBOL_5' as const, 'FUTBOL_6' as const],
  zone: 'Palermo',
  location: { source: 'GPS' as const, lat: -34.58, lng: -58.43 },
  notes: '  frente a la plaza ',
};

describe('buildVenueRequestInsert', () => {
  it('arma una cancha con GPS', () => {
    expect(buildVenueRequestInsert(court, 'z1')).toEqual({
      kind: 'CANCHA',
      name: 'El Predio',
      zone_id: 'z1',
      formats: ['FUTBOL_5', 'FUTBOL_6'],
      lat: -34.58,
      lng: -58.43,
      location_source: 'GPS',
      maps_url: null,
      province: null,
      notes: 'frente a la plaza',
    });
  });

  it('arma una cancha con link, sin coordenadas', () => {
    const row = buildVenueRequestInsert(
      { ...court, notes: '', location: { source: 'MAPS_LINK', mapsUrl: ' https://maps.app.goo.gl/x ' } },
      'z1',
    );
    expect(row).toMatchObject({
      location_source: 'MAPS_LINK',
      maps_url: 'https://maps.app.goo.gl/x',
      lat: null,
      lng: null,
      notes: null,
    });
  });

  it('arma una ciudad sin zona ni formatos', () => {
    expect(buildVenueRequestInsert({ kind: 'CIUDAD', name: 'Recreo', province: 'Catamarca' }, null)).toEqual({
      kind: 'CIUDAD',
      name: 'Recreo',
      province: 'Catamarca',
      zone_id: null,
      formats: [],
      lat: null,
      lng: null,
      location_source: null,
      maps_url: null,
      notes: null,
    });
  });
});

describe('createVenueRequest', () => {
  it('pide elegir una zona de la lista si la zona no existe', async () => {
    supabaseMock.from.mockReturnValueOnce(chain({ data: null, error: null }));
    await expect(createVenueRequest(court)).resolves.toEqual({
      ok: false,
      message: 'Elegí una zona de la lista.',
    });
    expect(supabaseMock.from).toHaveBeenCalledTimes(1);
  });

  it('inserta con el id de la zona', async () => {
    const insertChain = chain({ data: null, error: null });
    supabaseMock.from
      .mockReturnValueOnce(chain({ data: { id: 'z1' }, error: null }))
      .mockReturnValueOnce(insertChain);
    await expect(createVenueRequest(court)).resolves.toEqual({ ok: true });
    expect(supabaseMock.from).toHaveBeenLastCalledWith('venue_requests');
    expect(insertChain.insert).toHaveBeenCalledWith(expect.objectContaining({ zone_id: 'z1', name: 'El Predio' }));
  });

  it('explica el límite de 5 pendientes', async () => {
    supabaseMock.from
      .mockReturnValueOnce(chain({ data: { id: 'z1' }, error: null }))
      .mockReturnValueOnce(
        chain({ data: null, error: { message: 'VENUE_REQUEST_LIMIT: ya tenés 5 pedidos pendientes' } }),
      );
    await expect(createVenueRequest(court)).resolves.toEqual({
      ok: false,
      message: 'Ya tenés 5 pedidos esperando revisión. Te avisamos apenas los resolvamos.',
    });
  });

  it('una ciudad no busca zona', async () => {
    supabaseMock.from.mockReturnValueOnce(chain({ data: null, error: null }));
    await expect(
      createVenueRequest({ kind: 'CIUDAD', name: 'Recreo', province: 'Catamarca' }),
    ).resolves.toEqual({ ok: true });
    expect(supabaseMock.from).toHaveBeenCalledWith('venue_requests');
    expect(supabaseMock.from).toHaveBeenCalledTimes(1);
  });
});

describe('fetchMyVenueRequests', () => {
  it('mapea las filas', async () => {
    supabaseMock.from.mockReturnValueOnce(
      chain({
        data: [
          {
            id: 'r1',
            kind: 'CANCHA',
            name: 'El Predio',
            status: 'YA_EXISTIA',
            reject_reason: null,
            created_at: '2026-12-10T12:00:00Z',
            venue: { name: 'Predio Palermo' },
            zone: { name: 'Palermo' },
          },
        ],
        error: null,
      }),
    );
    await expect(fetchMyVenueRequests()).resolves.toEqual([
      {
        id: 'r1',
        kind: 'CANCHA',
        name: 'El Predio',
        status: 'YA_EXISTIA',
        rejectReason: null,
        venueName: 'Predio Palermo',
        zoneName: 'Palermo',
        createdAt: '2026-12-10T12:00:00Z',
      },
    ]);
  });
});
