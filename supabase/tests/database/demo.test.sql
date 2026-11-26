begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(7);
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
 ('10000000-0000-0000-0000-000000000101','demo-admin@fixture.invalid',now(),'{"ff_local_demo":true,"ff_demo_role":"admin"}'),
 ('10000000-0000-0000-0000-000000000102','real-user@fixture.invalid',now(),'{}');
insert into public.organisations(owner_id,name) values('10000000-0000-0000-0000-000000000102','Non-demo company fixture');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000101';
select is(is_platform_admin(),true,'demo admin uses scoped admin functions');
select ok(not exists(select from jsonb_array_elements(platform_overview(1)->'organisations') u where u->>'name'='Non-demo company fixture'),'demo admin cannot list real organisations');
select ok(not exists(select from jsonb_array_elements(platform_overview(1)->'users') u where u->>'email'='real-user@fixture.invalid'),'demo admin cannot list real users');
select throws_ok($$select activate_template_version('7b200000-0000-4000-8000-000000000001',1)$$,'42501',null,'demo admin cannot change real templates');
select set_config('test.demo.template',save_platform_template(null,'Demo fixture','public',true,'{"style":"minimal","font":"system-ui","accent":"#ffffff","background":"#111111","text":"#eeeeee"}')::text,true);
select ok(can_use_poster_template(current_setting('test.demo.template')::uuid),'demo template is available to demo users');
select throws_ok($$select set_platform_template_grant(current_setting('test.demo.template')::uuid,'real-user@fixture.invalid',true)$$,'P0001','Verified account unavailable','demo grants cannot target real users');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000102';
select is(can_use_poster_template(current_setting('test.demo.template')::uuid),false,'real users cannot see public demo templates');
reset role;
select * from finish(true);
select 'demo pgTAP suite passed' as verification;
rollback;
