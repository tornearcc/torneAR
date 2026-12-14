-- ============================================================
-- Zonas Chapadmalal (Buenos Aires) y Rodeo del Medio (Mendoza) · 14/12/2026
-- ------------------------------------------------------------
-- Pedidas desde "Sumar una cancha". Rodeo del Medio cubre también Colonia Bombal.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES
  ('Chapadmalal', 'chapadmalal'),
  ('Rodeo del Medio', 'rodeo-del-medio')
ON CONFLICT DO NOTHING;
