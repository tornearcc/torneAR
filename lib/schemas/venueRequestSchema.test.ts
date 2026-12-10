import { describe, expect, it } from 'vitest';
import { isGoogleMapsUrl, PROVINCES, venueRequestSchema } from './venueRequestSchema';

const court = {
  kind: 'CANCHA' as const,
  name: 'El Predio',
  formats: ['FUTBOL_5' as const],
  zone: 'Palermo',
  location: { source: 'GPS' as const, lat: -34.58, lng: -58.43 },
};

describe('venueRequestSchema', () => {
  it('acepta una cancha con GPS', () => {
    expect(venueRequestSchema.safeParse(court).success).toBe(true);
  });

  it('acepta una cancha con link de Maps', () => {
    const r = venueRequestSchema.safeParse({
      ...court,
      location: { source: 'MAPS_LINK', mapsUrl: 'https://maps.app.goo.gl/AbC123' },
    });
    expect(r.success).toBe(true);
  });

  it('rechaza un link que no es de Google Maps', () => {
    const r = venueRequestSchema.safeParse({
      ...court,
      location: { source: 'MAPS_LINK', mapsUrl: 'https://evil.com/maps' },
    });
    expect(r.success).toBe(false);
  });

  it('rechaza una cancha sin formatos', () => {
    expect(venueRequestSchema.safeParse({ ...court, formats: [] }).success).toBe(false);
  });

  it('rechaza notas de más de 300 caracteres', () => {
    expect(venueRequestSchema.safeParse({ ...court, notes: 'a'.repeat(301) }).success).toBe(false);
    expect(venueRequestSchema.safeParse({ ...court, notes: 'a'.repeat(300) }).success).toBe(true);
  });

  it('rechaza un nombre de una letra', () => {
    expect(venueRequestSchema.safeParse({ ...court, name: ' a ' }).success).toBe(false);
  });

  it('rechaza una cancha sin zona', () => {
    expect(venueRequestSchema.safeParse({ ...court, zone: '' }).success).toBe(false);
  });

  it('acepta una ciudad con provincia y la rechaza sin provincia', () => {
    expect(
      venueRequestSchema.safeParse({ kind: 'CIUDAD', name: 'Recreo', province: 'Catamarca' }).success,
    ).toBe(true);
    expect(venueRequestSchema.safeParse({ kind: 'CIUDAD', name: 'Recreo' }).success).toBe(false);
  });
});

describe('PROVINCES', () => {
  it('tiene las 24 jurisdicciones', () => {
    expect(PROVINCES).toHaveLength(24);
    expect(PROVINCES).toContain('CABA');
    expect(PROVINCES).toContain('Tierra del Fuego');
  });
});

describe('isGoogleMapsUrl', () => {
  it.each([
    'https://maps.app.goo.gl/AbC123',
    'https://goo.gl/maps/xyz',
    'https://www.google.com/maps/@-34.6,-58.4,17z',
    'https://google.com/maps/place/x',
    'https://maps.google.com/?q=-34.6,-58.4',
    'https://www.google.com.ar/maps/place/x',
  ])('acepta %s', (url) => {
    expect(isGoogleMapsUrl(url)).toBe(true);
  });

  it.each([
    'http://maps.app.goo.gl/x',
    'https://evil.com/maps.app.goo.gl',
    'https://maps.app.goo.gl.evil.com/x',
    'maps.app.goo.gl/x',
    '',
  ])('rechaza %s', (url) => {
    expect(isGoogleMapsUrl(url)).toBe(false);
  });
});
