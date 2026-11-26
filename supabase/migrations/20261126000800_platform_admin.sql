begin;
create table public.platform_audit_events (
 id bigint generated always as identity primary key,
 actor_id uuid not null references public.profiles(user_id),
 template_id uuid references public.poster_templates(id),
 action text not null,
 detail jsonb not null default '{}',
 occurred_at timestamptz not null default now()
);
alter table public.platform_audit_events enable row level security;
revoke all on public.platform_audit_events from public,anon,authenticated;

create function public.is_platform_admin()
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select from public.platform_roles where user_id=auth.uid() and role='super_admin'); $$;
revoke all on function public.is_platform_admin() from public,anon,authenticated;
grant execute on function public.is_platform_admin() to authenticated;

create function public.platform_overview(page_no integer default 1)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
begin
 if not public.is_platform_admin() then raise insufficient_privilege; end if;
 if page_no is null or page_no<1 or page_no>1000000 then raise exception 'Invalid page'; end if;
 return jsonb_build_object(
  'users',coalesce((select jsonb_agg(to_jsonb(u)) from (
   select u.id,u.email,p.display_name,u.created_at from auth.users u join public.profiles p on p.user_id=u.id
   order by u.created_at desc,u.id offset (page_no-1)*50 limit 50
  )u),'[]'),
  'organisations',coalesce((select jsonb_agg(to_jsonb(o)) from (
   select id,name,owner_id from public.organisations order by name,id offset (page_no-1)*50 limit 50
  )o),'[]'),
  'activity',coalesce((select jsonb_agg(to_jsonb(a)) from (
   select * from public.platform_audit_events order by id desc offset (page_no-1)*50 limit 50
  )a),'[]'),
  'templates',coalesce((select jsonb_agg(to_jsonb(t)) from (
   select t.id,t.name,t.visibility,t.published,t.version,v.design,
    coalesce((select jsonb_agg(jsonb_build_object('id',g.user_id,'email',u.email)) from public.poster_template_grants g
     join auth.users u on u.id=g.user_id where g.template_id=t.id),'[]') as grants,
    (select jsonb_agg(x.version order by x.version desc) from public.poster_template_versions x where x.template_id=t.id) as versions
   from public.poster_templates t join public.poster_template_versions v on v.template_id=t.id and v.version=t.version
   order by t.name,t.id offset (page_no-1)*50 limit 50
  )t),'[]')
 );
end; $$;

create function public.save_platform_template(target uuid,title text,access_level text,visible boolean,definition jsonb)
returns uuid language plpgsql security definer set search_path=''
as $$
declare item public.poster_templates; result uuid; revision integer; asset text; previous jsonb;
begin
 if not public.is_platform_admin() then raise insufficient_privilege; end if;
 if coalesce(char_length(btrim(title)),0) not between 1 and 80 or access_level is null or access_level not in ('public','restricted')
  or visible is null or definition is null or jsonb_typeof(definition)<>'object'
  or not coalesce(definition->>'style' in ('competitive','minimal','cinematic'),false)
  or not coalesce(definition->>'font' in ('system-ui','Georgia'),false)
  or not coalesce((definition->>'accent') ~ '^#[0-9A-Fa-f]{6}$' and (definition->>'background') ~ '^#[0-9A-Fa-f]{6}$' and (definition->>'text') ~ '^#[0-9A-Fa-f]{6}$',false)
 then raise exception 'Invalid template design'; end if;
 if target is null then
  result:=gen_random_uuid(); revision:=1;
  insert into public.poster_templates(id,slug,name,visibility,published) values(result,'custom-'||result::text,btrim(title),access_level,visible);
 else
  select * into item from public.poster_templates where id=target for update;
  if not found then raise exception 'Template unavailable'; end if;
  result:=item.id;revision:=item.version;
  select design into previous from public.poster_template_versions where template_id=result and version=revision;
  if previous is distinct from definition then
   select max(version)+1 into revision from public.poster_template_versions where template_id=result;
  end if;
  update public.poster_templates set name=btrim(title),visibility=access_level,published=visible,version=revision where id=result;
 end if;
 foreach asset in array array[definition->>'background_path',definition->>'sponsor_path'] loop
  if asset is not null and (split_part(asset,'/',1)<>result::text or not exists(
   select from storage.objects where bucket_id='restricted-template-assets' and name=asset
  )) then raise exception 'Template asset is outside this template'; end if;
 end loop;
 if previous is distinct from definition then insert into public.poster_template_versions(template_id,version,design) values(result,revision,definition); end if;
 insert into public.platform_audit_events(actor_id,template_id,action,detail) values(auth.uid(),result,'template_saved',jsonb_build_object('version',revision,'published',visible,'visibility',access_level));
 return result;
end; $$;

create function public.activate_template_version(target uuid,target_version integer)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if not public.is_platform_admin() then raise insufficient_privilege; end if;
 if not exists(select from public.poster_template_versions where template_id=target and version=target_version) then raise exception 'Template version unavailable'; end if;
 update public.poster_templates set version=target_version where id=target;
 insert into public.platform_audit_events(actor_id,template_id,action,detail) values(auth.uid(),target,'template_version_activated',jsonb_build_object('version',target_version));
end; $$;

create function public.set_platform_template_grant(target uuid,recipient text,allow_use boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare account uuid;
begin
 if not public.is_platform_admin() then raise insufficient_privilege; end if;
 if allow_use is null or not exists(select from public.poster_templates where id=target) then raise exception 'Template unavailable'; end if;
 select id into account from auth.users where lower(email)=lower(btrim(recipient)) and email_confirmed_at is not null;
 if account is null then raise exception 'Verified account unavailable'; end if;
 if allow_use then
  insert into public.poster_template_grants(template_id,user_id) values(target,account) on conflict do nothing;
 else
  delete from public.poster_template_grants where template_id=target and user_id=account;
 end if;
 insert into public.platform_audit_events(actor_id,template_id,action,detail)
 values(auth.uid(),target,case when allow_use then 'template_access_granted' else 'template_access_revoked' end,jsonb_build_object('user_id',account));
end; $$;

create policy template_assets_admin_upload on storage.objects for insert to authenticated with check(
 bucket_id='restricted-template-assets' and public.is_platform_admin() and exists(
  select 1 where split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
 )
);
revoke all on function public.platform_overview(integer),public.save_platform_template(uuid,text,text,boolean,jsonb),
 public.activate_template_version(uuid,integer),public.set_platform_template_grant(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.platform_overview(integer),public.save_platform_template(uuid,text,text,boolean,jsonb),
 public.activate_template_version(uuid,integer),public.set_platform_template_grant(uuid,text,boolean) to authenticated;
commit;
