begin;
select plan(3);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000001');
select public.admin_set_tournament_organizer('0b000000-0000-0000-0000-000000000010', true);

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000010');
select is(public.can_upload_tournament_shield(), true, 'E-1 un organizador habilitado puede subir logos de torneo');

select tests.authenticate_as_profile('0a000000-0000-0000-0000-000000000011');
select is(public.can_upload_tournament_shield(), false, 'E-2 un usuario común no puede');

select tests.clear_auth();
select is(public.can_upload_tournament_shield(), false, 'E-3 sin sesión no puede');

select * from finish();
rollback;
