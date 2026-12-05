begin;
insert into auth.users(id) values ('5cafc8fc-2026-4000-8000-000000000004');
set local role authenticated;
select set_config('request.jwt.claim.sub','5cafc8fc-2026-4000-8000-000000000004',true);
do $$
declare e uuid;
begin
  e:=public.create_scheduled_scrim(null,'Unscheduled fixture',null,6,
    array['Zulu','Alpha'],array[12,9,8,7,6,5,4,3,2,1,0,0],1,
    'Fixture organiser','Qualifiers',null);
  if not exists (
    select from public.events where id=e and event_date is null and
      event_time_ist is null and organiser_name='Fixture organiser' and stage_name='Qualifiers'
  ) then raise exception 'Schedule was fabricated or metadata is missing'; end if;
end;
$$;
rollback;
