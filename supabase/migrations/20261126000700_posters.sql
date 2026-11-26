begin;
create table public.poster_templates (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check(slug ~ '^[a-z0-9-]{1,80}$'),
 name text not null check(char_length(btrim(name)) between 1 and 80),
 visibility text not null check(visibility in ('public','restricted')),
 published boolean not null default false,
 version integer not null default 1 check(version>0)
);
create table public.poster_template_versions (
 template_id uuid not null references public.poster_templates(id),
 version integer not null check(version>0),
 design jsonb not null check(jsonb_typeof(design)='object'),
 created_at timestamptz not null default now(),
 primary key(template_id,version)
);
alter table public.poster_templates add foreign key(id,version)
 references public.poster_template_versions(template_id,version) deferrable initially deferred;
create table public.poster_template_grants (
 template_id uuid not null references public.poster_templates(id),
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 granted_at timestamptz not null default now(),
 primary key(template_id,user_id)
);
create index template_grant_user_idx on public.poster_template_grants(user_id);
alter table public.poster_templates enable row level security;
alter table public.poster_template_versions enable row level security;
alter table public.poster_template_grants enable row level security;
revoke all on public.poster_templates,public.poster_template_versions,public.poster_template_grants from public,anon,authenticated;
grant select on public.poster_templates,public.poster_template_versions to authenticated;
create function public.can_use_poster_template(target uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and exists (
  select from public.poster_templates t where t.id=target and t.published and (
   t.visibility='public' or exists(select from public.poster_template_grants g where g.template_id=t.id and g.user_id=auth.uid())
  )
 );
$$;
revoke all on function public.can_use_poster_template(uuid) from public,anon,authenticated;
grant execute on function public.can_use_poster_template(uuid) to authenticated;
create policy template_visible on public.poster_templates for select to authenticated using(public.can_use_poster_template(id));
create policy template_version_visible on public.poster_template_versions for select to authenticated using(
 public.can_use_poster_template(template_id) and exists(select from public.poster_templates t where t.id=template_id and t.version=poster_template_versions.version)
);
update storage.buckets set file_size_limit=5242880,allowed_mime_types=array['image/png','image/jpeg','image/webp'] where id='restricted-template-assets';
create policy template_asset_read on storage.objects for select to authenticated using(
 bucket_id='restricted-template-assets' and public.can_use_poster_template(
  case when split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then split_part(name,'/',1)::uuid end
 )
);

insert into public.poster_templates(id,slug,name,visibility,published) values
 ('7b200000-0000-4000-8000-000000000001','competitive','Match Circuit','public',true),
 ('7b200000-0000-4000-8000-000000000002','minimal','Clean Scorecard','public',true),
 ('7b200000-0000-4000-8000-000000000003','cinematic','Night Arena','public',true);
insert into public.poster_template_versions(template_id,version,design) values
 ('7b200000-0000-4000-8000-000000000001',1,'{"style":"competitive","accent":"#bef264","background":"#121714","text":"#f4f8f0","font":"system-ui"}'),
 ('7b200000-0000-4000-8000-000000000002',1,'{"style":"minimal","accent":"#2454a6","background":"#eef2f7","text":"#161e2c","font":"system-ui"}'),
 ('7b200000-0000-4000-8000-000000000003',1,'{"style":"cinematic","accent":"#ffa46b","background":"#17101e","text":"#f9f1ff","font":"Georgia"}');

create function public.poster_payload(target uuid,template uuid,poster_type text,target_group uuid default null,match_no integer default null)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare item public.events; grp public.event_groups; definition public.poster_template_versions; rows jsonb; round_name text; org_logo text;
begin
 if not private.can_write_event(target,'download_tables') or not public.can_use_poster_template(template) then raise insufficient_privilege; end if;
 select * into strict item from public.events where id=target;
 select v.* into strict definition from public.poster_template_versions v join public.poster_templates t on t.id=v.template_id and t.version=v.version where t.id=template;
 if target_group is not null then
  select * into grp from public.event_groups where id=target_group and event_id=target;
  if grp.id is null then raise exception 'Group unavailable'; end if;
  select name into round_name from public.tournament_rounds where id=grp.round_id;
 end if;
 if poster_type='match' and (grp.id is null or match_no is null or match_no not between 1 and grp.match_count)
 then raise exception 'Select a valid match'; end if;
 if poster_type='qualification' then
  select outcomes into rows from public.qualification_runs where group_id=grp.id;
 elsif poster_type='slots' and item.kind='tournament' then
  select coalesce(jsonb_agg(jsonb_build_object('team_id',s.team_id,'rank',s.slot,'team_name',s.team_name,'context',s.round_name||' · '||s.group_name) order by s.ordinal,s.group_name,s.slot),'[]')
  into rows from (
    select t.team_id,t.slot,et.name team_name,r.ordinal,r.name round_name,g.name group_name
    from public.group_teams t join public.event_groups g on g.id=t.group_id
    join public.tournament_rounds r on r.id=g.round_id join public.event_teams et on et.id=t.team_id
    where t.event_id=target and (target_group is null or t.group_id=target_group)
  ) s;
 elsif poster_type in ('overall','match') then
  select jsonb_agg(to_jsonb(s) order by s.rank) into rows from public.event_standings(target,target_group,case when poster_type='match' then match_no end) s;
 else raise exception 'Unsupported poster type'; end if;
 select logo_path into org_logo from public.organisations where id=item.organisation_id;
 return jsonb_build_object('event_name',item.name,'date',item.event_date,'round',round_name,
  'group',case when item.kind='tournament' then grp.name end,'match',case when poster_type='match' then match_no end,
  'rows',coalesce(rows,'[]'),'design',definition.design,'version',definition.version,
  'event_logo',item.logo_path,'organisation_logo',org_logo,
  'team_logos',coalesce((select jsonb_object_agg(id,logo_path) from public.event_teams where event_id=target and logo_path is not null),'{}'));
end; $$;

create function public.set_event_logo(target uuid,object_path text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not private.can_write_event(target,'manage_events') then raise insufficient_privilege; end if;
 if split_part(object_path,'/',1) is distinct from target::text or not exists(
  select from storage.objects where bucket_id='event-branding' and name=object_path
 ) then raise exception 'Logo is outside this event'; end if;
 update public.events set logo_path=object_path where id=target;
end; $$;
create function public.can_upload_event_branding(target uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select private.can_write_event(target,'manage_events'); $$;
create policy branding_event_manager_insert on storage.objects for insert to authenticated with check(
 bucket_id='event-branding' and public.can_upload_event_branding(
  case when split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then split_part(name,'/',1)::uuid end
 )
);
revoke all on function public.poster_payload(uuid,uuid,text,uuid,integer),public.set_event_logo(uuid,text),public.can_upload_event_branding(uuid) from public,anon,authenticated;
grant execute on function public.poster_payload(uuid,uuid,text,uuid,integer),public.set_event_logo(uuid,text),public.can_upload_event_branding(uuid) to authenticated;
commit;
