-- ============================================================
-- Zona Malvinas Argentinas (Córdoba) · 28/12/2026
-- ------------------------------------------------------------
-- Pedida desde la app el 26/12. «Malvinas Argentinas» a secas es la de Buenos Aires.
-- En producción ya existe (se cargó junto con sus 7 canchas,
-- archivo/scraping-canchas/sql/zona_malvinas_argentinas_cordoba_2026-12-28-*.sql);
-- esto deja el repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('Malvinas Argentinas (Córdoba)', 'malvinas-argentinas-cordoba')
ON CONFLICT DO NOTHING;
