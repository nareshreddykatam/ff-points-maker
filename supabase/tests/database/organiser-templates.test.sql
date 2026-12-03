begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(6);

insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-0000-0000-000000000091','template-owner@fixture.invalid',now()),
 ('10000000-0000-0000-0000-000000000092','template-other@fixture.invalid',now()),
 ('10000000-0000-0000-0000-000000000093','template-admin@fixture.invalid',now());
insert into public.platform_roles(user_id,role)
values('10000000-0000-0000-0000-000000000093','super_admin');

set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000091';
select set_config('test.organisation',public.create_organisation('Poster owner fixture')::text,true);
select set_config('test.template',public.create_organiser_template(current_setting('test.organisation')::uuid,'Private draft','slots')::text,true);
select ok(public.can_manage_organiser_template(current_setting('test.template')::uuid),'organisation owner manages their template');
select is((select review_status from public.poster_templates where id=current_setting('test.template')::uuid),'setting_up','new upload starts in setup state');
select is((select published from public.poster_templates where id=current_setting('test.template')::uuid),false,'new upload is not published');
select throws_ok($$select public.review_organiser_template(current_setting('test.template')::uuid,'Private draft','slots','{}','approved')$$,'42501',null,'organiser cannot approve their own template');

set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000092';
select is(public.can_manage_organiser_template(current_setting('test.template')::uuid),false,'another organisation cannot manage private template');
select is((select count(*) from public.poster_templates where id=current_setting('test.template')::uuid),0::bigint,'other organisation cannot read setup template');

reset role;
select * from finish(true);
select 'organiser poster template pgTAP suite passed' as verification;
rollback;
