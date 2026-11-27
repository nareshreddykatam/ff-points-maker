begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(10);
insert into auth.users(id) values ('10000000-0000-0000-0000-000000000061');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000061';
select set_config('test.event',create_tournament(null,'72-team fixture','2026-11-26',null,72,array_fill(0,array[12]),1)::text,true);
select add_tournament_round(current_setting('test.event')::uuid,'Qualifiers',6,12,1,6);
select add_tournament_round(current_setting('test.event')::uuid,'Finals',3,12,1,0);
do $$
declare source record; destination uuid;
begin
 for source in select g.id,row_number() over(order by g.name) as n from event_groups g join tournament_rounds r on r.id=g.round_id where g.event_id=current_setting('test.event')::uuid and r.ordinal=1 loop
  select g.id into destination from event_groups g join tournament_rounds r on r.id=g.round_id where g.event_id=current_setting('test.event')::uuid and r.ordinal=2 and g.name='Group '||((source.n+1)/2);
  perform set_advancement_route(current_setting('test.event')::uuid,source.id,destination,6,1);
 end loop;
end; $$;
select publish_tournament(current_setting('test.event')::uuid);
select register_tournament_teams(current_setting('test.event')::uuid,array(select 'Team '||lpad(n::text,2,'0') from generate_series(1,72)n));
select is(allocate_tournament_groups(current_setting('test.event')::uuid),72,'all 72 teams allocated');
select set_config('test.first',(select g.id::text from event_groups g join tournament_rounds r on r.id=g.round_id where g.event_id=current_setting('test.event')::uuid and r.ordinal=1 and g.name='Group 1'),true);
select throws_ok($$select finalise_qualification(current_setting('test.first')::uuid)$$,'P0001','Approve every scheduled match before qualification','incomplete matches cannot advance');
select set_config('test.rows',(select jsonb_agg(jsonb_build_object('team_id',team_id,'placement',slot,'kills',13-slot))::text from group_teams where group_id=current_setting('test.first')::uuid),true);
select submit_verified_team_match('Verified independent test fixture',current_setting('test.first')::uuid,1,0,true,current_setting('test.rows')::jsonb);
select throws_ok($$select finalise_qualification(current_setting('test.first')::uuid)$$,'P0001','Approve every scheduled match before qualification','unapproved results cannot advance');
select approve_tournament_match(current_setting('test.first')::uuid,1,1);
select is((select count(*) from jsonb_array_elements(preview_qualification(current_setting('test.first')::uuid)) o where (o->>'qualified')::boolean),6::bigint,'preview qualifies exactly six');
select finalise_qualification(current_setting('test.first')::uuid);
select is(finalise_qualification(current_setting('test.first')::uuid),preview_qualification(current_setting('test.first')::uuid),'retry returns the preserved outcome');
select throws_ok($$select submit_verified_team_match('Verified independent test fixture',current_setting('test.first')::uuid,1,1,true,current_setting('test.rows')::jsonb)$$,'P0001','Record an authorised correction resolution first','finalised results require explicit resolution');
select resolve_qualification_correction(current_setting('test.first')::uuid,1,'Keep confirmed slots unchanged');
select is(submit_verified_team_match('Verified independent test fixture',current_setting('test.first')::uuid,1,1,true,current_setting('test.rows')::jsonb),2,'authorised correction creates a revision');
select approve_tournament_match(current_setting('test.first')::uuid,1,2);
do $$
declare grp uuid; payload jsonb;
begin
 for grp in select g.id from event_groups g join tournament_rounds r on r.id=g.round_id where g.event_id=current_setting('test.event')::uuid and r.ordinal=1 and g.id<>current_setting('test.first')::uuid loop
  select jsonb_agg(jsonb_build_object('team_id',team_id,'placement',slot,'kills',13-slot)) into payload from group_teams where group_id=grp;
  perform submit_verified_team_match('Verified independent test fixture',grp,1,0,true,payload);
  perform approve_tournament_match(grp,1,1);
  perform finalise_qualification(grp);
 end loop;
end; $$;
select is((select count(*) from group_teams t join event_groups g on g.id=t.group_id join tournament_rounds r on r.id=g.round_id where t.event_id=current_setting('test.event')::uuid and r.ordinal=2),36::bigint,'exactly 36 teams advance');
select is((select count(distinct t.team_id) from group_teams t join event_groups g on g.id=t.group_id join tournament_rounds r on r.id=g.round_id where t.event_id=current_setting('test.event')::uuid and r.ordinal=2),36::bigint,'advancement creates no duplicate teams');
select is((select count(*) from qualification_runs where event_id=current_setting('test.event')::uuid),6::bigint,'one recorded run per source group');
reset role;
select * from finish(true);
select '72-team qualification pgTAP suite passed' as verification;
rollback;
