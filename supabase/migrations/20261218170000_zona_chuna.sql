-- ============================================================
-- Zona Chuña (Córdoba) · 18/12/2026
-- ------------------------------------------------------------
-- Pedida por DM. En producción ya existe (se cargó junto con su cancha,
-- archivo/scraping-canchas/sql/zona_chuna_2026-12-18-*.sql); esto deja el
-- repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('Chuña', 'chuna')
ON CONFLICT DO NOTHING;
