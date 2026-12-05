begin;

alter table public.event_teams add column player_tags text[] not null default '{}';

create function public.set_event_team_tags(target uuid, team uuid, tags text[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not coalesce(private.can_write_event(target, 'manage_events'), false) then
    raise insufficient_privilege;
  end if;
  if tags is null or cardinality(tags) > 12 or exists (
    select from unnest(tags) tag
    where tag is null or char_length(btrim(tag)) not between 1 and 40
  ) then raise exception 'Use up to 12 tags of 1 to 40 characters'; end if;

  update public.event_teams set player_tags = array(
    select min(btrim(tag)) from unnest(tags) tag
    group by lower(btrim(tag)) order by lower(btrim(tag))
  ) where event_id = target and id = team and active;
  if not found then raise exception 'Team is unavailable'; end if;
end;
$$;
revoke all on function public.set_event_team_tags(uuid,uuid,text[]) from public, anon, authenticated;
grant execute on function public.set_event_team_tags(uuid,uuid,text[]) to authenticated;

create table public.match_screenshot_references (
  event_id uuid not null,
  group_id uuid not null,
  match_number integer not null check (match_number > 0),
  object_path text not null,
  uploaded_at timestamptz not null,
  primary key (group_id, match_number, object_path),
  foreign key (event_id, group_id) references public.event_groups(event_id,id)
);
alter table public.match_screenshot_references enable row level security;
revoke all on public.match_screenshot_references from public, anon, authenticated;
grant select on public.match_screenshot_references to authenticated;
create policy match_references_read on public.match_screenshot_references
for select to authenticated using (public.can_read_event(event_id));

insert into public.match_screenshot_references
select event_id, group_id, match_number, object_path, uploaded_at
from public.match_screenshot_latest;

create function private.capture_match_screenshot_reference()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.match_screenshot_references
    values(new.event_id,new.group_id,new.match_number,new.object_path,new.uploaded_at)
    on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.capture_match_screenshot_reference() from public, anon, authenticated;
create trigger capture_match_screenshot_reference
after insert or update of object_path on public.match_screenshot_latest
for each row execute function private.capture_match_screenshot_reference();

create table public.match_absences (
  event_id uuid not null,
  group_id uuid not null,
  match_number integer not null,
  version integer not null,
  team_id uuid not null,
  primary key (group_id, match_number, version, team_id),
  foreign key (event_id,group_id,match_number,version)
    references public.result_revisions(event_id,group_id,match_number,version),
  foreign key (event_id,team_id) references public.event_teams(event_id,id)
);
alter table public.match_absences enable row level security;
revoke all on public.match_absences from public,anon,authenticated;
grant select on public.match_absences to authenticated;
create policy match_absences_read on public.match_absences for select to authenticated
using (public.can_read_event(event_id));

create function public.save_manual_match(
  target_group uuid, match_no integer, expected_version integer, finalize boolean,
  rows jsonb, screenshot text, absent uuid[], reason text default null
)
returns integer language plpgsql security definer set search_path = ''
as $$
declare item public.events; revision_no integer;
begin
  select e.* into item from public.event_groups g
    join public.events e on e.id=g.event_id where g.id=target_group for update of g;
  if not coalesce(private.can_write_event(item.id,'enter_points'),false) then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(rows) is distinct from 'array' or absent is null then
    raise exception 'Invalid match participation';
  end if;
  if exists (
    select from unnest(absent) a
    where a is null or not exists (
      select from public.group_teams gt where gt.group_id=target_group and gt.team_id=a
    ) or exists (select from jsonb_array_elements(rows) r where (r->>'team_id')::uuid=a)
  ) then raise exception 'An absent team must be assigned to this group and cannot have a score'; end if;
  if finalize and exists (
    select from public.group_teams gt where gt.group_id=target_group
    and not gt.team_id=any(absent)
    and not exists (select from jsonb_array_elements(rows) r where (r->>'team_id')::uuid=gt.team_id)
  ) then raise exception 'Enter a score or mark each slot absent before completing the match'; end if;
  if finalize then
    revision_no := public.submit_verified_player_match(
      target_group,match_no,expected_version,rows,screenshot,
      case when item.strict_approval then reason else 'Manual match saved by the organiser.' end
    );
  else
    revision_no := public.save_player_match(target_group,match_no,expected_version,false,rows,screenshot);
  end if;
  insert into public.match_absences(event_id,group_id,match_number,version,team_id)
    select distinct item.id,target_group,match_no,revision_no,a from unnest(absent) a;
  return revision_no;
end;
$$;
revoke all on function public.save_manual_match(uuid,integer,integer,boolean,jsonb,text,uuid[],text) from public,anon,authenticated;
grant execute on function public.save_manual_match(uuid,integer,integer,boolean,jsonb,text,uuid[],text) to authenticated;

commit;
