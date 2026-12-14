-- Logos de torneos en Storage: en producción el bucket `shields` solo deja subir a
-- los capitanes en la carpeta de su equipo, así que un organizador no podía subir el
-- logo del torneo ni los escudos de sus equipos sin cuenta (carpeta tournaments/).
-- Pueden subir ahí los organizadores habilitados y el staff (organizador o
-- administrador) de algún torneo.

create or replace function public.can_upload_tournament_shield()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.tournament_organizers o
             join public.profiles p on p.id = o.profile_id
            where p.auth_user_id = auth.uid() and o.revoked_at is null)
      or exists (
           select 1 from public.tournament_staff s
             join public.profiles p on p.id = s.profile_id
            where p.auth_user_id = auth.uid() and s.role in ('ORGANIZADOR', 'ADMINISTRADOR'));
$$;
revoke all on function public.can_upload_tournament_shield() from public, anon;
grant execute on function public.can_upload_tournament_shield() to authenticated;

do $storage$
begin
  execute $p$drop policy if exists "Organizadores suben logos de torneos" on storage.objects$p$;
  execute $p$create policy "Organizadores suben logos de torneos" on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'shields'
      and array_length(storage.foldername(name), 1) = 1
      and (storage.foldername(name))[1] = 'tournaments'
      and storage.filename(name) ~ '^[a-z0-9-]+\.(jpg|png|webp)$'
      and public.can_upload_tournament_shield())$p$;
exception
  when insufficient_privilege then
    raise notice 'Storage omitido (sin ownership de storage.objects en stack local)';
end
$storage$;
