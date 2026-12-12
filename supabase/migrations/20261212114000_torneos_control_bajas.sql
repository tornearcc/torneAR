-- ============================================================================
-- Torneos · etapa 3 · tarea 5: bajas, reemplazos y expulsión.
-- Plan: docs/superpowers/plans/2026-12-11-torneos-etapa-3.md
--
-- Cuando un equipo se va, el staff elige qué pasa con sus partidos pendientes:
--   ANULAR     → se anulan (en la llave no se puede dejar un cruce sin ganador:
--                ahí pasa el rival, como en PERDER);
--   PERDER     → WO para el rival;
--   REEMPLAZAR → otro equipo ya anotado en la división, sin partidos, toma su
--                zona, sus partidos pendientes y sus cupos en la llave.
-- Lo jugado queda como está. La expulsión es un retiro con PERDER que además
-- queda registrado en las sanciones.
-- ============================================================================

alter type public.tournament_entry_status add value if not exists 'REEMPLAZADO';

alter table public.tournament_entries
  add column replaced_by uuid references public.tournament_entries(id) on delete set null,
  add column withdraw_reason text;

drop function public.withdraw_tournament_entry(uuid);

create or replace function public.withdraw_tournament_entry(
  p_entry_id uuid, p_mode text default 'ANULAR', p_replacement_entry_id uuid default null, p_reason text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_e   public.tournament_entries%rowtype;
  v_r   public.tournament_entries%rowtype;
  m     record;
begin
  select * into v_e from public.tournament_entries where id = p_entry_id for update;
  if v_e.id is null then raise exception 'ENTRY_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  if p_mode not in ('ANULAR','PERDER','REEMPLAZAR') then raise exception 'INVALID_MODE'; end if;
  if v_e.status <> 'ACEPTADO' then
    update public.tournament_entries set status = 'RETIRADO', withdraw_reason = nullif(btrim(coalesce(p_reason, '')), '')
     where id = p_entry_id;
    return;
  end if;

  if p_mode = 'REEMPLAZAR' then
    if p_replacement_entry_id is null then raise exception 'REPLACEMENT_REQUIRED'; end if;
    select * into v_r from public.tournament_entries where id = p_replacement_entry_id for update;
    if v_r.id is null or v_r.id = v_e.id or v_r.division_id <> v_e.division_id or v_r.status <> 'ACEPTADO' then
      raise exception 'REPLACEMENT_INVALID';
    end if;
    if exists (select 1 from public.matches where division_id = v_e.division_id and v_r.team_id in (team_a_id, team_b_id))
       or exists (select 1 from public.tournament_bracket_slots s join public.tournament_stages st on st.id = s.stage_id
                   where st.division_id = v_e.division_id and v_r.team_id in (s.team_a_id, s.team_b_id)) then
      raise exception 'REPLACEMENT_HAS_MATCHES';
    end if;

    update public.tournament_entries set group_label = v_e.group_label where id = v_r.id;
    update public.matches set team_a_id = v_r.team_id
     where division_id = v_e.division_id and team_a_id = v_e.team_id and status in ('PENDIENTE','CONFIRMADO');
    update public.matches set team_b_id = v_r.team_id
     where division_id = v_e.division_id and team_b_id = v_e.team_id and status in ('PENDIENTE','CONFIRMADO');
    update public.tournament_bracket_slots s set team_a_id = v_r.team_id
      from public.tournament_stages st
     where st.id = s.stage_id and st.division_id = v_e.division_id and s.team_a_id = v_e.team_id
       and (s.match_id is null or exists (select 1 from public.matches mm where mm.id = s.match_id and mm.status in ('PENDIENTE','CONFIRMADO')));
    update public.tournament_bracket_slots s set team_b_id = v_r.team_id
      from public.tournament_stages st
     where st.id = s.stage_id and st.division_id = v_e.division_id and s.team_b_id = v_e.team_id
       and (s.match_id is null or exists (select 1 from public.matches mm where mm.id = s.match_id and mm.status in ('PENDIENTE','CONFIRMADO')));
    update public.tournament_entries
       set status = 'REEMPLAZADO', replaced_by = v_r.id, withdraw_reason = nullif(btrim(coalesce(p_reason, '')), '')
     where id = p_entry_id;
    return;
  end if;

  perform set_config('tornear.silent_match_notifications', 'on', true);
  for m in
    select mm.id, mm.team_a_id, coalesce(bool_or(st.kind = 'LLAVE'), false) is_bracket
      from public.matches mm
      left join public.tournament_rounds r on r.id = mm.round_id
      left join public.tournament_stages st on st.id = r.stage_id
     where mm.division_id = v_e.division_id and v_e.team_id in (mm.team_a_id, mm.team_b_id)
       and mm.status in ('PENDIENTE','CONFIRMADO')
     group by mm.id, mm.team_a_id, mm.scheduled_at
     order by mm.scheduled_at nulls last
  loop
    if p_mode = 'ANULAR' and not m.is_bracket then
      update public.matches set status = 'CANCELADO' where id = m.id;
      insert into public.tournament_result_log (match_id, action, payload, actor)
      values (m.id, 'ANULACION', jsonb_build_object('reason', 'BAJA', 'entry_id', p_entry_id), public.current_profile_id());
    else
      perform public.load_tournament_result(m.id, 0, 0, '[]'::jsonb,
        case when m.team_a_id = v_e.team_id then 'B' else 'A' end, null, null, 'CARGA',
        jsonb_build_object('reason', 'BAJA', 'entry_id', p_entry_id), public.current_profile_id());
    end if;
  end loop;
  perform set_config('tornear.silent_match_notifications', 'off', true);

  update public.tournament_entries set status = 'RETIRADO', withdraw_reason = nullif(btrim(coalesce(p_reason, '')), '')
   where id = p_entry_id;
end;
$$;

create or replace function public.expel_tournament_team(p_entry_id uuid, p_reason text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_e public.tournament_entries%rowtype;
begin
  select * into v_e from public.tournament_entries where id = p_entry_id;
  if v_e.id is null then raise exception 'ENTRY_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(public.entry_tournament(p_entry_id), 'ADMINISTRADOR');
  perform public.withdraw_tournament_entry(p_entry_id, 'PERDER', null, p_reason);
  insert into public.tournament_sanctions (division_id, kind, source, team_id, reason, created_by)
  values (v_e.division_id, 'EXPULSION', 'MANUAL', v_e.team_id, nullif(btrim(coalesce(p_reason, '')), ''), public.current_profile_id());
end;
$$;

revoke all on function
  public.withdraw_tournament_entry(uuid, text, uuid, text),
  public.expel_tournament_team(uuid, text)
from public, anon;
grant execute on function
  public.withdraw_tournament_entry(uuid, text, uuid, text),
  public.expel_tournament_team(uuid, text)
to authenticated;
