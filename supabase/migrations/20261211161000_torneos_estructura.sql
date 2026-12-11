-- ============================================================================
-- Torneos · etapa 1 · tarea 2: torneo, staff, divisiones y fases.
-- Diseño: docs/superpowers/specs/2026-11-24-torneos-design.md (1.2, 1.3, 3.1).
-- Todo se escribe por RPC; las tablas tienen RLS sin políticas.
-- ============================================================================

create type public.tournament_status as enum ('BORRADOR','INSCRIPCION','EN_CURSO','FINALIZADO','CANCELADO');
create type public.tournament_staff_role as enum ('ORGANIZADOR','ADMINISTRADOR','ARBITRO');
create type public.tournament_stage_kind as enum ('LIGA','LLAVE');

create table public.tournaments (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete restrict,
  name        text not null check (char_length(btrim(name)) between 3 and 60),
  slug        text not null unique,
  shield_url  text,
  description text check (description is null or char_length(description) <= 1000),
  rules_text  text check (rules_text is null or char_length(rules_text) <= 5000),
  zone        text not null,
  venue_ids   uuid[] not null default '{}',
  contact     text check (contact is null or char_length(contact) <= 120),
  instagram   text check (instagram is null or char_length(instagram) <= 60),
  prizes      text check (prizes is null or char_length(prizes) <= 1000),
  sponsors    jsonb not null default '[]'::jsonb check (jsonb_typeof(sponsors) = 'array'),
  status      public.tournament_status not null default 'BORRADOR',
  is_demo     boolean not null default false,
  join_code   text not null unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.tournaments is 'Torneo de un organizador (la marca): perfil, zona, canchas y estado. Diseño de torneos 1.3.';
create trigger tournaments_updated_at before update on public.tournaments
  for each row execute function public.set_updated_at();
create trigger tournaments_clean_text before insert or update of name, description, prizes, rules_text on public.tournaments
  for each row execute function public.enforce_clean_text('name', 'description', 'prizes', 'rules_text');

create table public.tournament_staff (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  role          public.tournament_staff_role not null,
  created_at    timestamptz not null default now(),
  primary key (tournament_id, profile_id)
);

create table public.tournament_divisions (
  id                 uuid primary key default gen_random_uuid(),
  tournament_id      uuid not null references public.tournaments(id) on delete cascade,
  name               text not null check (char_length(btrim(name)) between 1 and 40),
  category           public.team_category not null,
  format             public.team_format not null,
  points_win         int not null default 3 check (points_win between 0 and 10),
  points_draw        int not null default 1 check (points_draw between 0 and 10),
  points_loss        int not null default 0 check (points_loss between 0 and 10),
  tiebreakers        text[] not null default '{DG,GF,ENTRE_ELLOS,FAIR_PLAY,SORTEO}'
                       check (tiebreakers <@ array['DG','GF','ENTRE_ELLOS','FAIR_PLAY','SORTEO']),
  counts_for_ranking boolean not null default true,
  min_roster         int check (min_roster is null or min_roster between 1 and 30),
  position           int not null default 1,
  created_at         timestamptz not null default now()
);
create index tournament_divisions_tournament_idx on public.tournament_divisions (tournament_id);

create table public.tournament_stages (
  id                uuid primary key default gen_random_uuid(),
  division_id       uuid not null references public.tournament_divisions(id) on delete cascade,
  position          int not null,
  kind              public.tournament_stage_kind not null,
  name              text not null,
  legs              smallint not null default 1 check (legs in (1, 2)),
  group_count       smallint not null default 1 check (group_count between 1 and 16),
  qualify_per_group smallint,
  config            jsonb not null default '{}'::jsonb,
  unique (division_id, position)
);
comment on column public.tournament_stages.config is
  'Opciones de la fase. Etapa 2: {"split":"ORO_PLATA","split_after_round":N} para partir la llave.';

alter table public.tournaments enable row level security;
alter table public.tournament_staff enable row level security;
alter table public.tournament_divisions enable row level security;
alter table public.tournament_stages enable row level security;
revoke all on public.tournaments, public.tournament_staff, public.tournament_divisions, public.tournament_stages
  from anon, authenticated;

-- ── Rol del usuario en un torneo ─────────────────────────────────────────────
create or replace function public.tournament_role(p_tournament_id uuid)
returns public.tournament_staff_role
language sql stable security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.profiles p where p.id = public.current_profile_id() and p.is_admin)
      then 'ORGANIZADOR'::public.tournament_staff_role
    else (select s.role from public.tournament_staff s
           where s.tournament_id = p_tournament_id and s.profile_id = public.current_profile_id())
  end;
$$;

-- Exige rol de staff. p_min: 'ORGANIZADOR' (solo organizador), 'ADMINISTRADOR'
-- (organizador o administrador) o 'ARBITRO' (cualquiera del staff).
create or replace function public.assert_tournament_staff(p_tournament_id uuid, p_min public.tournament_staff_role)
returns public.tournament_staff_role
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_role public.tournament_staff_role := public.tournament_role(p_tournament_id);
begin
  if v_role is null
     or (p_min = 'ORGANIZADOR' and v_role <> 'ORGANIZADOR')
     or (p_min = 'ADMINISTRADOR' and v_role = 'ARBITRO') then
    raise exception 'NOT_STAFF';
  end if;
  return v_role;
end;
$$;

create or replace function public.tournament_join_code()
returns text
language plpgsql volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.tournaments t where t.join_code = v_code);
  end loop;
  return v_code;
end;
$$;

-- ── Crear y editar ───────────────────────────────────────────────────────────
create or replace function public.create_tournament(p_name text, p_zone text, p_description text default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_me uuid := public.current_profile_id();
  v_id uuid;
  v_slug text;
begin
  if not public.is_tournament_organizer() then
    raise exception 'NOT_ORGANIZER';
  end if;
  if not exists (select 1 from public.zones z where z.name = p_zone) then
    raise exception 'INVALID_ZONE';
  end if;

  v_slug := trim(both '-' from regexp_replace(lower(translate(btrim(p_name), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN')), '[^a-z0-9]+', '-', 'g'))
            || '-' || substr(md5(random()::text), 1, 5);

  insert into public.tournaments (owner_id, name, slug, zone, description, join_code)
  values (v_me, btrim(p_name), v_slug, p_zone, nullif(btrim(p_description), ''), public.tournament_join_code())
  returning id into v_id;

  insert into public.tournament_staff (tournament_id, profile_id, role) values (v_id, v_me, 'ORGANIZADOR');
  return v_id;
end;
$$;

create or replace function public.update_tournament(p_tournament_id uuid, p_patch jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');

  for v_key in select jsonb_object_keys(p_patch) loop
    if v_key not in ('name','shield_url','description','rules_text','venue_ids','contact','instagram','prizes','sponsors') then
      raise exception 'INVALID_FIELD';
    end if;
  end loop;

  update public.tournaments t set
    name        = case when p_patch ? 'name' then btrim(p_patch->>'name') else t.name end,
    shield_url  = case when p_patch ? 'shield_url' then p_patch->>'shield_url' else t.shield_url end,
    description = case when p_patch ? 'description' then nullif(btrim(p_patch->>'description'), '') else t.description end,
    rules_text  = case when p_patch ? 'rules_text' then nullif(btrim(p_patch->>'rules_text'), '') else t.rules_text end,
    venue_ids   = case when p_patch ? 'venue_ids'
                       then coalesce((select array_agg(v::uuid) from jsonb_array_elements_text(p_patch->'venue_ids') v), '{}')
                       else t.venue_ids end,
    contact     = case when p_patch ? 'contact' then nullif(btrim(p_patch->>'contact'), '') else t.contact end,
    instagram   = case when p_patch ? 'instagram' then nullif(btrim(p_patch->>'instagram'), '') else t.instagram end,
    prizes      = case when p_patch ? 'prizes' then nullif(btrim(p_patch->>'prizes'), '') else t.prizes end,
    sponsors    = case when p_patch ? 'sponsors' then p_patch->'sponsors' else t.sponsors end
  where t.id = p_tournament_id;
end;
$$;

-- p_division: {id?, name, category, format, points_win?, points_draw?, points_loss?,
--              tiebreakers?, counts_for_ranking?, min_roster?}
-- p_template (solo al crear): LIGA | LIGA_PLAYOFFS | ZONAS_LLAVE | ELIMINACION | ORO_PLATA.
create or replace function public.upsert_tournament_division(p_tournament_id uuid, p_division jsonb, p_template text default 'LIGA')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_division->>'id', '')::uuid;
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');

  if v_id is not null then
    update public.tournament_divisions d set
      name               = coalesce(btrim(p_division->>'name'), d.name),
      category           = coalesce((p_division->>'category')::public.team_category, d.category),
      format             = coalesce((p_division->>'format')::public.team_format, d.format),
      points_win         = coalesce((p_division->>'points_win')::int, d.points_win),
      points_draw        = coalesce((p_division->>'points_draw')::int, d.points_draw),
      points_loss        = coalesce((p_division->>'points_loss')::int, d.points_loss),
      tiebreakers        = coalesce((select array_agg(x) from jsonb_array_elements_text(p_division->'tiebreakers') x), d.tiebreakers),
      counts_for_ranking = coalesce((p_division->>'counts_for_ranking')::boolean, d.counts_for_ranking),
      min_roster         = case when p_division ? 'min_roster' then (p_division->>'min_roster')::int else d.min_roster end
    where d.id = v_id and d.tournament_id = p_tournament_id;
    if not found then raise exception 'DIVISION_NOT_FOUND'; end if;
    return v_id;
  end if;

  if p_template not in ('LIGA','LIGA_PLAYOFFS','ZONAS_LLAVE','ELIMINACION','ORO_PLATA') then
    raise exception 'INVALID_TEMPLATE';
  end if;

  insert into public.tournament_divisions
    (tournament_id, name, category, format, points_win, points_draw, points_loss, tiebreakers, counts_for_ranking, min_roster, position)
  values (
    p_tournament_id,
    btrim(p_division->>'name'),
    (p_division->>'category')::public.team_category,
    (p_division->>'format')::public.team_format,
    coalesce((p_division->>'points_win')::int, 3),
    coalesce((p_division->>'points_draw')::int, 1),
    coalesce((p_division->>'points_loss')::int, 0),
    coalesce((select array_agg(x) from jsonb_array_elements_text(p_division->'tiebreakers') x), '{DG,GF,ENTRE_ELLOS,FAIR_PLAY,SORTEO}'),
    coalesce((p_division->>'counts_for_ranking')::boolean, true),
    (p_division->>'min_roster')::int,
    coalesce((select max(position) + 1 from public.tournament_divisions where tournament_id = p_tournament_id), 1)
  )
  returning id into v_id;

  if p_template = 'LIGA' then
    insert into public.tournament_stages (division_id, position, kind, name) values (v_id, 1, 'LIGA', 'Liga');
  elsif p_template = 'LIGA_PLAYOFFS' then
    insert into public.tournament_stages (division_id, position, kind, name) values
      (v_id, 1, 'LIGA', 'Liga'), (v_id, 2, 'LLAVE', 'Playoffs');
  elsif p_template = 'ZONAS_LLAVE' then
    insert into public.tournament_stages (division_id, position, kind, name, group_count) values
      (v_id, 1, 'LIGA', 'Zonas', 2), (v_id, 2, 'LLAVE', 'Llave', 1);
  elsif p_template = 'ELIMINACION' then
    insert into public.tournament_stages (division_id, position, kind, name) values (v_id, 1, 'LLAVE', 'Llave');
  else -- ORO_PLATA
    insert into public.tournament_stages (division_id, position, kind, name, group_count, config) values
      (v_id, 1, 'LIGA', 'Zonas', 2, '{}'::jsonb),
      (v_id, 2, 'LLAVE', 'Llave', 1, '{"split":"ORO_PLATA"}'::jsonb);
  end if;

  return v_id;
end;
$$;

-- Etapa 1: la fase de liga se edita en grupos y ruedas.
create or replace function public.update_tournament_stage(p_stage_id uuid, p_legs smallint, p_group_count smallint, p_qualify_per_group smallint default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_tournament uuid;
begin
  select d.tournament_id into v_tournament
    from public.tournament_stages s join public.tournament_divisions d on d.id = s.division_id
   where s.id = p_stage_id;
  if v_tournament is null then raise exception 'STAGE_NOT_FOUND'; end if;
  perform public.assert_tournament_staff(v_tournament, 'ORGANIZADOR');

  update public.tournament_stages
     set legs = p_legs, group_count = p_group_count, qualify_per_group = p_qualify_per_group
   where id = p_stage_id;
end;
$$;

create or replace function public.set_tournament_status(p_tournament_id uuid, p_status public.tournament_status)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_current public.tournament_status;
begin
  perform public.assert_tournament_staff(p_tournament_id, 'ORGANIZADOR');
  select status into v_current from public.tournaments where id = p_tournament_id;

  if not (
       p_status = 'CANCELADO'
    or (v_current = 'BORRADOR' and p_status in ('INSCRIPCION','EN_CURSO'))
    or (v_current = 'INSCRIPCION' and p_status = 'EN_CURSO')
    or (v_current = 'EN_CURSO' and p_status = 'FINALIZADO')
  ) then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.tournaments set status = p_status where id = p_tournament_id;
end;
$$;

revoke all on function
  public.tournament_role(uuid),
  public.assert_tournament_staff(uuid, public.tournament_staff_role),
  public.tournament_join_code(),
  public.create_tournament(text, text, text),
  public.update_tournament(uuid, jsonb),
  public.upsert_tournament_division(uuid, jsonb, text),
  public.update_tournament_stage(uuid, smallint, smallint, smallint),
  public.set_tournament_status(uuid, public.tournament_status)
from public, anon;

grant execute on function
  public.tournament_role(uuid),
  public.create_tournament(text, text, text),
  public.update_tournament(uuid, jsonb),
  public.upsert_tournament_division(uuid, jsonb, text),
  public.update_tournament_stage(uuid, smallint, smallint, smallint),
  public.set_tournament_status(uuid, public.tournament_status)
to authenticated;
