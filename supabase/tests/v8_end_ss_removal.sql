begin;
insert into auth.users(id) values
  ('5cafc8fc-2026-4000-8000-000000000005'),
  ('5cafc8fc-2026-4000-8000-000000000006');
select set_config('request.jwt.claim.sub','5cafc8fc-2026-4000-8000-000000000005',true);
do $$
declare e uuid; g uuid; prefix text;
begin
  e:=public.create_scrim('End SS rollback test',null,1,array['One','Two'],
    array[12,9,8,7,6,5,4,3,2,1,0,0],1);
  select id into g from public.event_groups where event_id=e;
  prefix:=e||'/'||g||'/1/';
  insert into storage.objects(bucket_id,name) values
    ('match-screenshots',prefix||'one'),('match-screenshots',prefix||'two');
  perform public.attach_match_screenshot(g,1,prefix||'one');
  perform public.attach_match_screenshot(g,1,prefix||'two');
  perform set_config('request.jwt.claim.sub','5cafc8fc-2026-4000-8000-000000000006',true);
  begin
    perform public.remove_match_screenshot_reference(g,1,prefix||'one');
    raise exception 'Cross-tenant removal was accepted';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub','5cafc8fc-2026-4000-8000-000000000005',true);
  perform public.remove_match_screenshot_reference(g,1,prefix||'one');
  if (select count(*) from public.match_screenshot_references where group_id=g and removed_at is null) <> 1
    or not exists(select from storage.objects where name=prefix||'one')
  then raise exception 'Removal failed to retain the original evidence'; end if;
end;
$$;
rollback;
