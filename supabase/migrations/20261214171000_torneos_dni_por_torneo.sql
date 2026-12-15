-- ============================================================================
-- Torneos, tanda 2: el DNI se usa solo en los torneos que lo tienen prendido.
--
-- Decisión de Agustín (14/12): solo para La Mano de D10S, que lo pidió. En el
-- resto el campo no aparece y la base rechaza la carga, también desde una app
-- vieja. No hay pantalla para prenderlo: se cambia por SQL, a propósito.
-- Los DNI que ya estén cargados en otros torneos no se borran, pero dejan de
-- leerse.
-- ============================================================================

alter table public.tournaments add column documents_enabled boolean not null default false;
comment on column public.tournaments.documents_enabled is
  'Si el staff puede cargar y ver el DNI de los jugadores. Se prende solo por SQL.';

update public.tournaments set documents_enabled = true
 where name = 'Torneo La Mano de D10S' and not is_demo;

-- Para la pantalla del plantel: si muestra el campo DNI.
create or replace function public.entry_documents_enabled(p_entry_id uuid)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_tournament uuid := public.entry_tournament(p_entry_id);
begin
  perform public.assert_tournament_staff(v_tournament, 'ADMINISTRADOR');
  return (select t.documents_enabled from public.tournaments t where t.id = v_tournament);
end;
$$;
revoke all on function public.entry_documents_enabled(uuid) from public, anon, authenticated;
grant execute on function public.entry_documents_enabled(uuid) to authenticated;

create or replace function public.trg_guard_player_document()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.tournament_players p
      join public.tournaments t on t.id = public.entry_tournament(p.entry_id)
     where p.id = new.player_id and t.documents_enabled) then
    raise exception 'DOCUMENTS_DISABLED';
  end if;
  return new;
end;
$$;
revoke all on function public.trg_guard_player_document() from public, anon, authenticated;
create trigger guard_player_document before insert or update of document on public.tournament_player_documents
  for each row execute function public.trg_guard_player_document();

-- Mismo cuerpo que 20261212126000, más el chequeo del torneo.
create or replace function public.get_entry_documents(p_entry_id uuid)
returns table (player_id uuid, document text)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  return query
    select d.player_id, d.document
      from public.tournament_player_documents d
      join public.tournament_players p on p.id = d.player_id
      join public.tournaments t on t.id = public.entry_tournament(p.entry_id)
     where p.entry_id = p_entry_id and t.documents_enabled;
end;
$$;

create or replace function public.entry_sheet_players(p_entry_id uuid, p_match_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', p.display_name, 'shirt_number', p.shirt_number,
           'document', case when t.documents_enabled then doc.document end,
           'suspended', sus.player_id is not null)
           order by p.shirt_number nulls last, p.display_name), '[]'::jsonb)
    from public.tournament_players p
    join public.tournaments t on t.id = public.entry_tournament(p.entry_id)
    left join public.tournament_player_documents doc on doc.player_id = p.id
    left join public.get_match_suspended_players(p_match_id) sus on sus.player_id = p.id
   where p.entry_id = p_entry_id;
$$;
