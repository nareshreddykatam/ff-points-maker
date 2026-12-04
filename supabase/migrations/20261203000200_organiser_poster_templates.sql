begin;

alter table public.poster_templates
  add column owner_organisation_id uuid references public.organisations(id) on delete restrict,
  add column category text not null default 'overall'
    check (category in ('overall','match','slots','players','qualification','certificate')),
  add column review_status text not null default 'approved'
    check (review_status in ('setting_up','pending_review','approved','rejected')),
  add column created_by uuid references public.profiles(user_id);

create index poster_templates_owner_idx on public.poster_templates(owner_organisation_id,review_status);

create function public.can_manage_organiser_template(target uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select auth.uid() is not null and private.demo_role(auth.uid()) is null and not private.is_shared_workspace_identity(auth.uid()) and exists (
    select from public.poster_templates t
    where t.id=target and t.owner_organisation_id is not null
      and (public.owns_organisation(t.owner_organisation_id) or exists (
        select from public.organisation_members m
        join public.member_permissions p on p.organisation_id=m.organisation_id and p.user_id=m.user_id
        where m.organisation_id=t.owner_organisation_id and m.user_id=auth.uid()
          and p.permission='manage_events'
      ))
  );
$$;
revoke all on function public.can_manage_organiser_template(uuid) from public,anon,authenticated;
grant execute on function public.can_manage_organiser_template(uuid) to authenticated;

create policy template_owner_setup_read on public.poster_templates for select to authenticated
using (owner_organisation_id is not null and public.can_manage_organiser_template(id));
create policy template_owner_version_read on public.poster_template_versions for select to authenticated
using (public.can_manage_organiser_template(template_id));
create policy template_admin_review_read on public.poster_templates for select to authenticated
using (owner_organisation_id is not null and public.is_explicit_template_admin());

create policy template_asset_owner_read on storage.objects for select to authenticated using (
  bucket_id='restricted-template-assets'
  and split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
  and public.can_manage_organiser_template(split_part(name,'/',1)::uuid)
);
create policy template_asset_owner_upload on storage.objects for insert to authenticated with check (
  bucket_id='restricted-template-assets'
  and split_part(name,'/',1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
  and public.can_manage_organiser_template(split_part(name,'/',1)::uuid)
);

create or replace function public.can_use_poster_template(target uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and exists (
  select from public.poster_templates t where t.id=target and t.published and ((t.owner_organisation_id is not null and t.review_status='approved' and public.can_manage_organiser_template(t.id)) or (t.owner_organisation_id is null and (private.demo_role(auth.uid()) is not null or not exists(select from private.demo_templates d where d.template_id=t.id)) and (
   t.visibility='public' or exists(select from public.poster_template_grants g where g.template_id=t.id and g.user_id=auth.uid())
  )))
 );
$$;

create function public.create_organiser_template(target_organisation uuid, template_name text, template_category text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare result uuid:=gen_random_uuid(); actor uuid:=auth.uid();
begin
 if actor is null or private.demo_role(actor) is not null or private.is_shared_workspace_identity(actor) or not (
   public.owns_organisation(target_organisation) or exists (
     select from public.organisation_members m
     join public.member_permissions p on p.organisation_id=m.organisation_id and p.user_id=m.user_id
     where m.organisation_id=target_organisation and m.user_id=actor
       and p.permission='manage_events'
   )
 ) then raise insufficient_privilege; end if;
 if char_length(btrim(template_name)) not between 1 and 80
   or template_category not in ('overall','match','slots','players','qualification','certificate')
 then raise exception 'Invalid template details'; end if;
 insert into public.poster_templates(id,slug,name,visibility,published,owner_organisation_id,category,review_status,created_by)
 values(result,'org-'||result::text,btrim(template_name),'restricted',false,target_organisation,template_category,'setting_up',actor);
 insert into public.poster_template_versions(template_id,version,design) values(result,1,jsonb_build_object(
   'style','competitive','font','system-ui','accent','#bef264','background','#121714','text','#f4f8f0','category',template_category
 ));
 insert into public.audit_events(organisation_id,actor_id,action,detail)
 values(target_organisation,actor,'poster_template_created',jsonb_build_object('template_id',result,'category',template_category));
 return result;
end; $$;

create function public.submit_organiser_template(target uuid, object_path text)
returns void language plpgsql security definer set search_path=''
as $$
declare item public.poster_templates; next_version integer;
begin
 if not public.can_manage_organiser_template(target) then raise insufficient_privilege; end if;
 select * into item from public.poster_templates where id=target for update;
 if not found or split_part(object_path,'/',1)<>target::text
   or split_part(object_path,'/',2)<>'template'
   or not exists(select from storage.objects where bucket_id='restricted-template-assets' and name=object_path)
 then raise exception 'Private template image is unavailable'; end if;
 select max(version)+1 into next_version from public.poster_template_versions where template_id=target;
 insert into public.poster_template_versions(template_id,version,design)
 select target,next_version,(design-'mapping'-'mapping_reviewed') || jsonb_build_object('template_path',object_path)
 from public.poster_template_versions where template_id=target and version=item.version;
 update public.poster_templates set version=next_version,published=false,review_status='pending_review' where id=target;
 insert into public.audit_events(organisation_id,actor_id,action,detail)
 values(item.owner_organisation_id,auth.uid(),'poster_template_submitted',jsonb_build_object('template_id',target));
end; $$;

create function public.review_organiser_template(
 target uuid, template_name text, template_category text, definition jsonb, decision text
) returns void language plpgsql security definer set search_path=''
as $$
declare item public.poster_templates; revision integer; template_path text; mapping jsonb := definition->'mapping'; field jsonb; coordinate text; capacity numeric; row_index numeric;
begin
 if not public.is_explicit_template_admin() then raise insufficient_privilege; end if;
 if decision not in ('pending_review','approved','rejected')
   or char_length(btrim(template_name)) not between 1 and 80
   or template_category not in ('overall','match','slots','players','qualification','certificate')
   or definition is null or jsonb_typeof(definition)<>'object'
 then raise exception 'Invalid template review input'; end if;
 select * into item from public.poster_templates where id=target for update;
 if not found or item.owner_organisation_id is null then raise exception 'Organiser template unavailable'; end if;
 template_path:=definition->>'template_path';
 if template_path is distinct from (select design->>'template_path' from public.poster_template_versions where template_id=target and version=item.version) or template_path is null or split_part(template_path,'/',1)<>target::text
   or split_part(template_path,'/',2)<>'template'
   or not exists(select from storage.objects where bucket_id='restricted-template-assets' and name=template_path)
 then raise exception 'Private template image is unavailable'; end if;
 if decision='approved' then
   if (definition->'mapping_reviewed') is distinct from 'true'::jsonb
     or jsonb_typeof(mapping) is distinct from 'object'
     or mapping->'schemaVersion' is distinct from '2'::jsonb
     or not coalesce(mapping->>'layout' in ('table','podium_table','slot_list','certificate'),false)
     or jsonb_typeof(mapping->'text') is distinct from 'array'
   then raise exception 'A reviewed, valid v2 mapping is required'; end if;
   if jsonb_array_length(mapping->'text') not between 1 and 200
   then raise exception 'Invalid mapping field count'; end if;
   capacity := 100;
   if mapping ? 'capacity' then
     if jsonb_typeof(mapping->'capacity') <> 'number' then raise exception 'Invalid mapping capacity'; end if;
     capacity := (mapping->>'capacity')::numeric;
     if capacity not between 1 and 100 or capacity <> trunc(capacity) then raise exception 'Invalid mapping capacity'; end if;
   end if;
   if mapping ? 'images' then
     if jsonb_typeof(mapping->'images') <> 'array' then raise exception 'Invalid mapping images'; end if;
     if jsonb_array_length(mapping->'images') > 100 then raise exception 'Invalid mapping images'; end if;
   end if;
   for field in select value from jsonb_array_elements(mapping->'text') loop
     if not coalesce(
       (field->>'source'='row' and field->>'field' in ('rank','slot_number','team_name','matches_played','booyahs','placement_points','raw_kills','kill_points','total_points','player_name','player_kills','match_points','qualification_status'))
       or (field->>'source'='event' and field->>'field' in ('event_name','round_name','group_name','organisation_name','event_date','achievement_title','match_number')),false)
       or jsonb_typeof(field->'fontSize') is distinct from 'number'
       or not coalesce(field->>'color' ~* '^#[0-9a-f]{6}$',false)
     then raise exception 'Invalid mapping text field'; end if;
     if (field->>'fontSize')::numeric not between 6 and 300 then raise exception 'Invalid mapping font size'; end if;
   end loop;
   for field in select value from jsonb_array_elements(coalesce(mapping->'images','[]'::jsonb)) loop
     if not coalesce(field->>'source' in ('team','organisation','event'),false) then raise exception 'Invalid mapping image source'; end if;
   end loop;
   for field in select value from jsonb_array_elements(mapping->'text' || coalesce(mapping->'images','[]'::jsonb)) loop
     if field ? 'rowIndex' or field->>'source' in ('row','team') then
       if jsonb_typeof(field->'rowIndex') is distinct from 'number' then raise exception 'Invalid mapping row index'; end if;
       row_index := (field->>'rowIndex')::numeric;
       if row_index < 0 or row_index >= capacity or trunc(row_index) <> row_index then raise exception 'Invalid mapping row index'; end if;
     end if;
     foreach coordinate in array array['x','y','width','height'] loop
       if jsonb_typeof(field->coordinate) is distinct from 'number'
       then raise exception 'Invalid mapping coordinates'; end if;
       if (field->>coordinate)::numeric not between 0 and 1
       then raise exception 'Invalid mapping coordinates'; end if;
     end loop;
     if (field->>'width')::numeric <= 0 or (field->>'height')::numeric <= 0
       or (field->>'x')::numeric + (field->>'width')::numeric > 1.000001
       or (field->>'y')::numeric + (field->>'height')::numeric > 1.000001
     then raise exception 'Mapping region is outside the image'; end if;
   end loop;
   if exists (
     select from jsonb_array_elements(mapping->'text') f
     group by f->>'field', (f->>'rowIndex')::numeric having count(*) > 1
   ) then raise exception 'Duplicate mapping field'; end if;
   if mapping ? 'capacity' and exists (
     select from generate_series(0, capacity::integer-1) n
     where not exists (
       select from jsonb_array_elements(mapping->'text') f
       where f->>'source'='row' and (f->>'rowIndex')::numeric=n
         and f->>'field'=case when template_category='players' then 'player_name' else 'team_name' end
     )
   ) then raise exception 'Missing mapped row identity'; end if;
 end if;
 select coalesce(max(version),0)+1 into revision from public.poster_template_versions where template_id=target;
 insert into public.poster_template_versions(template_id,version,design) values(target,revision,definition);
 update public.poster_templates set name=btrim(template_name),category=template_category,version=revision,
   review_status=decision,published=(decision='approved'),visibility='restricted' where id=target;
 insert into public.platform_audit_events(actor_id,template_id,action,detail)
 values(auth.uid(),target,'organiser_template_reviewed',jsonb_build_object('decision',decision,'version',revision));
 insert into public.audit_events(organisation_id,actor_id,action,detail)
 values(item.owner_organisation_id,auth.uid(),'poster_template_reviewed',jsonb_build_object('template_id',target,'decision',decision));
end; $$;

revoke all on function public.create_organiser_template(uuid,text,text),
  public.submit_organiser_template(uuid,text),
  public.review_organiser_template(uuid,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.create_organiser_template(uuid,text,text),
  public.submit_organiser_template(uuid,text),
  public.review_organiser_template(uuid,text,text,jsonb,text) to authenticated;

create or replace function public.activate_template_version(target uuid,target_version integer)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if exists(select from public.poster_templates where id=target and owner_organisation_id is not null) then raise insufficient_privilege; end if;
 if not public.is_platform_admin() or not private.template_admin_scope(target) then raise insufficient_privilege; end if;
 if not exists(select from public.poster_template_versions where template_id=target and version=target_version) then raise exception 'Template version unavailable'; end if;
 update public.poster_templates set version=target_version where id=target;
 insert into public.platform_audit_events(actor_id,template_id,action,detail) values(auth.uid(),target,'template_version_activated',jsonb_build_object('version',target_version));
end; $$;

create or replace function public.set_platform_template_grant(target uuid,recipient text,allow_use boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare account uuid;
begin
 if exists(select from public.poster_templates where id=target and owner_organisation_id is not null) then raise insufficient_privilege; end if;
 if not public.is_platform_admin() or not private.template_admin_scope(target) then raise insufficient_privilege; end if;
 if allow_use is null or not exists(select from public.poster_templates where id=target) then raise exception 'Template unavailable'; end if;
 select id into account from auth.users where lower(email)=lower(btrim(recipient)) and email_confirmed_at is not null;
 if account is null or (private.demo_role(auth.uid()) is null) <> (private.demo_role(account) is null) then raise exception 'Verified account unavailable'; end if;
 if allow_use then
  insert into public.poster_template_grants(template_id,user_id) values(target,account) on conflict do nothing;
 else
  delete from public.poster_template_grants where template_id=target and user_id=account;
 end if;
 insert into public.platform_audit_events(actor_id,template_id,action,detail)
 values(auth.uid(),target,case when allow_use then 'template_access_granted' else 'template_access_revoked' end,jsonb_build_object('user_id',account));
end; $$;

create or replace function public.save_platform_template(target uuid,title text,access_level text,visible boolean,definition jsonb)
returns uuid language plpgsql security definer set search_path=''
as $$
declare item public.poster_templates; result uuid; revision integer; asset text; previous jsonb;
begin
 if exists(select from public.poster_templates where id=target and owner_organisation_id is not null) then raise insufficient_privilege; end if;
 if not public.is_platform_admin() then raise insufficient_privilege; end if;
 if coalesce(char_length(btrim(title)),0) not between 1 and 80 or access_level is null or access_level not in ('public','restricted')
  or visible is null or definition is null or jsonb_typeof(definition)<>'object'
  or not coalesce(definition->>'style' in ('competitive','minimal','cinematic'),false)
  or not coalesce(definition->>'font' in ('system-ui','Georgia'),false)
  or not coalesce((definition->>'accent') ~ '^#[0-9A-Fa-f]{6}$' and (definition->>'background') ~ '^#[0-9A-Fa-f]{6}$' and (definition->>'text') ~ '^#[0-9A-Fa-f]{6}$',false)
 then raise exception 'Invalid template design'; end if;
 if target is not null and not private.template_admin_scope(target) then raise insufficient_privilege; end if;
 if target is null then
  result:=gen_random_uuid(); revision:=1;
  insert into public.poster_templates(id,slug,name,visibility,published) values(result,'custom-'||result::text,btrim(title),access_level,visible);
   if private.demo_role(auth.uid())='admin' then insert into private.demo_templates values(result); end if;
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

commit;
