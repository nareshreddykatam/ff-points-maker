begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(5);
insert into auth.users(id,raw_app_meta_data) values
 ('10000000-0000-0000-0000-000000000341','{}'),
 ('10000000-0000-0000-0000-000000000342','{"ff_shared_workspace":true}');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000341';
select set_config('test.private_organisation',create_organisation('Private fixture')::text,true);
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000342';
select set_config('test.shared_organisation',create_organisation('Shared fixture')::text,true);
select ok(shared_workspace_is_isolated(),'shared identity can own its own workspace');
select is((select count(*) from organisations where id=current_setting('test.private_organisation')::uuid),0::bigint,'private organisation remains hidden');
reset role;
insert into storage.objects(bucket_id,name) values
 ('organisation-branding', current_setting('test.private_organisation')||'/logo.png'),
 ('organisation-branding', current_setting('test.shared_organisation')||'/logo.png');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000342';
select is((select count(*) from storage.objects where bucket_id='organisation-branding'),1::bigint,'branding reads are scoped to the visible organisation');
reset role;
select throws_ok($q$insert into public.platform_roles(user_id,role) values('10000000-0000-0000-0000-000000000342','super_admin')$q$,
 '42501','Shared workspace identities cannot receive platform roles','shared identity cannot gain a platform role');
select throws_ok(format('insert into public.organisation_members(organisation_id,user_id) values(%L,%L)',
 current_setting('test.private_organisation'),'10000000-0000-0000-0000-000000000342'),
 '42501','Shared workspace identities cannot join existing organisations','shared identity cannot join a private organisation');
select * from finish(true);
select 'shared workspace isolation pgTAP suite passed' as verification;
rollback;
