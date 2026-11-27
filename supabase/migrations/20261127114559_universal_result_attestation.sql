begin;
alter table public.manual_result_verification alter column evidence_path drop not null;

create or replace function public.submit_verified_player_match(target_group uuid,match_no integer,expected_version integer,rows jsonb,screenshot text,reason text)
returns integer language plpgsql security definer set search_path='' as $$
declare item public.events; version_no integer;
begin
  select e.* into item from public.event_groups g join public.events e on e.id=g.event_id
    where g.id=target_group for update of g;
  if item.id is null or not coalesce(private.can_write_event(item.id,'enter_points'),false) then raise insufficient_privilege; end if;
  if coalesce(char_length(btrim(reason)),0) not between 8 and 500 then
    raise exception 'Enter a verification reason for this revision';
  end if;
  if (item.strict_approval and screenshot is null) or
     (screenshot is not null and not starts_with(screenshot,item.id::text||'/'||target_group::text||'/'||match_no||'/')) then
    raise exception 'Attach original screenshot evidence for this match';
  end if;
  if jsonb_typeof(rows) is distinct from 'array' then raise exception 'Expected checked result rows'; end if;
  if item.strict_approval and exists(select from jsonb_array_elements(rows) row
    where jsonb_typeof(row->'players') is distinct from 'array' or row->'players'='[]'::jsonb) then
    raise exception 'Enter verified individual eliminations for every team';
  end if;
  version_no:=public.save_player_match(target_group,match_no,expected_version,true,rows,screenshot);
  insert into public.manual_result_verification(event_id,group_id,match_number,version,reviewer_id,evidence_path,reason,verified_rows)
  values(item.id,target_group,match_no,version_no,auth.uid(),screenshot,btrim(reason),rows);
  return version_no;
end;
$$;

create function public.submit_verified_team_match(reason text,target_group uuid,match_no integer,expected_version integer,finalize boolean,rows jsonb,screenshot text default null)
returns integer language plpgsql security definer set search_path='' as $$
declare item public.events; version_no integer;
begin
  select e.* into item from public.event_groups g join public.events e on e.id=g.event_id
    where g.id=target_group for update of g;
  if item.id is null or not coalesce(private.can_write_event(item.id,'enter_points'),false) then raise insufficient_privilege; end if;
  if finalize and item.strict_approval then raise exception 'Strict verification requires individual eliminations'; end if;
  if finalize and coalesce(char_length(btrim(reason)),0) not between 8 and 500 then raise exception 'Enter a verification reason for this revision'; end if;
  if screenshot is not null and not starts_with(screenshot,item.id::text||'/'||target_group::text||'/'||match_no||'/') then
    raise exception 'Screenshot is outside this match';
  end if;
  version_no:=public.save_match(target_group,match_no,expected_version,finalize,rows,screenshot);
  if finalize then
    insert into public.manual_result_verification(event_id,group_id,match_number,version,reviewer_id,evidence_path,reason,verified_rows)
    values(item.id,target_group,match_no,version_no,auth.uid(),screenshot,btrim(reason),rows);
  end if;
  return version_no;
end;
$$;
revoke all on function public.submit_verified_team_match(text,uuid,integer,integer,boolean,jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_verified_team_match(text,uuid,integer,integer,boolean,jsonb,text) to authenticated;

create function private.require_verified_result_submission() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (
    select from public.manual_result_verification receipt
    where receipt.group_id=new.group_id and receipt.match_number=new.match_number
      and receipt.version=new.version and receipt.reviewer_id=new.actor_id
  ) then return null; end if;
  if exists (
    select from public.match_results result
    where result.group_id=new.group_id and result.match_number=new.match_number and result.version=new.version
  ) and not exists (
    select from public.match_results result
    where result.group_id=new.group_id and result.match_number=new.match_number and result.version=new.version
    and not exists (
      select from public.recognition_reviews review
      where review.group_id=result.group_id and review.match_number=result.match_number
        and review.version=result.version and review.team_id=result.team_id and review.actor_id=new.actor_id
        and review.verification_method='manually_confirmed' and review.extraction_snapshot->>'status'='ready'
    )
  ) then return null; end if;
  raise exception 'Submit a verified result through manual or audited screenshot review';
end;
$$;
revoke all on function private.require_verified_result_submission() from public,anon,authenticated;

create constraint trigger verified_submission_required
after insert on public.result_revisions deferrable initially deferred
for each row when (new.submitted) execute function private.require_verified_result_submission();
commit;
