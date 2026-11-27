begin;
create unique index event_roster_normalized_ign
 on public.event_roster_snapshot(event_id,lower(regexp_replace(normalize(ign,NFKC),'[^[:alnum:]]','','g')));

create function public.move_registered_player(target uuid,player uuid)
returns void language plpgsql security definer set search_path='' as $$
declare scope uuid; current_team uuid; active_sub boolean; available integer;
begin
 select coalesce(owner_id,organisation_id) into scope from public.registered_teams where id=target;
 if not coalesce(private.registry_scope(scope,true),false) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(scope::text,0));
 select m.team_id,m.substitute into current_team,active_sub from public.registered_memberships m
 join public.registered_players p on p.id=m.player_id
 where m.player_id=player and p.scope_id=scope and m.left_at is null;
 if current_team is null then raise exception 'Player is unavailable in this workspace'; end if;
 if current_team=target then return; end if;
 select i into available from generate_series(1,6) i where not exists(
  select from public.registered_memberships m where m.team_id=target and m.slot=i and m.left_at is null
 ) order by i limit 1;
 if available is null then raise exception 'The destination team already has six players'; end if;
 update public.registered_memberships set left_at=now() where player_id=player and left_at is null;
 insert into public.registered_memberships(team_id,player_id,slot,substitute) values(target,player,available,active_sub);
end; $$;

create function public.add_registered_team_to_group(target_group uuid,roster uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare e public.events; g public.event_groups; reg public.registered_teams; t uuid; available integer;
begin
 select e1.* into e from public.events e1 join public.event_groups group_row on group_row.event_id=e1.id where group_row.id=target_group for update of e1;
 if not private.can_write_event(e.id,'manage_slots') then raise insufficient_privilege; end if;
 select * into g from public.event_groups where id=target_group for update;
 select * into reg from public.registered_teams where id=roster and owner_id is not distinct from e.owner_id and organisation_id is not distinct from e.organisation_id;
 if not found then raise insufficient_privilege; end if;
 if exists(select from public.result_revisions where group_id=target_group and submitted) then raise exception 'Add registered teams before the group has submitted results'; end if;
 if e.kind='scrim' then
  t:=public.update_scrim_team(target_group,null,reg.name,false);
 else
  if not exists(select from public.tournament_rounds where id=g.round_id and ordinal=1) then raise exception 'Use the direct-entry workflow for later rounds'; end if;
  select i into available from generate_series(1,g.capacity) i where not exists(select from public.group_teams where group_id=target_group and slot=i) order by i limit 1;
  if available is null then raise exception 'This group has no available slots'; end if;
  perform public.register_tournament_teams(e.id,array[reg.name]);
  select id into t from public.event_teams where event_id=e.id and lower(name)=lower(reg.name) and active;
  perform public.change_tournament_slot(e.id,g.id,available,t);
 end if;
 perform public.link_registered_team(t,roster);
 return t;
end; $$;
revoke all on function public.move_registered_player(uuid,uuid),public.add_registered_team_to_group(uuid,uuid) from public,anon,authenticated;
grant execute on function public.move_registered_player(uuid,uuid),public.add_registered_team_to_group(uuid,uuid) to authenticated;
commit;
