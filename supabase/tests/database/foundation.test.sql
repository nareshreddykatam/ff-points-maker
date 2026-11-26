begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

insert into auth.users (id) values
  ('10000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000003');
select is((select count(*) from public.profiles where user_id::text like '10000000-%'), 3::bigint, 'signup provisions profiles');

insert into public.organisations (id, owner_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'First'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Second');
insert into public.organisation_members (organisation_id, user_id) values
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003');
insert into public.member_permissions (organisation_id, user_id, permission) values
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 'enter_points');
select throws_ok(
  $$insert into public.member_permissions values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'enter_points')$$,
  '23503', null, 'permission requires membership in the same organisation'
);
select is((select count(*) from storage.buckets where id in ('match-screenshots', 'restricted-template-assets') and not public), 2::bigint, 'both buckets are private');
insert into storage.objects (bucket_id, name) values ('match-screenshots', 'synthetic/fixture.png');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000001';
select is((select array_agg(name order by name) from public.organisations), array['First'], 'owner sees only their organisation');
select is((select count(*) from public.profiles), 1::bigint, 'only own profile is visible');
select is((select count(*) from public.organisation_members), 0::bigint, 'other memberships are invisible');
select is((select count(*) from public.member_permissions), 0::bigint, 'other permission grants are invisible');
select throws_ok($$update public.organisations set name = 'Changed'$$, '42501', null, 'direct organisation writes are denied');
select throws_ok($$select * from public.platform_roles$$, '42501', null, 'platform roles are not directly readable');
select throws_ok($$insert into public.platform_roles values (auth.uid(), 'super_admin')$$, '42501', null, 'self-promotion is denied');
select is((select count(*) from storage.objects where bucket_id = 'match-screenshots'), 0::bigint, 'screenshot object remains inaccessible before scoped policies');

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000003';
select is((select array_agg(name order by name) from public.organisations), array['Second'], 'staff sees only their assigned organisation');

set local role anon;
select throws_ok($$select * from public.organisations$$, '42501', null, 'anonymous organisation reads are denied');

reset role;
select * from finish(true);
select 'foundation pgTAP suite passed' as verification, 13 as assertions;
rollback;
