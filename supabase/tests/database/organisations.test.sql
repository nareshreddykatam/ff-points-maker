begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(9);
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-0000-0000-000000000041','org-owner@fixture.invalid',now()),
 ('10000000-0000-0000-0000-000000000042','org-staff@fixture.invalid',now()),
 ('10000000-0000-0000-0000-000000000043','org-other@fixture.invalid',now());
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000041';
select set_config('test.org',create_organisation('Fixture organisation')::text,true);
select set_config('test.invite',invite_staff(current_setting('test.org')::uuid,'org-staff@fixture.invalid'),true);
select is((select count(*) from organisation_members where organisation_id=current_setting('test.org')::uuid),1::bigint,'owner membership provisioned');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000043';
select throws_ok($$select accept_staff_invite(current_setting('test.invite'))$$,'P0001','Invitation unavailable','wrong verified email denied');
select is((select count(*) from organisations where id=current_setting('test.org')::uuid),0::bigint,'unrelated user cannot see organisation');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000042';
select is(accept_staff_invite(current_setting('test.invite')),current_setting('test.org')::uuid,'intended account accepts invitation');
select throws_ok($$select accept_staff_invite(current_setting('test.invite'))$$,'P0001','Invitation unavailable','invitation is single use');
select throws_ok($$select set_staff_permissions(current_setting('test.org')::uuid,'10000000-0000-0000-0000-000000000042',array['create_scrim'])$$,'42501',null,'staff cannot elevate themselves');
select throws_ok($$select create_org_scrim(current_setting('test.org')::uuid,'Fixture','2026-11-26',1,array['Alpha'],array_fill(0,array[12]),1)$$,'42501',null,'staff cannot create an event without a grant');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000041';
select set_staff_permissions(current_setting('test.org')::uuid,'10000000-0000-0000-0000-000000000042',array['create_scrim']);
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000042';
select set_config('test.orgscrim',create_org_scrim(current_setting('test.org')::uuid,'Fixture','2026-11-26',1,array['Alpha'],array_fill(0,array[12]),1)::text,true);
select is((select organisation_id from events where id=current_setting('test.orgscrim')::uuid),current_setting('test.org')::uuid,'authorised staff can create organisation scrim');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000041';
select set_staff_permissions(current_setting('test.org')::uuid,'10000000-0000-0000-0000-000000000042','{}',true);
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000042';
select is((select count(*) from events where id=current_setting('test.orgscrim')::uuid),0::bigint,'membership removal revokes event access');
reset role;
select * from finish(true);
select 'organisation pgTAP suite passed' as verification;
rollback;
