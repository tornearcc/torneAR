-- ============================================================
-- Zona Adelia María (Córdoba) · 20/12/2026
-- ------------------------------------------------------------
-- Pedida por mensaje. En producción ya existe (se cargó junto con sus 5 canchas,
-- archivo/scraping-canchas/sql/pedidos_y_zona_adelia_maria_2026-12-20-*.sql); esto deja
-- el repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('Adelia María', 'adelia-maria')
ON CONFLICT DO NOTHING;
