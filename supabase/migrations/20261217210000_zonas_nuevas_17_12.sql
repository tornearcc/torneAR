-- ============================================================
-- Zonas Colonia Tirolesa (Córdoba), Ibicuy (Entre Ríos) y Comandante Fontana (Formosa) · 17/12/2026
-- ------------------------------------------------------------
-- Pedidas por DM (Colonia Tirolesa, Comandante Fontana) y desde "Sumar una ciudad" (Ibicuy).
-- En producción ya existen (se cargaron junto con sus canchas); esto deja el
-- repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('Colonia Tirolesa', 'colonia-tirolesa'),
       ('Ibicuy', 'ibicuy'),
       ('Comandante Fontana', 'comandante-fontana')
ON CONFLICT DO NOTHING;
