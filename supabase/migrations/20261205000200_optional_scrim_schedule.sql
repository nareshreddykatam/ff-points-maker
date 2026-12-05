begin;
alter table public.events
  alter column event_date drop not null,
  add column organiser_name text check (char_length(organiser_name) <= 120),
  add column stage_name text check (char_length(stage_name) <= 80),
  add column event_time_ist time without time zone;

create function public.create_scheduled_scrim(
  target uuid, event_name text, starts_on date, matches integer,
  team_names text[], points integer[], multiplier numeric,
  organiser text, stage text, starts_at time without time zone
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare created uuid;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if target is null then
    created := public.create_scrim(event_name,starts_on,matches,team_names,points,multiplier);
  else
    created := public.create_org_scrim(target,event_name,starts_on,matches,team_names,points,multiplier);
  end if;
  update public.events
  set organiser_name=nullif(btrim(organiser),''),
      stage_name=nullif(btrim(stage),''),event_time_ist=starts_at
  where id=created;
  return created;
end;
$$;
revoke all on function public.create_scheduled_scrim(uuid,text,date,integer,text[],integer[],numeric,text,text,time) from public,anon,authenticated;
grant execute on function public.create_scheduled_scrim(uuid,text,date,integer,text[],integer[],numeric,text,text,time) to authenticated;
commit;
