-- ============================================================================
-- Torneos, tanda 2: filtro de palabras en los campos que faltaban.
--
-- Ya lo tenían el nombre, la descripción, los premios y el reglamento del
-- torneo, y el nombre de los jugadores. Se suman contacto, Instagram, sponsors,
-- divisiones, fases, fechas y el motivo de las sanciones. Mismo trigger
-- (`enforce_clean_text`, 20260911160000): responde CONTENT_BLOCKED, que la app
-- ya traduce. No se revisan los datos viejos.
-- ============================================================================

drop trigger if exists tournaments_clean_text on public.tournaments;
create trigger tournaments_clean_text
  before insert or update of name, description, prizes, rules_text, contact, instagram, sponsors on public.tournaments
  for each row execute function public.enforce_clean_text('name', 'description', 'prizes', 'rules_text', 'contact', 'instagram', 'sponsors');

create trigger tournament_divisions_clean_text before insert or update of name on public.tournament_divisions
  for each row execute function public.enforce_clean_text('name');
create trigger tournament_stages_clean_text before insert or update of name on public.tournament_stages
  for each row execute function public.enforce_clean_text('name');
create trigger tournament_rounds_clean_text before insert or update of name on public.tournament_rounds
  for each row execute function public.enforce_clean_text('name');
create trigger tournament_sanctions_clean_text before insert or update of reason on public.tournament_sanctions
  for each row execute function public.enforce_clean_text('reason');
