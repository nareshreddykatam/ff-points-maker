begin;
insert into auth.users(id) values
  ('5cafc8fc-2026-4000-8000-000000000001'),
  ('5cafc8fc-2026-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','5cafc8fc-2026-4000-8000-000000000001',true);
do $$
declare e uuid; g uuid; team uuid; payload jsonb; skipped uuid[]; rev integer;
begin
  e:=public.create_scrim('V8 rollback fixture','2026-12-05',1,
    array(select 'Fixture '||n from generate_series(1,12)n),
    array[12,9,8,7,6,5,4,3,2,1,0,0],1);
  select id into g from public.event_groups where event_id=e;
  select team_id into team from public.group_teams where group_id=g and slot=1;
  perform public.set_event_team_tags(e,team,array[' Rolex ','Kakashi','rolex']);
  if (select cardinality(player_tags) from public.event_teams where id=team) <> 2
  then raise exception 'Tag normalization failed'; end if;
  select jsonb_agg(jsonb_build_object('team_id',team_id,'placement',slot,'kills',0,'players',null))
  into payload from public.group_teams where group_id=g and slot<=9;
  rev:=public.save_manual_match(g,1,0,false,payload,null,'{}');
  if (select submitted from public.result_revisions where group_id=g and match_number=1 and version=rev)
  then raise exception 'Pending teams finalized'; end if;
  begin
    perform public.save_manual_match(g,1,rev,true,payload,null,'{}');
    raise exception 'Pending teams were accepted';
  exception when raise_exception then
    if sqlerrm <> 'Enter a score or mark each slot absent before completing the match' then raise; end if;
  end;
  select array_agg(team_id) into skipped from public.group_teams where group_id=g and slot>9;
  rev:=public.save_manual_match(g,1,rev,true,payload,null,skipped);
  if (select count(*) from public.match_absences where group_id=g and version=rev) <> 3
    or (select count(*) from public.match_results where group_id=g and version=rev) <> 9
    or not exists(select from public.manual_result_verification where group_id=g and version=rev)
  then raise exception 'Participation or audit persistence failed'; end if;
  perform set_config('request.jwt.claim.sub','5cafc8fc-2026-4000-8000-000000000002',true);
  if exists(select from public.match_absences where group_id=g)
  then raise exception 'Cross-tenant absence read'; end if;
  begin
    perform public.set_event_team_tags(e,team,array['intruder']);
    raise exception 'Cross-tenant tag write';
  exception when insufficient_privilege then null;
  end;
end;
$$;
set constraints all immediate;
rollback;
