begin;

create function private.require_recognition_review_on_submit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not new.submitted or not exists (
    select from public.screenshot_recognition source
    where source.group_id=new.group_id and source.match_number=new.match_number
  ) then
    return null;
  end if;

  if not exists (
    select from public.match_results result
    where result.group_id=new.group_id and result.match_number=new.match_number and result.version=new.version
  ) or exists (
    select from public.match_results result
    where result.group_id=new.group_id and result.match_number=new.match_number and result.version=new.version
      and not exists (
        select from public.recognition_reviews review
        where review.group_id=result.group_id and review.match_number=result.match_number
          and review.version=result.version and review.team_id=result.team_id
          and review.verification_method='manually_confirmed'
          and review.extraction_snapshot->>'status'='ready'
      )
  ) then
    raise exception 'Matches with recognition evidence must be submitted through audited screenshot review';
  end if;
  return null;
end;
$$;

revoke all on function private.require_recognition_review_on_submit() from public,anon,authenticated;

create constraint trigger recognition_review_required_on_submit
after insert on public.result_revisions
deferrable initially deferred
for each row when (new.submitted)
execute function private.require_recognition_review_on_submit();

-- Serialize recognition attachment and submission on the same group lock.
create function private.lock_group_for_recognition_image()
returns trigger language plpgsql security definer set search_path='' as $body$
begin
  perform from public.event_groups where id=new.group_id for update;
  return new;
end;
$body$;
revoke all on function private.lock_group_for_recognition_image() from public,anon,authenticated;
create trigger lock_group_for_recognition_image
before insert on public.screenshot_recognition
for each row execute function private.lock_group_for_recognition_image();

commit;
