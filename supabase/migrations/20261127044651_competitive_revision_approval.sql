begin;

alter table public.events add column strict_approval boolean not null default false;
alter table public.result_revisions add column strict_approval boolean not null default false;

create function public.set_event_strict_approval(target uuid, enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(private.can_write_event(target,'manage_events'),false) then raise insufficient_privilege; end if;
  perform from public.event_groups where event_id=target order by id for update;
  if not enabled and exists (
    select from public.result_revisions r where r.event_id=target and r.strict_approval and r.submitted and r.approved_at is null
      and not exists(select from public.result_revisions n where n.group_id=r.group_id and n.match_number=r.match_number and n.submitted and n.version>r.version)
  ) then raise exception 'Approve pending strict submissions before disabling strict mode'; end if;
  update public.events set strict_approval=enabled where id=target;
end;
$$;

create function private.capture_result_approval_mode() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  select strict_approval into new.strict_approval from public.events where id=new.event_id;
  return new;
end;
$$;
create trigger capture_result_approval_mode before insert on public.result_revisions
for each row execute function private.capture_result_approval_mode();

create table public.manual_result_verification (
  event_id uuid not null references public.events(id),
  group_id uuid not null,
  match_number integer not null,
  version integer not null,
  reviewer_id uuid not null references public.profiles(user_id),
  evidence_path text not null,
  reason text not null check (char_length(btrim(reason)) between 8 and 500),
  verified_rows jsonb not null,
  created_at timestamptz not null default now(),
  primary key(group_id,match_number,version),
  foreign key(group_id,match_number,version) references public.result_revisions(group_id,match_number,version)
);
alter table public.manual_result_verification enable row level security;
revoke all on public.manual_result_verification from public,anon,authenticated;
grant select on public.manual_result_verification to authenticated;
create policy manual_result_verification_read on public.manual_result_verification
for select to authenticated using(public.can_read_event(event_id));

create function public.submit_verified_player_match(target_group uuid,match_no integer,expected_version integer,rows jsonb,screenshot text,reason text)
returns integer language plpgsql security definer set search_path='' as $manual$
declare event uuid; version_no integer;
begin
  select event_id into event from public.event_groups where id=target_group for update;
  if event is null or not coalesce(private.can_write_event(event,'enter_points'),false) then raise insufficient_privilege; end if;
  if coalesce(char_length(btrim(reason)),0) not between 8 and 500 then
    raise exception 'Enter a verification reason for this revision';
  end if;
  if screenshot is null or not starts_with(screenshot,event::text||'/'||target_group::text||'/'||match_no||'/') then
    raise exception 'Attach original screenshot evidence for this match';
  end if;
  if jsonb_typeof(rows) is distinct from 'array' then raise exception 'Expected checked result rows'; end if;
  if exists(select from jsonb_array_elements(rows) row
    where jsonb_typeof(row->'players') is distinct from 'array' or row->'players'='[]'::jsonb) then
    raise exception 'Enter verified individual eliminations for every team';
  end if;
  version_no:=public.save_player_match(target_group,match_no,expected_version,true,rows,screenshot);
  insert into public.manual_result_verification(event_id,group_id,match_number,version,reviewer_id,evidence_path,reason,verified_rows)
  values(event,target_group,match_no,version_no,auth.uid(),screenshot,btrim(reason),rows);
  return version_no;
end;
$manual$;
revoke all on function public.submit_verified_player_match(uuid,integer,integer,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.submit_verified_player_match(uuid,integer,integer,jsonb,text,text) to authenticated;

create function private.validate_strict_result() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (
    (select gt.team_id from public.group_teams gt join public.event_teams team on team.id=gt.team_id
     where gt.group_id=new.group_id and team.active)
    except
    (select team_id from public.match_results where group_id=new.group_id and match_number=new.match_number and version=new.version)
  ) or exists (
    (select team_id from public.match_results where group_id=new.group_id and match_number=new.match_number and version=new.version)
    except
    (select gt.team_id from public.group_teams gt join public.event_teams team on team.id=gt.team_id
     where gt.group_id=new.group_id and team.active)
  ) then raise exception 'Strict submission requires a result for every active team'; end if;
  if not exists(select from public.manual_result_verification v where v.group_id=new.group_id and v.match_number=new.match_number and v.version=new.version) and exists (
    select from public.match_results result
    where result.group_id=new.group_id and result.match_number=new.match_number and result.version=new.version
    and not exists (
      select from public.recognition_reviews review
      where review.group_id=result.group_id and review.match_number=result.match_number
        and review.version=result.version and review.team_id=result.team_id
        and review.verification_method='manually_confirmed'
    )
  ) then raise exception 'Strict submission requires verified evidence for every team'; end if;
  return null;
end;
$$;
create constraint trigger verify_strict_result after insert on public.result_revisions
deferrable initially deferred for each row when (new.submitted and new.strict_approval)
execute function private.validate_strict_result();

create function private.require_independent_result_approval() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.strict_approval and new.approved_by is not distinct from new.actor_id then
    raise exception 'A different authorised organiser must approve this revision';
  end if;
  return new;
end;
$$;
create trigger require_independent_result_approval before update of approved_by on public.result_revisions
for each row execute function private.require_independent_result_approval();

create function public.approve_scrim_revision(target_group uuid, match_no integer, target_version integer) returns void
language plpgsql security definer set search_path='' as $$
declare entry public.result_revisions; event public.events;
begin
  perform from public.event_groups where id=target_group for update;
  select * into entry from public.result_revisions where group_id=target_group and match_number=match_no and submitted
    order by version desc limit 1;
  select * into event from public.events where id=entry.event_id and kind='scrim';
  if event.id is null or not coalesce(private.can_write_event(event.id,'approve_results'),false) then raise insufficient_privilege; end if;
  if entry.version is distinct from target_version or not entry.strict_approval then raise exception 'Reload the latest strict submission'; end if;
  if entry.approved_at is not null then return; end if;
  update public.result_revisions set approved_at=now(),approved_by=auth.uid()
    where group_id=target_group and match_number=match_no and version=target_version;
  insert into public.audit_events(organisation_id,event_id,actor_id,action,detail)
  values(event.organisation_id,event.id,auth.uid(),'scrim_result_approved',
    jsonb_build_object('group',target_group,'match',match_no,'version',target_version));
end;
$$;

revoke all on function private.capture_result_approval_mode(),private.validate_strict_result(),private.require_independent_result_approval(),
  public.set_event_strict_approval(uuid,boolean),public.approve_scrim_revision(uuid,integer,integer)
  from public,anon,authenticated;
grant execute on function public.set_event_strict_approval(uuid,boolean),public.approve_scrim_revision(uuid,integer,integer) to authenticated;
create or replace function public.event_standings(target uuid,target_group uuid default null,match_no integer default null)
returns table(rank bigint,team_id uuid,team_name text,matches_played bigint,booyahs bigint,placement_points bigint,raw_kills bigint,kill_points numeric,total_points numeric)
language sql stable security invoker set search_path=''
as $$
 with latest as (
  select distinct on (r.group_id,r.match_number) r.group_id,r.match_number,r.version
  from public.result_revisions r join public.events e on e.id=r.event_id
  where r.event_id=target and r.submitted and ((e.kind='scrim' and not r.strict_approval) or r.approved_at is not null)
    and (target_group is null or r.group_id=target_group) and (match_no is null or r.match_number=match_no)
  order by r.group_id,r.match_number,r.version desc
 ), summed as (
  select m.team_id,min(m.team_name) as team_name,count(*) as matches_played,count(*) filter(where m.placement=1) as booyahs,
    sum(m.placement_points) as placement_points,sum(m.raw_kills) as raw_kills,sum(m.kill_points) as kill_points,
    sum(m.placement_points+m.kill_points) as total_points
  from latest l join public.match_results m using(group_id,match_number,version)
  where m.event_id=target group by m.team_id
 )
 select row_number() over(order by s.total_points desc,s.raw_kills desc,s.booyahs desc,s.placement_points desc,lower(s.team_name) collate "C",s.team_id),
 s.* from summed s order by 1;
$$;

create or replace function public.player_leaderboard(target uuid,target_group uuid default null,match_no integer default null)
returns table(rank bigint,player_id uuid,player_name text,team_name text,matches bigint,kills bigint,average numeric)
language sql stable security invoker set search_path=''
as $$
 with latest as (
  select distinct on(r.group_id,r.match_number) r.group_id,r.match_number,r.version
  from public.result_revisions r join public.events e on e.id=r.event_id
  where r.event_id=target and r.submitted and((e.kind='scrim' and not r.strict_approval) or r.approved_at is not null)
   and(target_group is null or r.group_id=target_group) and(match_no is null or r.match_number=match_no)
  order by r.group_id,r.match_number,r.version desc
 ), stats as (
  select l.player_id,min(l.player_name) as player_name,min(m.team_name) as team_name,count(*) as matches,sum(l.kills) as kills,round(avg(l.kills),2) as average
  from latest x join public.match_lineups l using(group_id,match_number,version)
  join public.match_results m using(group_id,match_number,version,team_id) group by l.player_id
 )
 select row_number() over(order by s.kills desc, s.average desc,lower(s.player_name) collate "C",s.player_id),s.* from stats s order by 1;
$$;

create or replace function public.group_progress(target uuid default null)
returns table(group_id uuid,event_id uuid,scheduled integer,completed bigint,qualified boolean)
language sql stable security invoker set search_path=''
as $$
 with latest as (
  select distinct on(r.group_id,r.match_number) r.group_id,r.match_number,r.approved_at,r.strict_approval
  from public.result_revisions r where r.submitted and (target is null or r.event_id=target)
  order by r.group_id,r.match_number,r.version desc
 )
 select g.id,g.event_id,g.match_count,count(l.match_number) filter(where (e.kind='scrim' and not l.strict_approval) or l.approved_at is not null),
  exists(select from public.qualification_runs q where q.group_id=g.id)
 from public.event_groups g join public.events e on e.id=g.event_id left join latest l on l.group_id=g.id
 where target is null or g.event_id=target
 group by g.id,g.event_id,g.match_count;
$$;

commit;
