begin;

create function public.save_recognition_review_draft(target uuid, edits jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare event uuid;
begin
  select event_id into event from public.screenshot_recognition
    where id=target and extraction->>'status'='ready' for update;
  if event is null or not coalesce(private.can_write_event(event,'enter_points'),false) then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(edits) is distinct from 'array'
      or octet_length(edits::text)>65536 then raise exception 'Invalid review draft'; end if;
  if jsonb_array_length(edits)>12 then raise exception 'Review up to 12 teams'; end if;
  update public.screenshot_recognition
    set extraction=jsonb_set(extraction,'{reviewDraft}',edits),attempts=attempts+1
    where id=target;
end;
$$;
revoke all on function public.save_recognition_review_draft(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_recognition_review_draft(uuid,jsonb) to authenticated;

commit;
