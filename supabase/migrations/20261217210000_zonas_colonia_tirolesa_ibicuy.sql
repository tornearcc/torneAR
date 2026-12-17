-- ============================================================
-- Zonas Colonia Tirolesa (Córdoba) e Ibicuy (Entre Ríos) · 17/12/2026
-- ------------------------------------------------------------
-- Pedidas por DM (Colonia Tirolesa) y desde "Sumar una ciudad" (Ibicuy).
-- En producción ya existen (se cargaron junto con sus canchas); esto deja el
-- repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('Colonia Tirolesa', 'colonia-tirolesa'),
       ('Ibicuy', 'ibicuy')
ON CONFLICT DO NOTHING;
