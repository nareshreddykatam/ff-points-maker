begin;
create table public.registered_teams(
 id uuid primary key default gen_random_uuid(), owner_id uuid references public.profiles(user_id),
 organisation_id uuid references public.organisations(id), name text not null check(length(btrim(name)) between 1 and 80),
 tag text check(length(tag)<=24), check(num_nonnulls(owner_id,organisation_id)=1)
);
create unique index registered_team_name on public.registered_teams(coalesce(owner_id,organisation_id),lower(btrim(name)));
create table public.registered_players(
 id uuid primary key default gen_random_uuid(), scope_id uuid not null,
 ign text not null check(length(btrim(ign)) between 1 and 80),
 uid text check(uid ~ '^[0-9]{4,24}$'),
 aliases text[] not null default '{}' check(cardinality(aliases)<=12)
);
create unique index registered_player_uid on public.registered_players(scope_id,uid) where uid is not null;
create table public.registered_memberships(
 id bigint generated always as identity primary key,
 team_id uuid not null references public.registered_teams(id),
 player_id uuid not null references public.registered_players(id),
 slot integer not null check(slot between 1 and 6),
 substitute boolean not null default false,
 joined_at timestamptz not null default now(),
 left_at timestamptz check(left_at is null or left_at>=joined_at)
);
create unique index registered_active_slot on public.registered_memberships(team_id,slot) where left_at is null;
create unique index registered_active_player on public.registered_memberships(player_id) where left_at is null;
alter table public.event_teams add column registered_team_id uuid references public.registered_teams(id);
create unique index event_registered_team on public.event_teams(event_id,registered_team_id) where registered_team_id is not null and active;
create table public.event_roster_snapshot(
 event_id uuid not null, team_id uuid not null, player_id uuid not null references public.registered_players(id),
 slot integer not null check(slot between 1 and 6), ign text not null, uid text, aliases text[] not null,
 team_tag text, substitute boolean not null,
 primary key(event_id,player_id), unique(team_id,slot),
 foreign key(event_id,team_id) references public.event_teams(event_id,id)
);
create table public.screenshot_recognition(
 id uuid primary key default gen_random_uuid(), event_id uuid not null,
 group_id uuid not null, match_number integer not null check(match_number>0), object_path text not null,
 digest text not null check(digest ~ '^[0-9a-f]{64}$'),
 created_by uuid not null references public.profiles(user_id), created_at timestamptz not null default now(),
 extraction jsonb, attempts integer not null default 0,
 unique(group_id,match_number,digest),
 foreign key(event_id,group_id) references public.event_groups(event_id,id)
);
create index recognition_event_idx on public.screenshot_recognition(event_id);
create table public.recognition_reviews(
 group_id uuid not null, match_number integer not null, version integer not null,
 team_id uuid not null, recognition_id uuid not null references public.screenshot_recognition(id),
 actor_id uuid not null references public.profiles(user_id), approved_at timestamptz not null default now(),
 correction jsonb not null,
 primary key(group_id,match_number,version,team_id),
 foreign key(group_id,match_number,version,team_id) references public.match_results(group_id,match_number,version,team_id)
);
create function private.registry_scope(scope uuid,write_access boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select scope=auth.uid() or exists(select from public.organisations o where o.id=scope and
  (o.owner_id=auth.uid() or case when write_access then exists(
   select from public.member_permissions p where p.organisation_id=scope and p.user_id=auth.uid() and p.permission='manage_slots'
  ) else exists(select from public.organisation_members m where m.organisation_id=scope and m.user_id=auth.uid()) end));
$$;
create function public.can_read_registry(scope uuid)
returns boolean language sql stable security definer set search_path='' as $$ select private.registry_scope(scope,false); $$;
revoke all on function private.registry_scope(uuid,boolean),public.can_read_registry(uuid) from public,anon,authenticated;
grant execute on function public.can_read_registry(uuid) to authenticated;
do $$
declare item text;
begin
 foreach item in array array['registered_teams','registered_players','registered_memberships','event_roster_snapshot','screenshot_recognition','recognition_reviews'] loop
  execute format('alter table public.%I enable row level security',item);
  execute format('revoke all on public.%I from public,anon,authenticated',item);
  execute format('grant select on public.%I to authenticated',item);
 end loop;
end; $$;
create policy registry_teams_read on public.registered_teams for select to authenticated using(public.can_read_registry(coalesce(owner_id,organisation_id)));
create policy registry_players_read on public.registered_players for select to authenticated using(public.can_read_registry(scope_id));
create policy registry_memberships_read on public.registered_memberships for select to authenticated using(exists(select from public.registered_teams t where t.id=team_id));
create policy roster_snapshot_read on public.event_roster_snapshot for select to authenticated using(public.can_read_event(event_id));
create policy recognition_read on public.screenshot_recognition for select to authenticated using(public.can_read_event(event_id));
create policy recognition_review_read on public.recognition_reviews for select to authenticated using(exists(select from public.screenshot_recognition r where r.id=recognition_id));

create function public.save_registered_rosters(org uuid, teams jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare scope uuid:=coalesce(org,auth.uid()); item jsonb; member jsonb; target uuid; player uuid; sequence integer; n integer:=0; uid_value text; prior bigint;
begin
 if auth.uid() is null or not coalesce(private.registry_scope(scope,true),false) then raise insufficient_privilege; end if;
 if teams is null or jsonb_typeof(teams)<>'array' or jsonb_array_length(teams) not between 1 and 100 then raise exception 'Register between one and 100 teams'; end if;
 perform pg_advisory_xact_lock(hashtextextended(scope::text,0));
 for item in select value from jsonb_array_elements(teams) loop
  if item->>'name' is null or jsonb_typeof(item->'players') is distinct from 'array' or jsonb_array_length(item->'players') not between 1 and 6 then raise exception 'Each team needs a name and one to six players'; end if;
  select id into target from public.registered_teams where coalesce(owner_id,organisation_id)=scope and lower(name)=lower(btrim(item->>'name'));
  if target is null then
   insert into public.registered_teams(owner_id,organisation_id,name,tag)
   values(case when org is null then auth.uid() end,org,btrim(item->>'name'),nullif(btrim(item->>'tag'),'')) returning id into target;
  else
   update public.registered_teams set tag=nullif(btrim(item->>'tag'),'') where id=target;
  end if;
  update public.registered_memberships set left_at=now() where team_id=target and left_at is null;
  sequence:=0;
  for member in select value from jsonb_array_elements(item->'players') loop
   sequence:=sequence+1;
   uid_value:=nullif(btrim(member->>'uid'),'');
   if uid_value is not null then
    select id into player from public.registered_players where scope_id=scope and uid=uid_value;
   else
    select p.id into player from public.registered_players p join public.registered_memberships m on m.player_id=p.id
    where m.team_id=target and p.uid is null and lower(normalize(p.ign,NFKC))=lower(normalize(btrim(member->>'ign'),NFKC)) order by m.id desc limit 1;
   end if;
   if player is null then
    insert into public.registered_players(scope_id,ign,uid,aliases)
    values(scope,btrim(member->>'ign'),uid_value,array(select jsonb_array_elements_text(coalesce(member->'aliases','[]')))) returning id into player;
   else
    select id into prior from public.registered_memberships where player_id=player and left_at is null and team_id=target;
    if prior is not null then raise exception 'A player appears more than once in a roster'; end if;
    update public.registered_players set ign=btrim(member->>'ign'),aliases=array(select jsonb_array_elements_text(coalesce(member->'aliases','[]'))) where id=player;
   end if;
   update public.registered_memberships set left_at=now() where player_id=player and left_at is null;
   insert into public.registered_memberships(team_id,player_id,slot,substitute) values(target,player,sequence,coalesce((member->>'substitute')::boolean,false));
  end loop;
  n:=n+1;
 end loop;
 return n;
end; $$;
create function public.link_registered_team(target uuid, roster uuid)
returns void language plpgsql security definer set search_path='' as $$
declare t public.event_teams; e public.events; reg public.registered_teams;
begin
 select * into t from public.event_teams where id=target and active for update;
 if not private.can_write_event(t.event_id,'manage_slots') then raise insufficient_privilege; end if;
 select * into e from public.events where id=t.event_id;
 select * into reg from public.registered_teams where id=roster and owner_id is not distinct from e.owner_id and organisation_id is not distinct from e.organisation_id;
 if not found then raise insufficient_privilege; end if;
 if t.registered_team_id is not null or exists(select from public.match_results where team_id=target) then raise exception 'Team rosters are frozen once linked or scored'; end if;
 insert into public.event_roster_snapshot
 select t.event_id,t.id,p.id,m.slot,p.ign,p.uid,p.aliases,reg.tag,m.substitute from public.registered_memberships m
 join public.registered_players p on p.id=m.player_id where m.team_id=roster and m.left_at is null;
 if not found then raise exception 'This team has no registered players'; end if;
 update public.event_teams set registered_team_id=roster where id=t.id;
end; $$;
create function public.add_recognition_image(target_group uuid, match_no integer, path text, fingerprint text)
returns uuid language plpgsql security definer set search_path='' as $$
declare g public.event_groups; result uuid;
begin
 select * into g from public.event_groups where id=target_group;
 if not private.can_write_event(g.event_id,'enter_points') then raise insufficient_privilege; end if;
 if match_no not between 1 and g.match_count or path not like g.event_id::text||'/'||target_group::text||'/'||match_no::text||'/ocr-%'
 or not exists(select from storage.objects where bucket_id='match-screenshots' and name=path) then raise exception 'Invalid recognition image'; end if;
 insert into public.screenshot_recognition(event_id,group_id,match_number,object_path,digest,created_by)
 values(g.event_id,target_group,match_no,path,fingerprint,auth.uid()) on conflict(group_id,match_number,digest) do nothing returning id into result;
 if result is null then raise exception 'Duplicate screenshot'; end if;
 return result;
end; $$;
create function public.save_recognition_extraction(target uuid, payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare event uuid;
begin
 select event_id into event from public.screenshot_recognition where id=target;
 if not private.can_write_event(event,'enter_points') then raise insufficient_privilege; end if;
 if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>524288 then raise exception 'Invalid OCR extraction'; end if;
 update public.screenshot_recognition set extraction=payload,attempts=attempts+1 where id=target;
end; $$;
create function public.approve_recognition_results(target_group uuid,match_no integer,expected_version integer,publish boolean,rows jsonb,sources jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare source record; version_no integer; event uuid;
begin
 select event_id into event from public.event_groups where id=target_group for update;
 if not private.can_write_event(event,'enter_points') then raise insufficient_privilege; end if;
 if sources is null or jsonb_typeof(sources)<>'array' or jsonb_array_length(sources) not between 1 and 12 then raise exception 'Select between one and 12 recognition sources'; end if;
 for source in select * from jsonb_to_recordset(sources) as x(team_id uuid,recognition_id uuid) loop
  if not exists(select from public.screenshot_recognition r where r.id=source.recognition_id and r.group_id=target_group and r.match_number=match_no and r.extraction is not null)
     or not exists(select from jsonb_array_elements(rows) entry where (entry->>'team_id')::uuid=source.team_id) then raise exception 'Recognition source does not match this result'; end if;
 end loop;
 version_no:=public.save_player_match(target_group,match_no,expected_version,publish,rows,null);
 insert into public.recognition_reviews(group_id,match_number,version,team_id,recognition_id,actor_id,correction)
 select target_group,match_no,version_no,x.team_id,x.recognition_id,auth.uid(),entry
 from jsonb_to_recordset(sources) as x(team_id uuid,recognition_id uuid)
 cross join lateral jsonb_array_elements(rows) entry where (entry->>'team_id')::uuid=x.team_id;
 return version_no;
end; $$;
revoke all on function public.save_registered_rosters(uuid,jsonb),public.link_registered_team(uuid,uuid),
 public.add_recognition_image(uuid,integer,text,text),public.save_recognition_extraction(uuid,jsonb),
 public.approve_recognition_results(uuid,integer,integer,boolean,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.save_registered_rosters(uuid,jsonb),public.link_registered_team(uuid,uuid),
 public.add_recognition_image(uuid,integer,text,text),public.save_recognition_extraction(uuid,jsonb),
 public.approve_recognition_results(uuid,integer,integer,boolean,jsonb,jsonb) to authenticated;
commit;
