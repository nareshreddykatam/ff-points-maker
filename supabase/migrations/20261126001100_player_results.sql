begin;
create table public.players(
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.events(id),
 display_name text not null check(char_length(btrim(display_name)) between 1 and 80),
 unique(event_id,id)
);
create table public.team_player_memberships(
 event_id uuid not null,
 team_id uuid not null,
 player_id uuid not null,
 joined_at timestamptz not null default now(),
 primary key(team_id,player_id),
 foreign key(event_id,team_id) references public.event_teams(event_id,id),
 foreign key(event_id,player_id) references public.players(event_id,id)
);
create index player_membership_event_idx on public.team_player_memberships(event_id);
create table public.match_lineups(
 event_id uuid not null,
 group_id uuid not null,
 match_number integer not null,
 version integer not null,
 team_id uuid not null,
 slot integer not null check(slot between 1 and 6),
 player_id uuid not null,
 player_name text not null check(char_length(btrim(player_name)) between 1 and 80),
 kills integer not null check(kills>=0),
 primary key(group_id,match_number,version,team_id,slot),
 unique(group_id,match_number,version,team_id,player_id),
 foreign key(event_id,group_id,match_number,version) references public.result_revisions(event_id,group_id,match_number,version),
 foreign key(group_id,match_number,version,team_id) references public.match_results(group_id,match_number,version,team_id),
 foreign key(team_id,player_id) references public.team_player_memberships(team_id,player_id)
);
create index match_lineups_event_idx on public.match_lineups(event_id);
create table public.match_screenshot_latest(
 event_id uuid not null, group_id uuid not null, match_number integer not null check(match_number>0),
 object_path text not null, uploaded_at timestamptz not null default now(),
 primary key(group_id,match_number),foreign key(event_id,group_id) references public.event_groups(event_id,id)
);

do $$
declare t text;
begin
 foreach t in array array['players','team_player_memberships','match_lineups','match_screenshot_latest'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy event_read on public.%I for select to authenticated using(public.can_read_event(event_id))',t);
 end loop;
end; $$;

create function public.attach_match_screenshot(target_group uuid,match_no integer,object text)
returns void language plpgsql security definer set search_path=''
as $$
declare grp public.event_groups;
begin
 select * into grp from public.event_groups where id=target_group;
 if not public.can_upload_event_image(grp.event_id) then raise insufficient_privilege; end if;
 if match_no is null or match_no not between 1 and grp.match_count or object is null or
   object not like grp.event_id::text||'/'||target_group::text||'/'||match_no::text||'/%' or
   not exists(select from storage.objects where bucket_id='match-screenshots' and name=object)
 then raise exception 'Invalid match screenshot'; end if;
 insert into public.match_screenshot_latest(event_id,group_id,match_number,object_path)
 values(grp.event_id,target_group,match_no,object)
 on conflict(group_id,match_number) do update set object_path=excluded.object_path,uploaded_at=now();
end; $$;
revoke all on function public.attach_match_screenshot(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.attach_match_screenshot(uuid,integer,text) to authenticated;

create function public.save_player_match(target_group uuid,match_no integer,expected_version integer,finalize boolean,rows jsonb,screenshot text default null)
returns integer language plpgsql security definer set search_path=''
as $$
declare event uuid; revision integer; payload jsonb:='[]'; row_data jsonb; member jsonb; team uuid; player uuid; count_kills bigint; team_slot integer; player_label text;
begin
 select g.event_id into event from public.event_groups g where id=target_group for update;
 if not private.can_write_event(event,'enter_points') then raise insufficient_privilege; end if;
 if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) not between 1 and 12 then raise exception 'Select between one and 12 teams'; end if;
 for row_data in select value from jsonb_array_elements(rows) loop
  if row_data->'players' is null or row_data->'players'='null' then
   if not exists(select from public.match_results m where m.group_id=target_group and m.match_number=match_no and m.version=expected_version and m.team_id=(row_data->>'team_id')::uuid and m.raw_kills=(row_data->>'kills')::int)
      or exists(select from public.match_lineups l where l.group_id=target_group and l.match_number=match_no and l.version=expected_version and l.team_id=(row_data->>'team_id')::uuid)
   then raise exception 'Team-only scores may only retain historical values'; end if;
   payload:=payload||jsonb_build_array(row_data);
  else
   if jsonb_typeof(row_data->'players')<>'array' or jsonb_array_length(row_data->'players')>6 then raise exception 'Use up to six player slots'; end if;
   if exists(select from jsonb_array_elements(row_data->'players') x where coalesce(char_length(btrim(x->>'name')),0) not between 1 and 80 or coalesce(x->>'kills','') !~ '^\d{1,10}$' or (x->>'kills')::numeric>2147483647 or coalesce(x->>'slot','') !~ '^[1-6]$')
   then raise exception 'Enter valid player names, slots and whole non-negative kills'; end if;
   select coalesce(sum((x->>'kills')::int),0) into count_kills from jsonb_array_elements(row_data->'players') x;
   if count_kills>2147483647 then raise exception 'Team kills exceed the supported range'; end if;
   payload:=payload||jsonb_build_array(jsonb_set(row_data,'{kills}',to_jsonb(count_kills)));
  end if;
 end loop;
 revision:=public.save_match(target_group,match_no,expected_version,finalize,payload,screenshot);
 for row_data in select value from jsonb_array_elements(rows) loop
  if jsonb_typeof(row_data->'players') is distinct from 'array' then continue; end if;
  team:=(row_data->>'team_id')::uuid;
  for member in select value from jsonb_array_elements(row_data->'players') loop
   player_label:=btrim(member->>'name'); team_slot:=(member->>'slot')::int; player:=null;
   if member->>'id' is not null then
    select m.player_id into player from public.team_player_memberships m where m.event_id=event and m.team_id=team and m.player_id=(member->>'id')::uuid;
    if player is null then raise exception 'Player is outside this team'; end if;
    update public.players set display_name=player_label where id=player;
   else
    select p.id into player from public.players p join public.team_player_memberships m on m.player_id=p.id
    where m.team_id=team and lower(p.display_name)=lower(player_label) order by p.id limit 1;
   end if;
   if player is null then
    insert into public.players(event_id,display_name) values(event,player_label) returning id into player;
    insert into public.team_player_memberships(event_id,team_id,player_id) values(event,team,player);
   end if;
   insert into public.match_lineups values(event,target_group,match_no,revision,team,team_slot,player,player_label,(member->>'kills')::int);
  end loop;
 end loop;
 return revision;
end; $$;

create function public.player_defaults(target uuid)
returns table(team_id uuid,slot integer,player_id uuid,player_name text)
language sql stable security invoker set search_path=''
as $$
 select distinct on(l.team_id,l.slot) l.team_id,l.slot,l.player_id,p.display_name
 from public.match_lineups l join public.players p on p.id=l.player_id
 join public.result_revisions r on r.group_id=l.group_id and r.match_number=l.match_number and r.version=l.version
 where l.event_id=target order by l.team_id,l.slot,r.created_at desc,l.group_id,l.version desc;
$$;
create function public.player_leaderboard(target uuid,target_group uuid default null,match_no integer default null)
returns table(rank bigint,player_id uuid,player_name text,team_name text,matches bigint,kills bigint,average numeric)
language sql stable security invoker set search_path=''
as $$
 with latest as (
  select distinct on(r.group_id,r.match_number) r.group_id,r.match_number,r.version
  from public.result_revisions r join public.events e on e.id=r.event_id
  where r.event_id=target and r.submitted and(e.kind='scrim' or r.approved_at is not null)
   and(target_group is null or r.group_id=target_group) and(match_no is null or r.match_number=match_no)
  order by r.group_id,r.match_number,r.version desc
 ), stats as (
  select l.player_id,min(l.player_name) as player_name,min(m.team_name) as team_name,count(*) as matches,sum(l.kills) as kills,round(avg(l.kills),2) as average
  from latest x join public.match_lineups l using(group_id,match_number,version)
  join public.match_results m using(group_id,match_number,version,team_id) group by l.player_id
 )
 select row_number() over(order by s.kills desc, s.average desc,lower(s.player_name) collate "C",s.player_id),s.* from stats s order by 1;
$$;
revoke all on function public.save_player_match(uuid,integer,integer,boolean,jsonb,text),public.player_defaults(uuid),public.player_leaderboard(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.save_player_match(uuid,integer,integer,boolean,jsonb,text),public.player_defaults(uuid),public.player_leaderboard(uuid,uuid,integer) to authenticated;
commit;
