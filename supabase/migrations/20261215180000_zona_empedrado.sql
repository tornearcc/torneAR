-- ============================================================
-- Zona Empedrado (Corrientes) · 15/12/2026
-- ------------------------------------------------------------
-- Pedida desde "Sumar una cancha". En producción ya existe (se cargó junto con
-- sus 4 canchas al resolver los pedidos); esto deja el repo igual que la base.
-- ============================================================

INSERT INTO public.zones (name, slug)
VALUES ('Empedrado', 'empedrado')
ON CONFLICT DO NOTHING;
