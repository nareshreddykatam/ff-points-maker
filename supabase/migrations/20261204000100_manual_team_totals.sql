begin;

create or replace function public.save_player_match(target_group uuid,match_no integer,expected_version integer,finalize boolean,rows jsonb,screenshot text default null)
returns integer language plpgsql security definer set search_path=''
as $$
declare event uuid; revision integer; payload jsonb:='[]'; row_data jsonb; member jsonb; team uuid; player uuid; count_kills bigint; team_slot integer; player_label text;
begin
 select g.event_id into event from public.event_groups g where id=target_group for update;
 if not private.can_write_event(event,'enter_points') then raise insufficient_privilege; end if;
 if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) not between 1 and 12 then raise exception 'Select between one and 12 teams'; end if;
 for row_data in select value from jsonb_array_elements(rows) loop
  if row_data->'players' is null or row_data->'players'='null' then
   if exists(select from public.match_lineups l where l.group_id=target_group and l.match_number=match_no and l.version=expected_version and l.team_id=(row_data->>'team_id')::uuid)
   then raise exception 'Enter player kills to preserve the existing player breakdown'; end if;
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

commit;
