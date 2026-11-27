begin;

create table public.recognition_attempt_history (
 recognition_id uuid not null references public.screenshot_recognition(id),
 attempt integer not null check(attempt>0),
 actor_id uuid not null references public.profiles(user_id),
 extraction jsonb not null,
 recorded_at timestamptz not null default now(),
 primary key(recognition_id,attempt)
);
alter table public.recognition_attempt_history enable row level security;
revoke all on public.recognition_attempt_history from public,anon,authenticated;
grant select on public.recognition_attempt_history to authenticated;
create policy recognition_attempt_read on public.recognition_attempt_history for select to authenticated
using(exists(select from public.screenshot_recognition source where source.id=recognition_id));

-- Preserve the latest evidence for jobs created before versioned auditing.
insert into public.recognition_attempt_history(recognition_id,attempt,actor_id,extraction)
select id,attempts,created_by,extraction from public.screenshot_recognition where attempts>0 and extraction is not null;

alter table public.recognition_reviews add column extraction_snapshot jsonb;
update public.recognition_reviews audit set extraction_snapshot=image.extraction
from public.screenshot_recognition image where image.id=audit.recognition_id;

create function private.remember_recognition_attempt()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.can_write_event(new.event_id,'enter_points') then raise insufficient_privilege; end if;
 insert into public.recognition_attempt_history(recognition_id,attempt,actor_id,extraction)
 values(new.id,new.attempts,auth.uid(),new.extraction);
 return new;
end; $$;
revoke all on function private.remember_recognition_attempt() from public,anon,authenticated;
create trigger remember_recognition_attempt after update of extraction,attempts on public.screenshot_recognition
for each row when(new.attempts>old.attempts and new.extraction is not null) execute function private.remember_recognition_attempt();

create function private.freeze_recognition_review()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 select image.extraction into new.extraction_snapshot from public.screenshot_recognition image
 where image.id=new.recognition_id and image.group_id=new.group_id and image.match_number=new.match_number
   and auth.uid()=new.actor_id and private.can_write_event(image.event_id,'enter_points');
 if new.extraction_snapshot is null then raise insufficient_privilege; end if;
 return new;
end; $$;
revoke all on function private.freeze_recognition_review() from public,anon,authenticated;
create trigger freeze_recognition_review before insert on public.recognition_reviews
for each row execute function private.freeze_recognition_review();

commit;
