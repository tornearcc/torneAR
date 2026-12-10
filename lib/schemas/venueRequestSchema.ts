import * as z from 'zod';
import { TEAM_FORMATS } from '@/lib/ranking-params';

/**
 * Pedido de una cancha o una ciudad que falta («Sumar una cancha», 10/12).
 * Los mismos límites viven en la base (`venue_requests`, 20261210190000).
 */

export const PROVINCES = [
  'Buenos Aires', 'CABA', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes',
  'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones',
  'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe',
  'Santiago del Estero', 'Tierra del Fuego', 'Tucumán',
] as const;
export type Province = (typeof PROVINCES)[number];

export const VENUE_REQUEST_NOTES_MAX = 300;

const GOOGLE_MAPS_URL_RE =
  /^https:\/\/(maps\.app\.goo\.gl|goo\.gl|(www\.)?google\.com(\.ar)?|maps\.google\.com)\//;

/** Solo links `https` de Google Maps; el mismo patrón que el check de la base. */
export function isGoogleMapsUrl(url: string): boolean {
  return GOOGLE_MAPS_URL_RE.test(url.trim());
}

const name = z
  .string()
  .trim()
  .min(2, 'Escribí el nombre')
  .max(80, 'El nombre puede tener hasta 80 caracteres');

const notes = z
  .string()
  .max(VENUE_REQUEST_NOTES_MAX, `Las notas pueden tener hasta ${VENUE_REQUEST_NOTES_MAX} caracteres`)
  .optional();

const location = z.discriminatedUnion('source', [
  z.object({ source: z.literal('GPS'), lat: z.number(), lng: z.number() }),
  z.object({
    source: z.literal('MAPS_LINK'),
    mapsUrl: z.string().trim().refine(isGoogleMapsUrl, 'Pegá un link de Google Maps'),
  }),
]);

export const venueRequestSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('CANCHA'),
    name,
    formats: z.array(z.enum(TEAM_FORMATS)).min(1, 'Elegí al menos un formato'),
    zone: z.string().trim().min(1, 'Elegí la zona'),
    location,
    notes,
  }),
  z.object({
    kind: z.literal('CIUDAD'),
    name,
    province: z.enum(PROVINCES, 'Elegí la provincia'),
    notes,
  }),
]);

export type VenueRequestInput = z.infer<typeof venueRequestSchema>;
export type VenueRequestLocation = z.infer<typeof location>;
