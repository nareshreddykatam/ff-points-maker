begin;

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.platform_roles (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  role text not null check (role = 'super_admin'),
  primary key (user_id, role)
);

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (user_id),
  name text not null check (btrim(name) <> '')
);
create index organisations_owner_idx on public.organisations (owner_id);

create table public.organisation_members (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  primary key (organisation_id, user_id)
);
create index organisation_members_user_idx on public.organisation_members (user_id);

create table public.member_permissions (
  organisation_id uuid not null,
  user_id uuid not null,
  permission text not null check (permission in (
    'create_tournament', 'manage_slots', 'enter_points',
    'edit_results', 'approve_results', 'download_tables'
  )),
  primary key (organisation_id, user_id, permission),
  foreign key (organisation_id, user_id)
    references public.organisation_members (organisation_id, user_id) on delete cascade
);

alter table public.profiles enable row level security;
alter table public.platform_roles enable row level security;
alter table public.organisations enable row level security;
alter table public.organisation_members enable row level security;
alter table public.member_permissions enable row level security;

-- Start with read-only grants. Later migrations add scoped write operations.
revoke all on public.profiles, public.platform_roles, public.organisations,
  public.organisation_members, public.member_permissions from public, anon, authenticated;

grant select on public.profiles, public.organisations,
  public.organisation_members, public.member_permissions to authenticated;

create policy profiles_self_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));

create policy memberships_self_read on public.organisation_members for select to authenticated
  using (user_id = (select auth.uid()));

create policy organisations_scoped_read on public.organisations for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.organisation_members member
      where member.organisation_id = organisations.id
        and member.user_id = (select auth.uid())
    )
  );

create policy permissions_self_read on public.member_permissions for select to authenticated
  using (user_id = (select auth.uid()));

-- An auth user gets a profile without importing mutable provider metadata.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.create_profile_for_auth_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function private.create_profile_for_auth_user() from public, anon, authenticated;

create trigger create_profile_after_signup
  after insert on auth.users for each row
  execute function private.create_profile_for_auth_user();

insert into public.profiles (user_id)
  select id from auth.users on conflict (user_id) do nothing;

-- Access remains denied until screenshot and template workflows add scoped policies.
insert into storage.buckets (id, name, public)
values ('match-screenshots', 'match-screenshots', false),
       ('restricted-template-assets', 'restricted-template-assets', false);

commit;
