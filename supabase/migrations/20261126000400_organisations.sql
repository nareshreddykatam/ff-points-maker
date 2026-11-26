begin;
alter table public.organisations add column logo_path text;
alter table public.member_permissions drop constraint member_permissions_permission_check;
alter table public.member_permissions add check (permission in (
 'create_tournament','manage_slots','enter_points','edit_results','approve_results',
 'download_tables','create_scrim','manage_events'
));
create table public.organisation_invitations (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations(id),
 email text not null check (char_length(email) between 3 and 254),
 token_hash text not null unique,
 created_by uuid not null references public.profiles(user_id),
 expires_at timestamptz not null default now()+interval '7 days',
 used_at timestamptz
);
alter table public.organisation_invitations enable row level security;
revoke all on public.organisation_invitations from public,anon,authenticated;
create table public.audit_events (
 id bigint generated always as identity primary key,
 organisation_id uuid references public.organisations(id),
 event_id uuid references public.events(id),
 actor_id uuid not null references public.profiles(user_id),
 action text not null,
 detail jsonb not null default '{}',
 occurred_at timestamptz not null default now()
);
create index audit_org_recent_idx on public.audit_events(organisation_id,occurred_at desc);
alter table public.audit_events enable row level security;
revoke all on public.audit_events from public,anon,authenticated;
grant select on public.audit_events to authenticated;

create function public.owns_organisation(target uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select from public.organisations o where o.id=target and o.owner_id=auth.uid()); $$;
revoke all on function public.owns_organisation(uuid) from public,anon,authenticated;
grant execute on function public.owns_organisation(uuid) to authenticated;
create policy membership_owner_read on public.organisation_members for select to authenticated using (public.owns_organisation(organisation_id));
create policy permission_owner_read on public.member_permissions for select to authenticated using (public.owns_organisation(organisation_id));
create policy audit_owner_read on public.audit_events for select to authenticated using (public.owns_organisation(organisation_id));

create function public.create_organisation(org_name text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare result uuid; actor uuid:=auth.uid();
begin
 if actor is null then raise insufficient_privilege; end if;
 if char_length(btrim(org_name)) not between 1 and 120 then raise exception 'Enter an organisation name'; end if;
 insert into public.organisations(owner_id,name) values(actor,btrim(org_name)) returning id into result;
 insert into public.organisation_members values(result,actor);
 insert into public.audit_events(organisation_id,actor_id,action) values(result,actor,'organisation_created');
 return result;
end; $$;

create function public.update_organisation(target uuid, org_name text, object_path text default null)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not public.owns_organisation(target) then raise insufficient_privilege; end if;
 if char_length(btrim(org_name)) not between 1 and 120 then raise exception 'Enter an organisation name'; end if;
 if object_path is not null and (split_part(object_path,'/',1) <> target::text or not exists (
  select from storage.objects where bucket_id='organisation-branding' and name=object_path
 )) then raise exception 'Logo is outside this organisation'; end if;
 update public.organisations set name=btrim(org_name),logo_path=coalesce(object_path,logo_path) where id=target;
 insert into public.audit_events(organisation_id,actor_id,action) values(target,auth.uid(),'organisation_updated');
end; $$;

create function public.invite_staff(target uuid, recipient text)
returns text language plpgsql security definer set search_path=''
as $$
declare secret text:=encode(extensions.gen_random_bytes(32),'hex'); clean text:=lower(btrim(recipient));
begin
 if not public.owns_organisation(target) then raise insufficient_privilege; end if;
 if clean is null or clean !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Invalid recipient email'; end if;
 insert into public.organisation_invitations(organisation_id,email,token_hash,created_by)
 values(target,clean,encode(sha256(convert_to(secret,'UTF8')),'hex'),auth.uid());
 insert into public.audit_events(organisation_id,actor_id,action) values(target,auth.uid(),'staff_invited');
 return secret;
end; $$;

create function public.accept_staff_invite(invitation text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare target public.organisation_invitations; actor uuid:=auth.uid(); verified_email text;
begin
 if actor is null then raise insufficient_privilege; end if;
 select lower(email) into verified_email from auth.users where id=actor and email_confirmed_at is not null;
 select * into target from public.organisation_invitations
 where token_hash=encode(sha256(convert_to(invitation,'UTF8')),'hex') and used_at is null and expires_at>now() for update;
 if not found or verified_email is distinct from target.email then raise exception 'Invitation unavailable'; end if;
 insert into public.organisation_members values(target.organisation_id,actor) on conflict do nothing;
 update public.organisation_invitations set used_at=now() where id=target.id;
 insert into public.audit_events(organisation_id,actor_id,action) values(target.organisation_id,actor,'staff_joined');
 return target.organisation_id;
end; $$;

create function public.set_staff_permissions(target uuid, member uuid, capabilities text[], remove_member boolean default false)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not public.owns_organisation(target) or member=auth.uid() then raise insufficient_privilege; end if;
 perform from public.organisation_members where organisation_id=target and user_id=member for update;
 if not found then raise exception 'Staff membership unavailable'; end if;
 if remove_member then
  delete from public.organisation_members where organisation_id=target and user_id=member;
 else
  delete from public.member_permissions where organisation_id=target and user_id=member;
  insert into public.member_permissions select target,member,permission from (select distinct unnest(capabilities) permission) permissions;
 end if;
 insert into public.audit_events(organisation_id,actor_id,action,detail)
 values(target,auth.uid(),case when remove_member then 'staff_removed' else 'staff_permissions_changed' end,jsonb_build_object('member',member));
end; $$;

create function public.staff_directory(target uuid)
returns table(user_id uuid,label text)
language plpgsql stable security definer set search_path=''
as $$
begin
 if not public.owns_organisation(target) then raise insufficient_privilege; end if;
 return query select u.id,coalesce(p.display_name,u.email,u.id::text)
 from public.organisation_members m join auth.users u on u.id=m.user_id
 join public.profiles p on p.user_id=m.user_id where m.organisation_id=target;
end; $$;

create function public.create_org_scrim(target uuid,event_name text,starts_on date,matches integer,team_names text[],points integer[],multiplier numeric)
returns uuid language plpgsql security definer set search_path=''
as $$
declare event uuid;
begin
 if not public.owns_organisation(target) and not exists (
  select from public.member_permissions where organisation_id=target and user_id=auth.uid() and permission='create_scrim'
 ) then raise insufficient_privilege; end if;
 event:=public.create_scrim(event_name,starts_on,matches,team_names,points,multiplier);
 update public.events set owner_id=null,organisation_id=target where id=event;
 insert into public.audit_events(organisation_id,event_id,actor_id,action) values(target,event,auth.uid(),'scrim_created');
 return event;
end; $$;
revoke all on function public.create_org_scrim(uuid,text,date,integer,text[],integer[],numeric) from public,anon,authenticated;
grant execute on function public.create_org_scrim(uuid,text,date,integer,text[],integer[],numeric) to authenticated;

revoke all on function public.create_organisation(text),public.update_organisation(uuid,text,text),
 public.invite_staff(uuid,text),public.accept_staff_invite(text),public.set_staff_permissions(uuid,uuid,text[],boolean),
 public.staff_directory(uuid) from public,anon,authenticated;
grant execute on function public.create_organisation(text),public.update_organisation(uuid,text,text),
 public.invite_staff(uuid,text),public.accept_staff_invite(text),public.set_staff_permissions(uuid,uuid,text[],boolean),
 public.staff_directory(uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('organisation-branding','organisation-branding',false,2097152,array['image/png','image/jpeg','image/webp']);
create policy org_branding_read on storage.objects for select to authenticated using (
 bucket_id='organisation-branding' and exists(select from public.organisations o where o.id::text=split_part(name,'/',1))
);
create policy org_branding_insert on storage.objects for insert to authenticated with check (
 bucket_id='organisation-branding' and public.owns_organisation(
  case when split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then split_part(name,'/',1)::uuid end
 )
);
commit;
