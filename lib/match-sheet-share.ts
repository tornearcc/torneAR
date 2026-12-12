import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Logger } from '@/lib/logger';
import { buildMatchSheetsPdf, sheetFileName } from '@/lib/match-sheet';
import { getMatchSheets } from '@/lib/tournaments-api';

/**
 * Arma el PDF con las planillas y abre el menú del teléfono, desde donde se
 * imprime, se guarda o se manda. En web lo descarga.
 *
 * El archivo lleva DNI: va a la caché y cada vez se borra el anterior, para que
 * no se acumulen copias en el teléfono. Devuelve el mensaje de error, o null.
 */
export async function shareMatchSheets(matchIds: string[]): Promise<string | null> {
  const r = await getMatchSheets(matchIds);
  if (r.error !== null) return r.error;
  try {
    const bytes = await buildMatchSheetsPdf(r.data);
    const name = sheetFileName(r.data);
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return null;
    }
    if (!(await Sharing.isAvailableAsync())) return 'Este teléfono no permite compartir archivos.';
    const dir = new Directory(Paths.cache, 'match-sheets');
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true });
    const file = new File(dir, name);
    file.create();
    file.write(bytes);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Imprimir o compartir la planilla' });
    return null;
  } catch (error) {
    Logger.error('No se pudo armar la planilla', { scope: 'match-sheet-share', matches: matchIds.length, error: String(error) });
    return 'No se pudo armar la planilla. Probá de nuevo.';
  }
}
