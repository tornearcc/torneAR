-- ============================================================
-- Torneos, etapa 2 — un partido de la llave no se borra suelto
-- ============================================================
-- Borrarlo dejaría el casillero con sus equipos y sin partido. Para rehacer la
-- llave está «Volver a armar» (create_bracket).
-- ============================================================

create or replace function public.delete_tournament_match(p_match_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_tournament uuid;
begin
  select tournament_id into v_tournament from public.matches where id = p_match_id;
  if v_tournament is null then raise exception 'MATCH_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_tournament, 'ADMINISTRADOR');
  if public.match_has_result(p_match_id) then raise exception 'MATCH_HAS_RESULT'; end if;
  if exists (select 1 from public.tournament_bracket_slots where match_id = p_match_id) then
    raise exception 'BRACKET_MATCH';
  end if;
  delete from public.matches where id = p_match_id;
end;
$$;
