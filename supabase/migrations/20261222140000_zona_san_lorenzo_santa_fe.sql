-- ============================================================
-- Zona San Lorenzo (Santa Fe) · 22/12/2026
-- ------------------------------------------------------------
-- Pedida por mensaje. En producción ya existe (se cargó junto con sus 18 canchas,
-- archivo/scraping-canchas/sql/zona_san_lorenzo_santa_fe_2026-12-22-*.sql); esto deja
-- el repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('San Lorenzo (Santa Fe)', 'san-lorenzo-santa-fe')
ON CONFLICT DO NOTHING;
