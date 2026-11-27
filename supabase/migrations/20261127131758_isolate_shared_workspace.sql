begin;

alter policy org_branding_read on storage.objects using (
  bucket_id = 'organisation-branding'
  and exists (
    select from public.organisations o
    where o.id::text = split_part(storage.objects.name, '/', 1)
  )
);

create function private.is_shared_workspace_identity(identity uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select from auth.users u where u.id = identity
      and u.raw_app_meta_data -> 'ff_shared_workspace' = 'true'::jsonb
  );
$$;

create function public.shared_workspace_is_isolated()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_shared_workspace_identity(auth.uid())
    and not exists (select from public.platform_roles r where r.user_id = auth.uid())
    and not exists (
      select from public.organisation_members m
      join public.organisations o on o.id = m.organisation_id
      where m.user_id = auth.uid() and o.owner_id is distinct from auth.uid()
    );
$$;
create function private.reject_shared_platform_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_shared_workspace_identity(new.user_id) then
    raise exception using errcode = '42501', message = 'Shared workspace identities cannot receive platform roles';
  end if;
  return new;
end;
$$;

create function private.reject_external_shared_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_shared_workspace_identity(new.user_id) and not exists (
    select from public.organisations o
    where o.id = new.organisation_id and o.owner_id = new.user_id
  ) then
    raise exception using errcode = '42501', message = 'Shared workspace identities cannot join existing organisations';
  end if;
  return new;
end;
$$;

create trigger no_shared_platform_role before insert or update on public.platform_roles
for each row execute function private.reject_shared_platform_role();
create trigger no_external_shared_membership before insert or update on public.organisation_members
for each row execute function private.reject_external_shared_membership();

revoke all on function public.shared_workspace_is_isolated(),
  private.is_shared_workspace_identity(uuid), private.reject_shared_platform_role(),
  private.reject_external_shared_membership() from public, anon, authenticated;
grant execute on function public.shared_workspace_is_isolated() to authenticated;

commit;
