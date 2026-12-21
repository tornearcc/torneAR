-- Reclamar un equipo cierra los «Soy yo» pendientes del jugador elegido (21/12/2026).
--
-- Caso real (La Mano de D10S): el capitán pidió «Soy yo» y enseguida reclamó el
-- equipo eligiéndose en el plantel. Quedó unido al jugador, pero el pedido siguió
-- PENDIENTE; al aprobarlo, resolve_tournament_player_claim respondía
-- ALREADY_LINKED y el pedido quedaba trabado en la pantalla del equipo.
--
-- Ahora, al reclamar con un jugador elegido:
--   · el pedido de quien reclama por ese jugador queda APROBADA;
--   · sus otros pedidos pendientes en el mismo equipo quedan RECHAZADA (ya eligió quién es);
--   · los pedidos de otras personas por ese jugador quedan RECHAZADA, con el
--     mismo aviso que manda resolve_tournament_player_claim al rechazar.
-- Y se limpian los pedidos que ya quedaron trabados.

create or replace function public.claim_tournament_team(p_code text, p_player_id uuid default null::uuid)
 returns uuid
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_me   uuid := public.current_profile_id();
  v_team public.teams%rowtype;
  v_name text;
  r      record;
begin
  if v_me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_team from public.teams
   where claim_code = upper(btrim(p_code)) and tournament_only
   for update;
  if v_team.id is null then raise exception 'INVALID_CLAIM_CODE'; end if;

  if p_player_id is not null then
    update public.tournament_players p set profile_id = v_me
      from public.tournament_entries e
     where p.id = p_player_id and e.id = p.entry_id and e.team_id = v_team.id and p.profile_id is null
    returning p.display_name into v_name;
    if not found then raise exception 'PLAYER_NOT_FOUND'; end if;

    -- Los «Soy yo» de quien reclama, en este equipo: el del jugador elegido se
    -- aprueba, los demás se cierran.
    update public.tournament_player_claims c
       set status = case when c.player_id = p_player_id then 'APROBADA' else 'RECHAZADA' end,
           resolved_by = v_me, resolved_at = now()
      from public.tournament_players p
      join public.tournament_entries e on e.id = p.entry_id
     where c.player_id = p.id and e.team_id = v_team.id
       and c.profile_id = v_me and c.status = 'PENDIENTE';

    -- Los de otras personas por el jugador elegido: ese nombre ya tiene dueño.
    for r in
      update public.tournament_player_claims c
         set status = 'RECHAZADA', resolved_by = v_me, resolved_at = now()
       where c.player_id = p_player_id and c.profile_id <> v_me and c.status = 'PENDIENTE'
      returning c.profile_id
    loop
      perform public.notify_tournament_profiles(array[r.profile_id],
        'Tu pedido no se aprobó',
        'No te aprobaron como ' || public.short_player_name(v_name) || '. Si es un error, hablá con el organizador.',
        'tornear://tournament/team/' || (select entry_id from public.tournament_players where id = p_player_id));
    end loop;
  end if;

  update public.teams set tournament_only = false, claim_code = null, updated_at = now() where id = v_team.id;
  insert into public.team_members (team_id, profile_id, role) values (v_team.id, v_me, 'CAPITAN');

  for r in
    select distinct d.tournament_id from public.tournament_entries e
      join public.tournament_divisions d on d.id = e.division_id where e.team_id = v_team.id
  loop
    perform public.notify_tournament_profiles(public.tournament_manager_ids(r.tournament_id),
      '🛡️ Reclamaron un equipo',
      v_team.name || ' ya está en TorneAR: su capitán lo reclamó con el código.',
      'tornear://organizer/' || r.tournament_id);
  end loop;
  return v_team.id;
end;
$function$;

-- Pedidos trabados: el jugador ya está unido. Si es a la misma persona, el
-- pedido se cumplió; si es a otra, ya no se puede aprobar.
update public.tournament_player_claims c
   set status = case when p.profile_id = c.profile_id then 'APROBADA' else 'RECHAZADA' end,
       resolved_at = now()
  from public.tournament_players p
 where p.id = c.player_id and p.profile_id is not null and c.status = 'PENDIENTE';
