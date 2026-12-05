begin;
insert into auth.users(id) values ('5cafc8fc-2026-4000-8000-000000000011'), ('5cafc8fc-2026-4000-8000-000000000012');
set local role authenticated;
select set_config('request.jwt.claim.sub','5cafc8fc-2026-4000-8000-000000000011',true);
do $$
declare e uuid; g uuid; first_team uuid; payload jsonb; skipped uuid[]; rev integer; n integer;
begin
 e:=public.create_scrim('Standings rollback fixture','2026-12-05',6,
   array(select 'Fixture '||i from generate_series(1,12)i),array[12,9,8,7,6,5,4,3,2,1,0,0],1);
 select id into g from public.event_groups where event_id=e;
 select team_id into first_team from public.group_teams where group_id=g and slot=1;
 if (select count(*) from public.workspace_standings(e) where matches_played=0 and rank is null and total_points=0 and matches_scheduled=6) <> 12 then
   raise exception 'Blank roster is incomplete';
 end if;
 rev:=public.save_manual_match(g,1,0,false,jsonb_build_array(jsonb_build_object('team_id',first_team,'placement',12,'kills',0,'players',null)),null,'{}');
 if not exists(select from public.workspace_standings(e,g,1) where team_id=first_team and matches_played=1 and total_points=0 and matches_completed=0 and rank=1)
   or (select count(*) from public.workspace_standings(e,g,1) where participation='pending')<>11
   or exists(select from public.event_standings(e)) then raise exception 'Draft participation or official isolation failed'; end if;
 for n in 1..6 loop
   select jsonb_agg(jsonb_build_object('team_id',team_id,'placement',slot,'kills',0,'players',null)),
      array(select gt.team_id from public.group_teams gt where gt.group_id=g and (gt.slot>=10 or gt.slot=2 and n=6 or gt.slot=3 and n>=5))
     into payload,skipped from public.group_teams
     where group_id=g and slot<10 and not (slot=2 and n=6 or slot=3 and n>=5);
   perform public.save_manual_match(g,n,case when n=1 then rev else 0 end,true,payload,null,skipped);
 end loop;
 if (select array_agg(s.matches_played order by gt.slot) from public.workspace_standings(e) s
     join public.group_teams gt on gt.team_id=s.team_id where gt.group_id=g and gt.slot in (1,2,3,12))
    is distinct from array[6,5,4,0]::bigint[]
   or (select count(*) from public.workspace_standings(e,g,1) where participation='absent')<>3
   or (select max(matches_completed) from public.workspace_standings(e))<>6 then
   raise exception 'Six-match participation or superseded revision failed';
 end if;
 perform set_config('request.jwt.claim.sub','5cafc8fc-2026-4000-8000-000000000012',true);
 if exists(select from public.workspace_standings(e)) then raise exception 'Cross-tenant data exposed'; end if;
end
$$;
reset role;
select 'Roster, draft, zero points, absences, six-match participation and tenant isolation passed' as verification;
rollback;
