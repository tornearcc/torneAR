-- El alta del perfil pasa solo por save_own_profile(). Se alinean los
-- permisos de la tabla con lo que usan la app y la web.
-- Vuelta atrás: grant insert on public.profiles to authenticated;

revoke insert on public.profiles from authenticated;
