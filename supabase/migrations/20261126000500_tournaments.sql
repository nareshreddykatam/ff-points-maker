begin;
alter table public.events add column ends_on date check(ends_on is null or ends_on >= event_date),
 add column registered_slots integer check(registered_slots is null or registered_slots>0),
 add column published_at timestamptz, add column logo_path text;
create table public.tournament_rounds (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.events(id),
 ordinal integer not null check(ordinal>0),
 name text not null check(char_length(btrim(name)) between 1 and 80),
 unique(event_id,ordinal),unique(event_id,id)
);
alter table public.event_groups add column round_id uuid,
 add column qualifiers integer not null default 0 check(qualifiers between 0 and capacity),
 add foreign key(event_id,round_id) references public.tournament_rounds(event_id,id),
 add unique(round_id,name);
alter table public.event_teams add column entry_type text not null default 'registered' check(entry_type in ('registered','direct')),
 add column payment_status text not null default 'not_applicable' check(payment_status in ('not_applicable','pending','paid'));
create table public.advancement_routes (
 event_id uuid not null,
 source_id uuid not null,
 destination_id uuid not null,
 ordinal integer not null check(ordinal>0),
 seats integer not null check(seats between 1 and 12),
 primary key(source_id,destination_id),unique(source_id,ordinal),
 foreign key(event_id,source_id) references public.event_groups(event_id,id),
 foreign key(event_id,destination_id) references public.event_groups(event_id,id),
 check(source_id<>destination_id)
);
create index tournament_round_event_idx on public.tournament_rounds(event_id);
create index event_groups_round_idx on public.event_groups(round_id);
create index advancement_dest_idx on public.advancement_routes(destination_id);
do $$
declare t text;
begin
 foreach t in array array['tournament_rounds','advancement_routes'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy event_read on public.%I for select to authenticated using (public.can_read_event(event_id))',t);
 end loop;
end; $$;

create function public.create_tournament(target_org uuid,event_name text,starts_on date,ends date,slots integer,points integer[],multiplier numeric)
returns uuid language plpgsql security definer set search_path=''
as $$
declare result uuid; actor uuid:=auth.uid();
begin
 if actor is null or (target_org is not null and not public.owns_organisation(target_org) and not exists (
  select from public.member_permissions where organisation_id=target_org and user_id=actor and permission='create_tournament'
 )) then raise insufficient_privilege; end if;
 if slots is null or slots<1 then raise exception 'Enter a positive slot count'; end if;
 insert into public.events(owner_id,organisation_id,kind,name,event_date,ends_on,registered_slots)
 values(case when target_org is null then actor end,target_org,'tournament',btrim(event_name),starts_on,ends,slots) returning id into result;
 insert into public.scoring_rules values(result,points,multiplier);
 insert into public.audit_events(organisation_id,event_id,actor_id,action) values(target_org,result,actor,'tournament_created');
 return result;
end; $$;

create function public.add_tournament_round(target uuid,round_name text,group_count integer,group_size integer,matches integer,advancing integer)
returns uuid language plpgsql security definer set search_path=''
as $$
declare item public.events; round_key uuid; n integer;
begin
 select * into item from public.events where id=target and kind='tournament' for update;
 if not private.can_write_event(item.id,'manage_events') then raise insufficient_privilege; end if;
 if item.published_at is not null then raise exception 'Published roadmaps cannot be changed'; end if;
 if group_count is null or group_count not between 1 and 500 or group_size is null or group_size not between 1 and 12
  or matches is null or matches<1 or advancing is null or advancing not between 0 and group_size then raise exception 'Invalid group configuration'; end if;
 select coalesce(max(ordinal),0)+1 into n from public.tournament_rounds where event_id=target;
 insert into public.tournament_rounds(event_id,ordinal,name) values(target,n,btrim(round_name)) returning id into round_key;
 insert into public.event_groups(event_id,round_id,name,match_count,capacity,qualifiers)
 select target,round_key,'Group '||i,matches,group_size,advancing from generate_series(1,group_count) i;
 return round_key;
end; $$;

create function public.configure_tournament_group(target uuid,group_key uuid,group_name text,group_size integer,matches integer,advancing integer)
returns void language plpgsql security definer set search_path=''
as $$
declare item public.events;
begin
 select * into item from public.events where id=target and kind='tournament' for update;
 if not private.can_write_event(item.id,'manage_events') then raise insufficient_privilege; end if;
 if item.published_at is not null or exists(select from public.group_teams where group_id=group_key and slot>group_size)
 then raise exception 'Group configuration conflicts with the roadmap or existing allocations'; end if;
 if char_length(btrim(group_name)) not between 1 and 80 then raise exception 'Invalid group name'; end if;
 update public.event_groups set name=btrim(group_name),capacity=group_size,match_count=matches,qualifiers=advancing
 where id=group_key and event_id=target;
 if not found then raise exception 'Group unavailable'; end if;
end; $$;

create function public.set_advancement_route(target uuid,source_group uuid,destination_group uuid,seats_per_route integer,sequence integer)
returns void language plpgsql security definer set search_path=''
as $$
declare item public.events; src integer; dst integer;
begin
 select * into item from public.events where id=target and kind='tournament' for update;
 if not private.can_write_event(item.id,'manage_events') then raise insufficient_privilege; end if;
 if item.published_at is not null then raise exception 'Published roadmaps cannot be changed'; end if;
 select r.ordinal into src from public.event_groups g join public.tournament_rounds r on r.id=g.round_id where g.event_id=target and g.id=source_group;
 select r.ordinal into dst from public.event_groups g join public.tournament_rounds r on r.id=g.round_id where g.event_id=target and g.id=destination_group;
 if src is null or dst is distinct from src+1 then raise exception 'Routes must lead to the next round'; end if;
 if seats_per_route=0 then
  delete from public.advancement_routes where event_id=target and source_id=source_group and destination_id=destination_group;
 else
  insert into public.advancement_routes values(target,source_group,destination_group,sequence,seats_per_route)
  on conflict(source_id,destination_id) do update set ordinal=excluded.ordinal,seats=excluded.seats;
 end if;
end; $$;

create function public.publish_tournament(target uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare item public.events; final_round integer;
begin
 select * into item from public.events where id=target and kind='tournament' for update;
 if not private.can_write_event(item.id,'manage_events') then raise insufficient_privilege; end if;
 if item.published_at is not null then return; end if;
 select max(ordinal) into final_round from public.tournament_rounds where event_id=target;
 if final_round is null then raise exception 'Add at least one round'; end if;
 if (select coalesce(sum(g.capacity),0) from public.event_groups g join public.tournament_rounds r on r.id=g.round_id where g.event_id=target and r.ordinal=1)<item.registered_slots then raise exception 'First round lacks registered slot capacity'; end if;
 if exists(
  select from public.event_groups g join public.tournament_rounds r on r.id=g.round_id where g.event_id=target and (
    (r.ordinal=final_round and g.qualifiers<>0) or
    coalesce((select sum(a.seats) from public.advancement_routes a where a.source_id=g.id),0)<>g.qualifiers or
    (select count(*) from public.group_teams t where t.group_id=g.id)+coalesce((select sum(a.seats) from public.advancement_routes a where a.destination_id=g.id),0)>g.capacity
  )
 ) then raise exception 'Route counts, finals or destination capacity are invalid'; end if;
 update public.events set published_at=now() where id=target;
 insert into public.audit_events(organisation_id,event_id,actor_id,action) values(item.organisation_id,target,auth.uid(),'tournament_published');
end; $$;

create function public.register_tournament_teams(target uuid,team_names text[])
returns integer language plpgsql security definer set search_path=''
as $$
declare item public.events; registered integer;
begin
 select * into item from public.events where id=target and kind='tournament' for update;
 if not private.can_write_event(item.id,'manage_slots') then raise insufficient_privilege; end if;
 select count(*) into registered from public.event_teams where event_id=target and active and entry_type='registered';
 if cardinality(team_names) is null or cardinality(team_names)<1 or registered+cardinality(team_names)>item.registered_slots then raise exception 'Registration exceeds configured capacity'; end if;
 insert into public.event_teams(event_id,name) select target,btrim(name) from unnest(team_names) name;
 insert into public.audit_events(organisation_id,event_id,actor_id,action,detail) values(item.organisation_id,target,auth.uid(),'teams_registered',jsonb_build_object('count',cardinality(team_names)));
 return cardinality(team_names);
end; $$;

create function public.allocate_tournament_groups(target uuid)
returns integer language plpgsql security definer set search_path=''
as $$
declare item public.events; n integer; available integer; round_key uuid;
begin
 select * into item from public.events where id=target and kind='tournament' for update;
 if not private.can_write_event(item.id,'manage_slots') then raise insufficient_privilege; end if;
 select id into round_key from public.tournament_rounds where event_id=target and ordinal=1;
 perform from public.event_groups where round_id=round_key order by id for update;
 if exists(select from public.result_revisions rr join public.event_groups g on g.id=rr.group_id where g.round_id=round_key) then raise exception 'Cannot reshuffle groups after results have been saved'; end if;
 select coalesce(sum(capacity),0) into available from public.event_groups where round_id=round_key;
 select count(*) into n from public.event_teams where event_id=target and active and entry_type='registered';
 if n=0 or n>available then raise exception 'Register teams and configure enough initial group slots'; end if;
 insert into public.audit_events(organisation_id,event_id,actor_id,action,detail) values(item.organisation_id,target,auth.uid(),'groups_reshuffled',
 jsonb_build_object('previous',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.group_teams t join public.event_groups g on g.id=t.group_id where g.round_id=round_key)));
 delete from public.group_teams t using public.event_groups g where t.group_id=g.id and g.round_id=round_key;
 insert into public.group_teams(event_id,group_id,team_id,slot)
 with teams as(select id,row_number() over(order by random(),id) pos from public.event_teams where event_id=target and active and entry_type='registered'),
 slots as(select g.id,slot,row_number() over(order by g.name,g.id,slot) pos from public.event_groups g cross join lateral generate_series(1,g.capacity) slot where g.round_id=round_key)
 select target,s.id,t.id,s.slot from teams t join slots s using(pos);
 return n;
end; $$;

create function public.change_tournament_slot(target uuid,group_key uuid,slot_no integer,team_key uuid)
returns void language plpgsql security definer set search_path=''
as $$
declare item public.events; grp public.event_groups; old public.group_teams; prior public.group_teams; team public.event_teams; reserved integer;
begin
 select * into item from public.events where id=target and kind='tournament' for update;
 if not private.can_write_event(item.id,'manage_slots') then raise insufficient_privilege; end if;
 select * into grp from public.event_groups where event_id=target and id=group_key and round_id is not null for update;
 select * into team from public.event_teams where event_id=target and id=team_key and active;
 if grp.id is null or team.id is null or slot_no is null or slot_no not between 1 and grp.capacity then raise exception 'Invalid team, group or slot'; end if;
 select t.* into old from public.group_teams t where t.group_id=group_key and t.slot=slot_no;
 select t.* into prior from public.group_teams t join public.event_groups g on g.id=t.group_id where g.round_id=grp.round_id and t.team_id=team_key;
 if old.team_id=team_key then return; end if;
 if old.team_id is null and prior.group_id is distinct from group_key then
  select coalesce(sum(seats),0) into reserved from public.advancement_routes where destination_id=group_key;
  if (select count(*) from public.group_teams where group_id=group_key)+reserved>=grp.capacity then raise exception 'Destination capacity is reserved for qualifiers'; end if;
 end if;
 delete from public.group_teams where (group_id=group_key and slot=slot_no) or (group_id=prior.group_id and team_id=team_key);
 insert into public.group_teams values(target,group_key,team_key,slot_no);
 if old.team_id is not null and prior.group_id is not null then insert into public.group_teams values(target,prior.group_id,old.team_id,prior.slot); end if;
 insert into public.audit_events(organisation_id,event_id,actor_id,action,detail) values(item.organisation_id,target,auth.uid(),'slot_changed',
 jsonb_build_object('group',group_key,'slot',slot_no,'team',team_key,'previous',to_jsonb(old),'moved_from',to_jsonb(prior)));
end; $$;

create function public.add_direct_entry(target uuid,group_key uuid,slot_no integer,team_name text,payment text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare result uuid;
begin
 if not private.can_write_event(target,'manage_slots') then raise insufficient_privilege; end if;
 perform from public.events where id=target and kind='tournament' for update;
 if not found then raise exception 'Tournament unavailable'; end if;
 insert into public.event_teams(event_id,name,entry_type,payment_status) values(target,btrim(team_name),'direct',payment) returning id into result;
 perform public.change_tournament_slot(target,group_key,slot_no,result);
 return result;
end; $$;

create function public.edit_tournament_team(target uuid,team_key uuid,team_name text,payment text)
returns void language plpgsql security definer set search_path=''
as $$
declare item public.events;
begin
 select * into item from public.events where id=target and kind='tournament' for update;
 if not private.can_write_event(item.id,'manage_slots') then raise insufficient_privilege; end if;
 update public.event_teams set name=btrim(team_name),payment_status=case when entry_type='direct' then payment else 'not_applicable' end where event_id=target and id=team_key and active;
 if not found then raise exception 'Team unavailable'; end if;
 insert into public.audit_events(organisation_id,event_id,actor_id,action,detail) values(item.organisation_id,target,auth.uid(),'team_updated',jsonb_build_object('team',team_key));
end; $$;

create function public.tournament_slot_export(target uuid)
returns table(round_name text,group_name text,slot integer,team_name text)
language plpgsql stable security definer set search_path=''
as $$
begin
 if not private.can_write_event(target,'download_tables') then raise insufficient_privilege; end if;
 return query select r.name,g.name,s.slot,t.name from public.group_teams s join public.event_groups g on g.id=s.group_id
 join public.tournament_rounds r on r.id=g.round_id join public.event_teams t on t.id=s.team_id where s.event_id=target order by r.ordinal,g.name,s.slot;
end; $$;

revoke all on function public.create_tournament(uuid,text,date,date,integer,integer[],numeric),
 public.add_tournament_round(uuid,text,integer,integer,integer,integer),public.configure_tournament_group(uuid,uuid,text,integer,integer,integer),
 public.set_advancement_route(uuid,uuid,uuid,integer,integer),public.publish_tournament(uuid),public.register_tournament_teams(uuid,text[]),
 public.allocate_tournament_groups(uuid),public.change_tournament_slot(uuid,uuid,integer,uuid),public.add_direct_entry(uuid,uuid,integer,text,text),
 public.edit_tournament_team(uuid,uuid,text,text),public.tournament_slot_export(uuid) from public,anon,authenticated;
grant execute on function public.create_tournament(uuid,text,date,date,integer,integer[],numeric),
 public.add_tournament_round(uuid,text,integer,integer,integer,integer),public.configure_tournament_group(uuid,uuid,text,integer,integer,integer),
 public.set_advancement_route(uuid,uuid,uuid,integer,integer),public.publish_tournament(uuid),public.register_tournament_teams(uuid,text[]),
 public.allocate_tournament_groups(uuid),public.change_tournament_slot(uuid,uuid,integer,uuid),public.add_direct_entry(uuid,uuid,integer,text,text),
 public.edit_tournament_team(uuid,uuid,text,text),public.tournament_slot_export(uuid) to authenticated;
commit;
