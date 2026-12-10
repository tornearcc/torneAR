-- ============================================================
-- Zonas La Falda (Córdoba), El Manantial (Tucumán) y Roque Pérez (Buenos Aires) · 10/12/2026
-- ------------------------------------------------------------
-- Pedidas por DM de Instagram entre el 03/12 y el 04/12. Sigue a 20261210120000.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES
  ('La Falda', 'la-falda'),
  ('El Manantial', 'el-manantial'),
  ('Roque Pérez', 'roque-perez')
ON CONFLICT DO NOTHING;
