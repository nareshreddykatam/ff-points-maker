begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(3);
insert into auth.users(id) values ('10000000-0000-0000-0000-000000000099');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000099';
select set_config('test.rankevent',create_scrim('Ranking fixture','2026-11-26',2,array['Zebra','Zulu','Alpha'],array_fill(0,array[12]),0)::text,true);
select set_config('test.rankgroup',(select id::text from event_groups where event_id=current_setting('test.rankevent')::uuid),true);
select submit_verified_team_match('Verified independent test fixture',current_setting('test.rankgroup')::uuid,1,0,true,(
 select jsonb_agg(jsonb_build_object('team_id',id,'placement',case name when 'Zebra' then 1 when 'Zulu' then 2 else 3 end,'kills',0))
 from event_teams where event_id=current_setting('test.rankevent')::uuid
));
select is((select array_agg(team_name order by rank) from event_standings(current_setting('test.rankevent')::uuid)),array['Zebra','Alpha','Zulu'],'Booyahs rank first and alphabetical order resolves remaining ties');
select submit_verified_team_match('Verified independent test fixture',current_setting('test.rankgroup')::uuid,2,0,true,(
 select jsonb_agg(jsonb_build_object('team_id',id,'placement',case name when 'Zebra' then 1 when 'Zulu' then 2 else 3 end,'kills',case name when 'Zulu' then 4 else 0 end))
 from event_teams where event_id=current_setting('test.rankevent')::uuid
));
select is((select team_name from event_standings(current_setting('test.rankevent')::uuid) where rank=1),'Zulu','raw kills rank above Booyahs even when kill points are zero');
select is((select matches_played from event_standings(current_setting('test.rankevent')::uuid) where rank=1),2::bigint,'overall standings combine both matches');
reset role;
select * from finish(true);
select 'ranking pgTAP suite passed' as verification;
rollback;
