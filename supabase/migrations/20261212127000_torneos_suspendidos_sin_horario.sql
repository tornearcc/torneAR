-- Un partido sin día ni hora no marcaba a los suspendidos: se lo ubicaba en el
-- momento en que se creó, antes de la sanción. Ahora un partido por jugar sin
-- horario cuenta como futuro. Lo encontró la planilla de partido (755, S-7).
create or replace function public.tournament_match_moment(p_m public.matches)
returns timestamptz
language sql immutable
set search_path = ''
as $$
  select coalesce(p_m.scheduled_at, p_m.finished_at,
                  case when p_m.status in ('PENDIENTE', 'CONFIRMADO') then 'infinity'::timestamptz else p_m.created_at end);
$$;
