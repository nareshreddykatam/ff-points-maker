begin;

alter table public.recognition_reviews
  add column verification_method text,
  add column verification_note text,
  add constraint recognition_review_verification_check check (
    (verification_method is null and verification_note is null)
    or (verification_method is not distinct from 'manually_confirmed'
        and verification_note is not null
        and char_length(btrim(verification_note)) between 8 and 500)
  );

create or replace function public.approve_recognition_results(
  target_group uuid, match_no integer, expected_version integer,
  publish boolean, rows jsonb, sources jsonb
)
returns integer language plpgsql security definer set search_path='' as $$
declare version_no integer; event uuid;
begin
  select event_id into event from public.event_groups where id=target_group for update;
  if not private.can_write_event(event,'enter_points') then raise insufficient_privilege; end if;

  if jsonb_typeof(rows) is distinct from 'array'
    or jsonb_typeof(sources) is distinct from 'array' then
    raise exception 'Provide result rows and screenshot reviews';
  end if;
  if jsonb_array_length(rows) not between 1 and 12
    or jsonb_array_length(sources) not between 1 and 12 then
    raise exception 'Select between one and 12 results and screenshot reviews';
  end if;

  if exists (
    select from jsonb_to_recordset(sources) s(team_id uuid, recognition_id uuid, verification_note text)
    left join public.screenshot_recognition image
      on image.id=s.recognition_id and image.group_id=target_group
      and image.match_number=match_no and image.extraction->>'status'='ready'
    where image.id is null
      or coalesce(char_length(btrim(s.verification_note)), 0) not between 8 and 500
      or not exists (select from jsonb_array_elements(rows) entry where (entry->>'team_id')::uuid=s.team_id)
  ) then
    raise exception 'Each reviewed team needs a ready screenshot from this match and a verification note';
  end if;

  if (select count(distinct s.team_id) from jsonb_to_recordset(sources) s(team_id uuid))
       <> jsonb_array_length(sources) then
    raise exception 'Select one reviewed result per team';
  end if;

  if publish and jsonb_array_length(rows) <> jsonb_array_length(sources) then
    raise exception 'Confirm screenshot evidence for every result before publishing';
  end if;

  if exists (
    select from jsonb_array_elements(rows) entry
    where exists (
      select from jsonb_to_recordset(sources) s(team_id uuid)
      where s.team_id=(entry->>'team_id')::uuid
    ) and (
      jsonb_typeof(entry->'players') is distinct from 'array'
      or entry->'players' = '[]'::jsonb
    )
  ) then
    raise exception 'Each reviewed team needs confirmed player kills';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(rows) entry
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(entry->'players')='array' then entry->'players' else '[]'::jsonb end
    ) player
    group by lower(normalize(btrim(player->>'name'), NFKC))
    having count(distinct entry->>'team_id') > 1
  ) then
    raise exception 'A player name appears on more than one team. Verify the identities before saving';
  end if;

  version_no := public.save_player_match(target_group,match_no,expected_version,publish,rows,null);
  insert into public.recognition_reviews(
    group_id,match_number,version,team_id,recognition_id,actor_id,correction,
    verification_method,verification_note
  )
  select target_group,match_no,version_no,s.team_id,s.recognition_id,auth.uid(),entry,
    'manually_confirmed',btrim(s.verification_note)
  from jsonb_to_recordset(sources) s(team_id uuid,recognition_id uuid,verification_note text)
  cross join lateral jsonb_array_elements(rows) entry where (entry->>'team_id')::uuid=s.team_id;
  return version_no;
end; $$;

commit;
