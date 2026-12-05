begin;
alter table public.match_screenshot_references
  add column removed_at timestamptz,
  add column removed_by uuid;

create function public.remove_match_screenshot_reference(target_group uuid, match_no integer, object text)
returns void language plpgsql security definer set search_path = ''
as $$
declare target_event uuid;
begin
  select event_id into target_event from public.event_groups where id = target_group for update;
  if not coalesce(public.can_upload_event_image(target_event),false) then
    raise insufficient_privilege;
  end if;

  update public.match_screenshot_references
    set removed_at = now(), removed_by = auth.uid()
    where event_id = target_event and group_id = target_group
      and match_number = match_no and object_path = object and removed_at is null;
  if not found then raise exception 'Screenshot reference is unavailable'; end if;
end;
$$;
revoke all on function public.remove_match_screenshot_reference(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.remove_match_screenshot_reference(uuid,integer,text) to authenticated;
commit;
