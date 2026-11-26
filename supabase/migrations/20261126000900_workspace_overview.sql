begin;
create function public.group_progress(target uuid default null)
returns table(group_id uuid,event_id uuid,scheduled integer,completed bigint,qualified boolean)
language sql stable security invoker set search_path=''
as $$
 with latest as (
  select distinct on(r.group_id,r.match_number) r.group_id,r.match_number,r.approved_at
  from public.result_revisions r where r.submitted and (target is null or r.event_id=target)
  order by r.group_id,r.match_number,r.version desc
 )
 select g.id,g.event_id,g.match_count,count(l.match_number) filter(where e.kind='scrim' or l.approved_at is not null),
  exists(select from public.qualification_runs q where q.group_id=g.id)
 from public.event_groups g join public.events e on e.id=g.event_id left join latest l on l.group_id=g.id
 where target is null or g.event_id=target
 group by g.id,g.event_id,g.match_count;
$$;
create function public.workspace_overview()
returns jsonb language sql stable security invoker set search_path=''
as $$
 with progress as (select * from public.group_progress()),
 items as (
  select e.id,e.kind,e.name,e.event_date,e.published_at,e.created_at,
   coalesce(sum(p.completed),0) as completed,coalesce(sum(p.scheduled),0) as scheduled
  from public.events e left join progress p on p.event_id=e.id group by e.id
 )
 select jsonb_build_object(
  'active_scrims',(select count(*) from items where kind='scrim' and completed<scheduled),
  'active_tournaments',(select count(*) from items where kind='tournament' and published_at is not null and completed<scheduled),
  'completed_matches',(select coalesce(sum(completed),0) from items),
  'organisations',(select count(*) from public.organisations),
  'recent_events',coalesce((select jsonb_agg(to_jsonb(i)) from (select * from items order by created_at desc,id limit 8) i),'[]'),
  'organisation_activity',coalesce((select jsonb_agg(to_jsonb(a)) from (
    select a.id,a.action,a.occurred_at,o.name from public.audit_events a join public.organisations o on o.id=a.organisation_id
    order by a.occurred_at desc,a.id desc limit 8
  )a),'[]')
 );
$$;
revoke all on function public.group_progress(uuid),public.workspace_overview() from public,anon,authenticated;
grant execute on function public.group_progress(uuid),public.workspace_overview() to authenticated;
commit;
