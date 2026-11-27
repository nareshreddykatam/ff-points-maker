begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(13);
insert into auth.users(id) values ('10000000-0000-0000-0000-000000000131'),('10000000-0000-0000-0000-000000000132');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000131';
select is(save_registered_rosters(null,'[{"name":"Recognition fixture","tag":"RF","players":[{"ign":"Ａｃｅ★","uid":"12345678","aliases":["ace"],"substitute":false},{"ign":"Sol","aliases":[],"substitute":true}]}]'),1,'registered roster saves');
select set_config('test.rec.event',create_scrim('Recognition fixture','2026-11-26',1,array['Fixture team'],array_fill(4,array[12]),2)::text,true);
select set_config('test.rec.group',(select id::text from event_groups where event_id=current_setting('test.rec.event')::uuid),true);
select set_config('test.rec.team',(select id::text from event_teams where event_id=current_setting('test.rec.event')::uuid),true);
select link_registered_team(current_setting('test.rec.team')::uuid,(select id from registered_teams where name='Recognition fixture'));
select is((select count(*) from event_roster_snapshot where event_id=current_setting('test.rec.event')::uuid),2::bigint,'event contains a roster snapshot');
select set_config('test.rec.path',current_setting('test.rec.event')||'/'||current_setting('test.rec.group')||'/1/ocr-fixture',true);
reset role;
insert into storage.objects(bucket_id,name) values('match-screenshots',current_setting('test.rec.path'));
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000131';
select set_config('test.rec.job',add_recognition_image(current_setting('test.rec.group')::uuid,1,current_setting('test.rec.path'),repeat('a',64))::text,true);
select throws_ok($$select add_recognition_image(current_setting('test.rec.group')::uuid,1,current_setting('test.rec.path'),repeat('a',64))$$,'P0001','Duplicate screenshot','same match rejects duplicate bytes');
select save_recognition_extraction(current_setting('test.rec.job')::uuid,'{"status":"ready","text":"Ace 7"}');
select is((select count(*) from event_standings(current_setting('test.rec.event')::uuid)),0::bigint,'recognition alone does not score');
select throws_ok(format($q$select approve_recognition_results(%L::uuid,1,0,true,jsonb_build_array(jsonb_build_object('team_id',%L::text,'placement',1,'players',jsonb_build_array(jsonb_build_object('slot',1,'name','Ａｃｅ★','kills',7)))),jsonb_build_array(jsonb_build_object('team_id',%L::text,'recognition_id',%L::text)))$q$,current_setting('test.rec.group'),current_setting('test.rec.team'),current_setting('test.rec.team'),current_setting('test.rec.job')),'P0001','Each reviewed team needs a ready screenshot from this match and a verification note','direct RPC rejects an unverified submission');
select throws_ok($q$
do $block$
begin
  perform public.save_player_match(
    current_setting('test.rec.group')::uuid,1,0,true,
    jsonb_build_array(jsonb_build_object('team_id',current_setting('test.rec.team'),'placement',1,
      'players',jsonb_build_array(jsonb_build_object('slot',1,'name','Ａｃｅ★','kills',7)))));
  set constraints public.recognition_review_required_on_submit immediate;
end;
$block$;
$q$,'P0001','Matches with recognition evidence must be submitted through audited screenshot review','manual RPC cannot bypass review');
select is(approve_recognition_results(current_setting('test.rec.group')::uuid,1,0,true,jsonb_build_array(jsonb_build_object('team_id',current_setting('test.rec.team'),'placement',1,'players',jsonb_build_array(jsonb_build_object('slot',1,'name','Ａｃｅ★','kills',7)))),jsonb_build_array(jsonb_build_object('team_id',current_setting('test.rec.team'),'recognition_id',current_setting('test.rec.job'),'verification_note','Compared every value to the original screenshot'))),1,'approval creates one scored revision');
set constraints public.recognition_review_required_on_submit immediate;
select is((select total_points from event_standings(current_setting('test.rec.event')::uuid)),18::numeric,'existing scoring calculates 4 plus 14');
select is((select count(*) from player_leaderboard(current_setting('test.rec.event')::uuid)),1::bigint,'absent substitute is not counted');
select is((select count(*) from recognition_reviews where recognition_id=current_setting('test.rec.job')::uuid),1::bigint,'approval references original extraction');
select save_recognition_extraction(current_setting('test.rec.job')::uuid,'{"status":"ready","text":"Ace 1"}');
select is((select count(*) from recognition_attempt_history where recognition_id=current_setting('test.rec.job')::uuid),2::bigint,'OCR retry preserves both attempts');
select is((select extraction_snapshot->>'text' from recognition_reviews where recognition_id=current_setting('test.rec.job')::uuid),'Ace 7','approved evidence remains unchanged after retry');
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000132';
select is((select count(*) from screenshot_recognition where id=current_setting('test.rec.job')::uuid),0::bigint,'other tenants cannot read recognition evidence');
reset role;
select * from finish(true);
select 'recognition pgTAP suite passed' as verification;
rollback;
