import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { fitWithin } from '@/lib/image-size';

/** Lado mayor de avatares y escudos: se muestran a 40-120 px (P3-24). */
export const UPLOAD_MAX_SIDE = 512;

type PickedImage = { uri: string; width: number; height: number; mimeType?: string | null };

/**
 * Achica la foto elegida a `UPLOAD_MAX_SIDE` px de lado mayor y la guarda como
 * JPEG al 0,8. Si ya entra, la devuelve como vino. Antes de esta build el único
 * recurso era bajar la calidad del picker a 0,5 (los avatares promediaban
 * 441 KB al 24/11 para mostrarse a menos de 120 px).
 */
export async function resizeForUpload(image: PickedImage): Promise<{ uri: string; mimeType: string }> {
  const target = fitWithin(image.width, image.height, UPLOAD_MAX_SIDE);
  if (!target) return { uri: image.uri, mimeType: image.mimeType ?? 'image/jpeg' };

  const rendered = await ImageManipulator.manipulate(image.uri).resize(target).renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return { uri: saved.uri, mimeType: 'image/jpeg' };
}
