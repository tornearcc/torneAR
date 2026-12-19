-- ============================================================
-- Zona Puerto Santa Cruz (Santa Cruz) · 19/12/2026
-- ------------------------------------------------------------
-- Pedida por mensaje. En producción ya existe (se cargó junto con sus 2 canchas,
-- archivo/scraping-canchas/sql/zona_puerto_santa_cruz_2026-12-19-*.sql); esto deja
-- el repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('Puerto Santa Cruz', 'puerto-santa-cruz')
ON CONFLICT DO NOTHING;
