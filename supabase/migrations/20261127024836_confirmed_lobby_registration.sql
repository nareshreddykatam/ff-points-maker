begin;

create function public.confirm_lobby_roster(target_group uuid, slot_no integer, expected_team uuid, roster_players jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  event public.events;
  team public.event_teams;
  scope uuid;
  roster uuid;
begin
  select e.* into event
    from public.event_groups g join public.events e on e.id=g.event_id
    where g.id=target_group for update of g;
  if event.id is null or not coalesce(private.can_write_event(event.id,'manage_slots'),false) then
    raise insufficient_privilege;
  end if;
  scope:=coalesce(event.organisation_id,event.owner_id);
  if not coalesce(private.registry_scope(scope,true),false) then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(scope::text,0));
  select t.* into team from public.group_teams gt join public.event_teams t on t.id=gt.team_id
    where gt.group_id=target_group and gt.slot=slot_no and t.active for update of t;
  if team.id is distinct from expected_team or team.id is null then
    raise exception 'Slot assignment changed. Refresh before confirming the lobby.';
  end if;
  if team.registered_team_id is not null then raise exception 'This slot already has a linked roster'; end if;
  if exists (select from public.match_results where team_id=team.id) then
    raise exception 'This slot already has match results';
  end if;
  if jsonb_typeof(roster_players) is distinct from 'array' then raise exception 'Enter up to six reviewed players'; end if;
  if jsonb_array_length(roster_players) not between 1 and 6 or exists (
    select from jsonb_array_elements(roster_players) p
    where jsonb_typeof(p->'ign') is distinct from 'string'
      or coalesce(char_length(btrim(p->>'ign')),0) not between 1 and 80
      or p ? 'uid' or p ? 'aliases' or p ? 'id'
  ) then raise exception 'Enter one to six reviewed player names'; end if;
  if exists (
    select from jsonb_array_elements(roster_players) p
    group by lower(normalize(btrim(p->>'ign'), NFKC)) having count(*)>1
  ) then raise exception 'A player name is repeated in this lineup'; end if;
  if exists (
    select from public.event_roster_snapshot sr
    where sr.event_id=event.id and sr.team_id<>team.id
      and exists (select from jsonb_array_elements(roster_players) p
        where lower(normalize(btrim(p->>'ign'),NFKC))=lower(normalize(sr.ign,NFKC)))
  ) then raise exception 'A player name already appears on another event team'; end if;
  if exists (
    select from public.registered_teams t where coalesce(t.owner_id,t.organisation_id)=scope
      and lower(t.name)=lower(team.name)
  ) then raise exception 'A reusable roster with this name exists. Review and link it separately.'; end if;
  perform public.save_registered_rosters(event.organisation_id,
    jsonb_build_array(jsonb_build_object('name',team.name,'players',roster_players)));
  select t.id into strict roster from public.registered_teams t
  where coalesce(t.owner_id,t.organisation_id)=scope and lower(t.name)=lower(team.name);
  perform public.link_registered_team(team.id,roster);
end;
$$;
revoke all on function public.confirm_lobby_roster(uuid,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.confirm_lobby_roster(uuid,integer,uuid,jsonb) to authenticated;
commit;
