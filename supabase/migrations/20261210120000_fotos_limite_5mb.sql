-- ============================================================
-- Fotos de perfil y escudos: límite de 2 MB → 5 MB · 10/12/2026
-- ------------------------------------------------------------
-- Del 03/12 al 10/12 fallaron 18 subidas por «exceeded the maximum allowed
-- size», casi todas PNG de Android (capturas de pantalla). El selector baja la
-- calidad de los JPEG (quality 0.5) pero a los PNG no los toca, y achicar la
-- imagen necesita expo-image-manipulator, que es nativo (va con la próxima
-- versión de las tiendas). Hasta entonces se sube el tope: hoy el promedio es
-- de ~370 KB y sólo el 12 % pasa de 1 MB, así que el costo es chico.
-- ============================================================

UPDATE storage.buckets
   SET file_size_limit = 5242880
 WHERE id IN ('avatars', 'shields');
