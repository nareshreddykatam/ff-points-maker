begin;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(user_id),
  organisation_id uuid references public.organisations(id),
  kind text not null check (kind in ('scrim','tournament')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  event_date date not null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(owner_id, organisation_id) = 1)
);
create index events_owner_idx on public.events(owner_id);
create index events_org_idx on public.events(organisation_id);

create table public.event_groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id),
  name text not null,
  match_count integer not null check (match_count > 0),
  capacity integer not null check (capacity between 1 and 12),
  unique (event_id,id)
);
create table public.scoring_rules (
  event_id uuid primary key references public.events(id),
  placement integer[] not null check (cardinality(placement) = 12 and array_position(placement,null) is null),
  kill_multiplier numeric not null check (kill_multiplier between 0 and 1000000)
);
create table public.event_teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  active boolean not null default true,
  logo_path text,
  unique (event_id,id)
);
create unique index active_team_name_idx on public.event_teams(event_id,lower(btrim(name))) where active;
create table public.group_teams (
  event_id uuid not null,
  group_id uuid not null,
  team_id uuid not null,
  slot integer not null check (slot between 1 and 12),
  primary key (group_id,team_id),
  unique (group_id,slot),
  foreign key (event_id,group_id) references public.event_groups(event_id,id),
  foreign key (event_id,team_id) references public.event_teams(event_id,id)
);
create table public.result_revisions (
  event_id uuid not null,
  group_id uuid not null,
  match_number integer not null check (match_number > 0),
  version integer not null check (version > 0),
  submitted boolean not null,
  screenshot_path text,
  actor_id uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  primary key (group_id,match_number,version),
  unique (event_id,group_id,match_number,version),
  foreign key (event_id,group_id) references public.event_groups(event_id,id)
);
create table public.match_results (
  event_id uuid not null,
  group_id uuid not null,
  match_number integer not null,
  version integer not null,
  team_id uuid not null,
  team_name text not null,
  placement integer check (placement between 1 and 12),
  raw_kills integer check (raw_kills >= 0),
  placement_points integer,
  kill_points numeric,
  primary key (group_id,match_number,version,team_id),
  unique (group_id,match_number,version,placement),
  foreign key (event_id,group_id,match_number,version)
    references public.result_revisions(event_id,group_id,match_number,version),
  foreign key (event_id,team_id) references public.event_teams(event_id,id)
);

create function public.can_read_event(target uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists (
  select from public.events e where e.id = target and (
    e.owner_id = auth.uid() or exists (
      select from public.organisations o where o.id = e.organisation_id and (
       o.owner_id = auth.uid() or exists (
        select from public.organisation_members m where m.organisation_id=o.id and m.user_id=auth.uid()
       )
      )
    )
  )
 );
$$;

create function private.can_write_event(target uuid, capability text)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists (
  select from public.events e where e.id=target and (
    e.owner_id=auth.uid() or exists (
      select from public.organisations o where o.id=e.organisation_id and (
        o.owner_id=auth.uid() or exists (
          select from public.member_permissions p where p.organisation_id=o.id
           and p.user_id=auth.uid() and p.permission=capability
        )
      )
    )
  )
 );
$$;
revoke all on function public.can_read_event(uuid) from public,anon,authenticated;
grant execute on function public.can_read_event(uuid) to authenticated;
revoke all on function private.can_write_event(uuid,text) from public,anon,authenticated;

alter table public.events enable row level security;
revoke all on public.events from public,anon,authenticated;
grant select on public.events to authenticated;
create policy event_read on public.events for select to authenticated using (public.can_read_event(id));

do $$
declare t text;
begin
 foreach t in array array['event_groups','scoring_rules','event_teams','group_teams','result_revisions','match_results']
 loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy event_read on public.%I for select to authenticated using (public.can_read_event(event_id))',t);
 end loop;
end;
$$;

create function public.create_scrim(event_name text, starts_on date, matches integer, team_names text[], points integer[], multiplier numeric)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare event uuid; grp uuid; team text; team_key uuid; n integer := 0;
begin
 if auth.uid() is null then raise insufficient_privilege; end if;
 if coalesce(cardinality(team_names),0) not between 1 and 12 or array_position(team_names,null) is not null
 then raise exception 'Enter between one and 12 team names'; end if;
 insert into public.events(owner_id,kind,name,event_date) values (auth.uid(),'scrim',btrim(event_name),starts_on) returning id into event;
 insert into public.event_groups(event_id,name,match_count,capacity) values(event,'Scrim',matches,12) returning id into grp;
 insert into public.scoring_rules values(event,points,multiplier);
 foreach team in array team_names loop
  n := n+1;
  insert into public.event_teams(event_id,name) values(event,btrim(team)) returning id into team_key;
  insert into public.group_teams values(event,grp,team_key,n);
 end loop;
 return event;
end;
$$;

create function public.save_match(target_group uuid, match_no integer, expected_version integer, finalize boolean, rows jsonb, screenshot text default null)
returns integer language plpgsql security definer set search_path = ''
as $$
declare event uuid; limit_matches integer; current_version integer; rule public.scoring_rules; actual integer;
begin
 select event_id,match_count into event,limit_matches from public.event_groups where id=target_group for update;
 if not private.can_write_event(event,'enter_points') then raise insufficient_privilege; end if;
 if match_no is null or match_no not between 1 and limit_matches then raise exception 'Match outside configured range'; end if;
 select coalesce(max(version),0) into current_version from public.result_revisions
 where group_id=target_group and match_number=match_no;
 if current_version is distinct from expected_version then raise exception 'Match has changed. Reload before saving.'; end if;
 if current_version > 0 and exists(select from public.result_revisions where group_id=target_group and match_number=match_no and submitted)
    and not private.can_write_event(event,'edit_results') then raise insufficient_privilege; end if;
 if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) not between 1 and 12
 then raise exception 'Select between one and 12 rostered teams'; end if;
 if screenshot is not null and (split_part(screenshot,'/',1) <> event::text or not exists (
   select from storage.objects where bucket_id='match-screenshots' and name=screenshot
 )) then raise exception 'Screenshot is outside this event'; end if;
 select * into strict rule from public.scoring_rules where event_id=event;
 current_version := current_version+1;
 insert into public.result_revisions values(event,target_group,match_no,current_version,finalize,screenshot,auth.uid(),now());
 insert into public.match_results
 select event,target_group,match_no,current_version,t.id,coalesce(
   (select old.team_name from public.match_results old where old.group_id=target_group and old.match_number=match_no and old.version=current_version-1 and old.team_id=t.id),
   t.name
 ), x.placement,x.kills,rule.placement[x.placement],x.kills::numeric * rule.kill_multiplier
 from jsonb_to_recordset(rows) as x(team_id uuid,placement integer,kills integer)
 join public.event_teams t on t.event_id=event and t.id=x.team_id
 where ((t.active and exists(select from public.group_teams gt where gt.group_id=target_group and gt.team_id=t.id))
   or exists(select from public.match_results old where old.group_id=target_group and old.match_number=match_no and old.version=current_version-1 and old.team_id=t.id))
   and (not finalize or (x.placement is not null and x.kills is not null));
 get diagnostics actual = row_count;
 if actual <> jsonb_array_length(rows) then raise exception 'Use eligible teams and complete submitted results'; end if;
 return current_version;
end;
$$;

create function public.event_standings(target uuid, target_group uuid default null, match_no integer default null)
returns table(rank bigint,team_id uuid,team_name text,matches_played bigint,booyahs bigint,placement_points bigint,raw_kills bigint,kill_points numeric,total_points numeric)
language sql stable security invoker set search_path = ''
as $$
 with latest as (
  select distinct on (r.group_id,r.match_number) r.group_id,r.match_number,r.version
  from public.result_revisions r where r.event_id=target and r.submitted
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

create function public.update_scrim_team(target_group uuid, team_key uuid, team_name text, remove_team boolean default false)
returns uuid language plpgsql security definer set search_path=''
as $$
declare event uuid; taken integer; available integer; result uuid;
begin
 select g.event_id into event from public.event_groups g join public.events e on e.id=g.event_id
 where g.id=target_group and e.kind='scrim' for update of g;
 if not private.can_write_event(event,'manage_slots') then raise insufficient_privilege; end if;
 if team_key is not null then
  update public.event_teams set name=case when remove_team then name else btrim(team_name) end,active=not remove_team
   where event_id=event and id=team_key and active returning id into result;
  if result is null then raise exception 'Team unavailable'; end if;
  return result;
 end if;
 select count(*) into taken from public.event_teams where event_id=event and active;
 if taken>=12 then raise exception 'A scrim can have at most 12 active teams'; end if;
 -- Removed teams retain historical result rows. Their roster slots can be reused.
 select n into available from generate_series(1,12) n where not exists (
  select from public.group_teams g join public.event_teams t on t.id=g.team_id
  where g.group_id=target_group and g.slot=n and t.active
 ) order by n limit 1;
 delete from public.group_teams where group_id=target_group and slot=available;
 insert into public.event_teams(event_id,name) values(event,btrim(team_name)) returning id into result;
 insert into public.group_teams values(event,target_group,result,available);
 return result;
end;
$$;

revoke all on function public.create_scrim(text,date,integer,text[],integer[],numeric),
 public.save_match(uuid,integer,integer,boolean,jsonb,text),public.event_standings(uuid,uuid,integer),
 public.update_scrim_team(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.create_scrim(text,date,integer,text[],integer[],numeric),
 public.save_match(uuid,integer,integer,boolean,jsonb,text),public.event_standings(uuid,uuid,integer),
 public.update_scrim_team(uuid,uuid,text,boolean) to authenticated;

update storage.buckets set file_size_limit=10485760,allowed_mime_types=array['image/png','image/jpeg','image/webp'] where id='match-screenshots';
create policy screenshot_event_read on storage.objects for select to authenticated using (
 bucket_id='match-screenshots' and public.can_read_event(
  case when split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then split_part(name,'/',1)::uuid end
 )
);
create function public.can_upload_event_image(event uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select private.can_write_event(event,'enter_points') or private.can_write_event(event,'edit_results'); $$;
revoke all on function public.can_upload_event_image(uuid) from public,anon,authenticated;
grant execute on function public.can_upload_event_image(uuid) to authenticated;
create policy screenshot_event_insert on storage.objects for insert to authenticated with check (
 bucket_id='match-screenshots' and public.can_upload_event_image(
  case when split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then split_part(name,'/',1)::uuid end
 )
);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('event-branding','event-branding',false,2097152,array['image/png','image/jpeg','image/webp']);
create function public.can_manage_event_slots(event uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select private.can_write_event(event,'manage_slots'); $$;
revoke all on function public.can_manage_event_slots(uuid) from public,anon,authenticated;
grant execute on function public.can_manage_event_slots(uuid) to authenticated;
create policy branding_event_read on storage.objects for select to authenticated using (
 bucket_id='event-branding' and public.can_read_event(
  case when split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then split_part(name,'/',1)::uuid end
 )
);
create policy branding_event_insert on storage.objects for insert to authenticated with check (
 bucket_id='event-branding' and public.can_manage_event_slots(
  case when split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then split_part(name,'/',1)::uuid end
 )
);
create function public.set_team_logo(event uuid, team uuid, object_path text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not private.can_write_event(event,'manage_slots') then raise insufficient_privilege; end if;
 if split_part(object_path,'/',1) is distinct from event::text or not exists (
  select from storage.objects where bucket_id='event-branding' and name=object_path
 ) then raise exception 'Logo is outside the event'; end if;
 update public.event_teams set logo_path=object_path where event_id=event and id=team and active;
 if not found then raise exception 'Team unavailable'; end if;
end;
$$;
revoke all on function public.set_team_logo(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.set_team_logo(uuid,uuid,text) to authenticated;
commit;
