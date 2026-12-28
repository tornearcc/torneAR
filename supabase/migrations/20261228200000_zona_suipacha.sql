-- ============================================================
-- Zona Suipacha (Buenos Aires) · 28/12/2026
-- ------------------------------------------------------------
-- Pedida por mensaje. En producción ya existe (se cargó junto con sus
-- 5 canchas, archivo/scraping-canchas/sql/zona_suipacha_2026-12-28-*.sql);
-- esto deja el repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('Suipacha', 'suipacha')
ON CONFLICT DO NOTHING;
