-- Un código de reclamo ya usado se reconoce (22/12/2026).
--
-- Caso real (La Mano de D10S): el capitán reclamó su equipo y al otro día volvió a poner el
-- código 15 veces. Como al reclamar el código se borra, la app respondía «No encontramos un
-- equipo con ese código» y creyó que había perdido el equipo.
--
-- Ahora el código usado se guarda aparte, y la app pregunta por él cuando no encuentra el
-- equipo: si quien lo pone ya está en el equipo, lo lleva ahí. find_team_by_claim_code y
-- claim_tournament_team no cambian, así que las versiones viejas de la app siguen igual.
-- Los códigos usados antes de esta migración no se pueden recuperar.

create table public.used_team_claim_codes (
  code    text primary key,
  team_id uuid not null references public.teams(id) on delete cascade,
  used_at timestamptz not null default now()
);
create index used_team_claim_codes_team_idx on public.used_team_claim_codes (team_id);
alter table public.used_team_claim_codes enable row level security;
revoke all on public.used_team_claim_codes from public, anon, authenticated;
comment on table public.used_team_claim_codes is
  'Códigos con los que se reclamó un equipo de torneo. Interna: se lee con get_used_claim_code.';

create function public.log_used_team_claim_code()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  insert into public.used_team_claim_codes (code, team_id) values (old.claim_code, new.id)
  on conflict (code) do update set team_id = excluded.team_id, used_at = now();
  return null;
end;
$$;
revoke execute on function public.log_used_team_claim_code() from public, anon, authenticated;

-- Reclamar: el equipo deja de ser «solo torneo» y pierde el código en el mismo UPDATE.
create trigger trg_log_used_team_claim_code
  after update of claim_code on public.teams
  for each row
  when (old.claim_code is not null and new.claim_code is null and old.tournament_only and not new.tournament_only)
  execute function public.log_used_team_claim_code();

-- NULL si el código nunca se usó.
create function public.get_used_claim_code(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_me uuid := public.current_profile_id();
begin
  if v_me is null then raise exception 'NOT_AUTHENTICATED'; end if;
  return (
    select jsonb_build_object(
      'team_id', t.id,
      'team_name', t.name,
      'is_member', exists (select 1 from public.team_members m where m.team_id = t.id and m.profile_id = v_me))
      from public.used_team_claim_codes u
      join public.teams t on t.id = u.team_id
     where u.code = upper(btrim(p_code)));
end;
$$;
revoke execute on function public.get_used_claim_code(text) from public, anon;
grant execute on function public.get_used_claim_code(text) to authenticated;
