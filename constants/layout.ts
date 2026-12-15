/**
 * Anchos máximos en tablet, siempre centrados. `TABLE_WIDTH` es para el
 * contenido cuando el margen lateral lo pone el contenedor (`px-4`) y
 * `PADDED_WIDTH` cuando el margen de 16 va en el mismo contenido: en los dos
 * casos el borde del texto queda alineado con el título de `SecondaryHeader`.
 */
export const TABLE_WIDTH = { width: '100%', maxWidth: 720, alignSelf: 'center' } as const;
export const PADDED_WIDTH = { width: '100%', maxWidth: 752, alignSelf: 'center' } as const;

/** Registro y otras pantallas de un solo formulario corto. */
export const FORM_WIDTH = { width: '100%', maxWidth: 480, alignSelf: 'center' } as const;
