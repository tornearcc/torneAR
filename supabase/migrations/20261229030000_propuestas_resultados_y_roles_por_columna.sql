-- P3-71, primera parte. Alinea los permisos directos con lo que usa la app:
--   · match_results: la app solo inserta. Las correcciones van por función.
--   · match_participants: presencia e invitados van por función.
--   · match_proposals: directo solo se rechaza o se retira una pendiente;
--     aceptar es confirm_match_proposal.
--   · team_members: directo solo cambia el rol.
-- Las funciones SECURITY DEFINER no dependen de estos permisos.
--
-- Vuelta atrás:
--   grant update on public.match_results, public.match_proposals, public.team_members to authenticated;
--   grant insert (match_id, profile_id, team_id, is_guest), update (did_checkin, checkin_at)
--     on public.match_participants to authenticated;
--   y las dos políticas de match_proposals sin la condición de status (el check
--   de update, como en 20260728 o en knowledge/01b).

revoke update on public.match_results from authenticated;

revoke insert (match_id, profile_id, team_id, is_guest) on public.match_participants from authenticated;
revoke update (did_checkin, checkin_at) on public.match_participants from authenticated;

revoke update on public.team_members from authenticated;
grant update (role) on public.team_members to authenticated;

revoke update on public.match_proposals from authenticated;
grant update (status) on public.match_proposals to authenticated;

-- Mismas personas que antes; se suma la condición de estado. Como la única
-- columna editable es status, alcanza con revisar quién es en USING.
alter policy match_proposals_update_by_involved_admin on public.match_proposals
  using (status = 'PENDIENTE' and ((EXISTS ( SELECT 1
   FROM (team_members tm
     JOIN profiles p ON ((p.id = tm.profile_id)))
  WHERE ((tm.team_id = match_proposals.from_team_id) AND (p.auth_user_id = ( SELECT auth.uid() AS uid)) AND (tm.role = ANY (ARRAY['CAPITAN'::team_role, 'SUBCAPITAN'::team_role]))))) OR (EXISTS ( SELECT 1
   FROM (team_members tm
     JOIN profiles p ON ((p.id = tm.profile_id)))
  WHERE ((tm.team_id IN ( SELECT matches.team_a_id
           FROM matches
          WHERE (matches.id = match_proposals.match_id)
        UNION
         SELECT matches.team_b_id
           FROM matches
          WHERE (matches.id = match_proposals.match_id))) AND (tm.team_id <> match_proposals.from_team_id) AND (p.auth_user_id = ( SELECT auth.uid() AS uid)) AND (tm.role = ANY (ARRAY['CAPITAN'::team_role, 'SUBCAPITAN'::team_role])))))))
  with check (status = 'RECHAZADA');

alter policy match_proposals_insert_by_from_team_admin on public.match_proposals
  with check (status = 'PENDIENTE' and ((proposed_by = ( SELECT p.id
   FROM profiles p
  WHERE (p.auth_user_id = ( SELECT auth.uid() AS uid)))) AND (EXISTS ( SELECT 1
   FROM (team_members tm
     JOIN profiles p ON ((p.id = tm.profile_id)))
  WHERE ((tm.team_id = match_proposals.from_team_id) AND (p.auth_user_id = ( SELECT auth.uid() AS uid)) AND (tm.role = ANY (ARRAY['CAPITAN'::team_role, 'SUBCAPITAN'::team_role])))))));
