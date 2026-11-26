begin;
alter table public.result_revisions add column approved_by uuid references public.profiles(user_id),
 add column approved_at timestamptz,
 add check ((approved_by is null)=(approved_at is null) and (approved_at is null or submitted));
create table public.qualification_runs (
 group_id uuid primary key,
 event_id uuid not null,
 actor_id uuid not null references public.profiles(user_id),
 completed_at timestamptz not null default now(),
 outcomes jsonb not null check(jsonb_typeof(outcomes)='array'),
 foreign key(event_id,group_id) references public.event_groups(event_id,id)
);
create index qualification_event_idx on public.qualification_runs(event_id);
alter table public.qualification_runs enable row level security;
revoke all on public.qualification_runs from public,anon,authenticated;
grant select on public.qualification_runs to authenticated;
create policy qualification_event_read on public.qualification_runs for select to authenticated using(public.can_read_event(event_id));

create table private.correction_resolutions (
 group_id uuid not null references public.qualification_runs(group_id),
 match_number integer not null check(match_number>0),
 expected_version integer not null check(expected_version>0),
 actor_id uuid not null references public.profiles(user_id),
 reason text not null check(char_length(btrim(reason)) between 1 and 400),
 primary key(group_id,match_number,expected_version)
);
revoke all on private.correction_resolutions from public,anon,authenticated;

create function private.guard_tournament_revision()
returns trigger language plpgsql security definer set search_path=''
as $$
declare item public.events;
begin
 select * into item from public.events where id=new.event_id;
 if item.kind <> 'tournament' then return new; end if;
 if item.published_at is null then raise exception 'Publish the tournament before entering results'; end if;
 if exists (
  select from public.advancement_routes a where a.destination_id=new.group_id
  and not exists(select from public.qualification_runs q where q.group_id=a.source_id)
 ) then raise exception 'Finish all incoming qualifications before entering results'; end if;
 if exists(select from public.qualification_runs where group_id=new.group_id) and not exists(
  select from private.correction_resolutions
  where group_id=new.group_id and match_number=new.match_number and expected_version=new.version-1
 ) then raise exception 'Record an authorised correction resolution first'; end if;
 insert into public.audit_events(organisation_id,event_id,actor_id,action,detail)
 values(item.organisation_id,item.id,new.actor_id,case when new.submitted then 'tournament_result_submitted' else 'tournament_result_drafted' end,
 jsonb_build_object('group',new.group_id,'match',new.match_number,'version',new.version));
 return new;
end; $$;
revoke all on function private.guard_tournament_revision() from public,anon,authenticated;
create trigger guard_tournament_revision before insert on public.result_revisions for each row execute function private.guard_tournament_revision();

create function public.resolve_qualification_correction(target_group uuid,match_no integer,reason_text text)
returns void language plpgsql security definer set search_path=''
as $$
declare item public.events; revision integer; actor uuid:=auth.uid(); grp public.event_groups;
begin
 select * into grp from public.event_groups where id=target_group for update;
 select * into item from public.events where id=grp.event_id;
 if not private.can_write_event(item.id,'manage_events') or not private.can_write_event(item.id,'approve_results') then raise insufficient_privilege; end if;
 if not exists(select from public.qualification_runs where group_id=target_group) then raise exception 'This group has no finalised qualification'; end if;
 if char_length(btrim(reason_text)) not between 1 and 400 then raise exception 'Enter a correction reason'; end if;
 select max(version) into revision from public.result_revisions where group_id=target_group and match_number=match_no;
 if revision is null then raise exception 'No result to correct'; end if;
 insert into private.correction_resolutions values(target_group,match_no,revision,actor,btrim(reason_text))
 on conflict(group_id,match_number,expected_version) do nothing;
 if found then
  insert into public.audit_events(organisation_id,event_id,actor_id,action,detail) values(item.organisation_id,item.id,actor,'qualification_correction_resolved',
   jsonb_build_object('group',target_group,'match',match_no,'revision',revision,'reason',btrim(reason_text),'resolution','preserve_advancement'));
 end if;
end; $$;

create function public.approve_tournament_match(target_group uuid,match_no integer,target_version integer)
returns void language plpgsql security definer set search_path=''
as $$
declare item public.events; entry public.result_revisions; previous_version integer; finalised boolean; actor uuid:=auth.uid();
begin
 perform from public.event_groups where id=target_group for update;
 select * into entry from public.result_revisions where group_id=target_group and match_number=match_no and submitted order by version desc limit 1;
 select * into item from public.events where id=entry.event_id and kind='tournament';
 if not private.can_write_event(item.id,'approve_results') then raise insufficient_privilege; end if;
 if entry.version is distinct from target_version then raise exception 'Reload and approve the latest submission'; end if;
 if entry.approved_at is not null then return; end if;
 if entry.actor_id=actor and item.owner_id is distinct from actor and not public.owns_organisation(item.organisation_id) then raise exception 'Staff cannot approve their own submissions'; end if;
 select max(version) into previous_version from public.result_revisions where group_id=target_group and match_number=match_no and approved_at is not null;
 finalised:=exists(select from public.qualification_runs where group_id=target_group);
 if finalised and not exists(
  select from private.correction_resolutions where group_id=target_group and match_number=match_no and expected_version=entry.version-1
 ) then raise exception 'Record an authorised correction resolution first'; end if;
 if exists (
  (select team_id from public.match_results where group_id=target_group and match_number=match_no and version=entry.version)
  except
  (select team_id from public.match_results where group_id=target_group and match_number=match_no and version=previous_version
   union all select team_id from public.group_teams where group_id=target_group and previous_version is null)
 ) or exists (
  (select team_id from public.match_results where group_id=target_group and match_number=match_no and version=previous_version
   union all select team_id from public.group_teams where group_id=target_group and previous_version is null)
  except
  (select team_id from public.match_results where group_id=target_group and match_number=match_no and version=entry.version)
 ) then raise exception 'Approval requires results for the complete match roster'; end if;
 update public.result_revisions set approved_by=actor,approved_at=now()
 where group_id=target_group and match_number=match_no and version=target_version;
 insert into public.audit_events(organisation_id,event_id,actor_id,action,detail) values(item.organisation_id,item.id,actor,'tournament_result_approved',
 jsonb_build_object('group',target_group,'match',match_no,'version',target_version));
end; $$;

create or replace function public.event_standings(target uuid,target_group uuid default null,match_no integer default null)
returns table(rank bigint,team_id uuid,team_name text,matches_played bigint,booyahs bigint,placement_points bigint,raw_kills bigint,kill_points numeric,total_points numeric)
language sql stable security invoker set search_path=''
as $$
 with latest as (
  select distinct on (r.group_id,r.match_number) r.group_id,r.match_number,r.version
  from public.result_revisions r join public.events e on e.id=r.event_id
  where r.event_id=target and r.submitted and (e.kind='scrim' or r.approved_at is not null)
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

create function public.preview_qualification(target_group uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare grp public.event_groups; snapshot jsonb; completed integer;
begin
 select * into grp from public.event_groups where id=target_group;
 if not public.can_read_event(grp.event_id) then raise insufficient_privilege; end if;
 select outcomes into snapshot from public.qualification_runs where group_id=target_group;
 if found then return snapshot; end if;
 if grp.qualifiers=0 or not exists(select from public.events where id=grp.event_id and published_at is not null)
 then raise exception 'Publish a group with qualification seats before advancing teams'; end if;
 select count(*) into completed from (
  select distinct on (match_number) approved_at from public.result_revisions where group_id=target_group and submitted
  order by match_number,version desc
 ) latest where approved_at is not null;
 if completed<>grp.match_count then raise exception 'Approve every scheduled match before qualification'; end if;
 if (select count(*) from public.event_standings(grp.event_id,target_group))<grp.qualifiers then raise exception 'Not enough ranked teams to fill qualification seats'; end if;
 with routes as (
  select destination_id,sum(seats) over(order by ordinal) as upto,seats
  from public.advancement_routes where source_id=target_group
 )
 select jsonb_agg(to_jsonb(s)||jsonb_build_object('qualified',s.rank<=grp.qualifiers,'destination_id',r.destination_id) order by s.rank)
 into snapshot from public.event_standings(grp.event_id,target_group) s left join routes r on s.rank>r.upto-r.seats and s.rank<=r.upto;
 return snapshot;
end; $$;

create function public.finalise_qualification(target_group uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare grp public.event_groups; item public.events; snapshot jsonb; outcome record; destination public.event_groups; free_slot integer;
begin
 select e.* into item from public.events e join public.event_groups g on g.event_id=e.id where g.id=target_group for update of e;
 if not private.can_write_event(item.id,'manage_events') or not private.can_write_event(item.id,'approve_results') then raise insufficient_privilege; end if;
 select * into grp from public.event_groups where id=target_group for update;
 select outcomes into snapshot from public.qualification_runs where group_id=target_group;
 if found then return snapshot; end if;
 snapshot:=public.preview_qualification(target_group);
 perform from public.event_groups where id in (select destination_id from public.advancement_routes where source_id=target_group) order by id for update;
 for outcome in select * from jsonb_to_recordset(snapshot) as x(team_id uuid,qualified boolean,destination_id uuid) where qualified
 loop
  select * into destination from public.event_groups where id=outcome.destination_id and event_id=item.id;
  if destination.id is null then raise exception 'Missing advancement route'; end if;
  if exists(select from public.group_teams t join public.event_groups g on g.id=t.group_id where g.round_id=destination.round_id and t.team_id=outcome.team_id)
   then raise exception 'A qualified team already has a destination round slot'; end if;
  select n into free_slot from generate_series(1,destination.capacity) n where not exists(
   select from public.group_teams where group_id=destination.id and slot=n
  ) order by n limit 1;
  if free_slot is null then raise exception 'Destination group has no available slot'; end if;
  insert into public.group_teams values(item.id,destination.id,outcome.team_id,free_slot);
 end loop;
 insert into public.qualification_runs(group_id,event_id,actor_id,outcomes) values(target_group,item.id,auth.uid(),snapshot);
 insert into public.audit_events(organisation_id,event_id,actor_id,action,detail) values(item.organisation_id,item.id,auth.uid(),'group_qualified',jsonb_build_object('group',target_group,'qualified',grp.qualifiers));
 return snapshot;
end; $$;

revoke all on function public.approve_tournament_match(uuid,integer,integer),public.preview_qualification(uuid),
 public.finalise_qualification(uuid),public.resolve_qualification_correction(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.approve_tournament_match(uuid,integer,integer),public.preview_qualification(uuid),
 public.finalise_qualification(uuid),public.resolve_qualification_correction(uuid,integer,text) to authenticated;
commit;
