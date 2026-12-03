-- ============================================================
-- Tipos de notificación para la negociación del partido — sólo el ALTER TYPE
-- 2026-12-03
-- ------------------------------------------------------------
-- Las usa 20261203180100. La app ya las sabe abrir: todo tipo sin ruta propia
-- que traiga `match_id` va al detalle del partido (app/notifications.tsx).
--
-- ⚠️ Va sola: Postgres no deja usar un valor de enum recién agregado dentro de
-- la misma transacción.
-- ============================================================

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'PROPUESTA_PARTIDO';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'MENSAJE_PARTIDO';
