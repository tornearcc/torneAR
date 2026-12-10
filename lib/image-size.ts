/**
 * Tamaño al que hay que achicar una foto para que su lado mayor no pase de
 * `max`, respetando la proporción. Devuelve `null` si no hace falta achicar
 * (ya entra) o si no se conoce el tamaño: nunca agranda. P3-24.
 */
export function fitWithin(
  width: number,
  height: number,
  max: number,
): { width: number; height: number } | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const longest = Math.max(width, height);
  if (longest <= max) return null;
  const scale = max / longest;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
