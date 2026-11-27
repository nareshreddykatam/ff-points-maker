begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(11);
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-0000-0000-000000000241','strict-owner@fixture.invalid',now()),
 ('10000000-0000-0000-0000-000000000242','strict-reviewer@fixture.invalid',now());
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000241';
select set_config('test.strict.org',create_organisation('Strict fixture')::text,true);
select set_config('test.strict.invite',invite_staff(current_setting('test.strict.org')::uuid,'strict-reviewer@fixture.invalid'),true);
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000242';
select accept_staff_invite(current_setting('test.strict.invite'));
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000241';
select set_staff_permissions(current_setting('test.strict.org')::uuid,'10000000-0000-0000-0000-000000000242',array['approve_results']);
select set_config('test.strict.event',create_org_scrim(current_setting('test.strict.org')::uuid,'Strict fixture','2026-11-27',2,array['Example team'],array_fill(4,array[12]),2)::text,true);
select set_event_strict_approval(current_setting('test.strict.event')::uuid,true);
select set_config('test.strict.group',(select id::text from event_groups where event_id=current_setting('test.strict.event')::uuid),true);
select set_config('test.strict.team',(select id::text from event_teams where event_id=current_setting('test.strict.event')::uuid),true);
select set_config('test.strict.screenshot',current_setting('test.strict.event')||'/'||current_setting('test.strict.group')||'/1/example.png',true);
select set_config('test.strict.rows',jsonb_build_array(jsonb_build_object('team_id',current_setting('test.strict.team'),'placement',1,
  'players',jsonb_build_array(jsonb_build_object('slot',1,'name','Example Player','kills',3))))::text,true);
reset role;
insert into storage.objects(bucket_id,name) values('match-screenshots',current_setting('test.strict.screenshot'));
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000241';
select throws_ok($q$do $b$ begin
  perform save_player_match(current_setting('test.strict.group')::uuid,1,0,true,current_setting('test.strict.rows')::jsonb,null);
  set constraints public.verify_strict_result immediate;
end; $b$;$q$,'P0001','Strict submission requires verified evidence for every team','direct manual submission cannot bypass evidence audit');
select is(submit_verified_player_match(current_setting('test.strict.group')::uuid,1,0,current_setting('test.strict.rows')::jsonb,current_setting('test.strict.screenshot'),'Compared the original screenshot and checked every field'),1,'reviewed manual submission uses scoring RPC');
set constraints public.verify_strict_result immediate;
select is((select count(*) from event_standings(current_setting('test.strict.event')::uuid)),0::bigint,'pending revision has no ranked teams');
select throws_ok($q$select approve_scrim_revision(current_setting('test.strict.group')::uuid,1,1)$q$,'P0001','A different authorised organiser must approve this revision','owner cannot self-approve');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000242';
select lives_ok($q$select approve_scrim_revision(current_setting('test.strict.group')::uuid,1,1)$q$,'other authorised organiser approves');
select is((select total_points from event_standings(current_setting('test.strict.event')::uuid)),10::numeric,'approved score applies existing scoring');
select is((select kills from player_leaderboard(current_setting('test.strict.event')::uuid)),3::bigint,'approved result appears in individual standings');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000241';
select set_config('test.strict.ocr_path',current_setting('test.strict.event')||'/'||current_setting('test.strict.group')||'/2/ocr-example.png',true);
reset role;
insert into storage.objects(bucket_id,name) values('match-screenshots',current_setting('test.strict.ocr_path'));
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000241';
select set_config('test.strict.job',add_recognition_image(current_setting('test.strict.group')::uuid,2,current_setting('test.strict.ocr_path'),repeat('b',64))::text,true);
select save_recognition_extraction(current_setting('test.strict.job')::uuid,'{"status":"ready","text":"Example Player 3"}');
set constraints public.verify_strict_result deferred;
select is(approve_recognition_results(current_setting('test.strict.group')::uuid,2,0,true,current_setting('test.strict.rows')::jsonb,
  jsonb_build_array(jsonb_build_object('team_id',current_setting('test.strict.team'),'recognition_id',current_setting('test.strict.job'),
    'verification_note','Checked the identity, placement and eliminations against the original'))),1,'strict OCR submission uses the same scoring path');
set constraints all immediate;
select is((select total_points from event_standings(current_setting('test.strict.event')::uuid)),10::numeric,'pending OCR result does not alter standings');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000242';
select lives_ok($q$select approve_scrim_revision(current_setting('test.strict.group')::uuid,2,1)$q$,'independent organiser approves the OCR submission');
select is((select total_points from event_standings(current_setting('test.strict.event')::uuid)),20::numeric,'manual and OCR submissions have identical points for identical results');
reset role;
select * from finish(true);
select 'competitive verification pgTAP suite passed' as verification;
rollback;
