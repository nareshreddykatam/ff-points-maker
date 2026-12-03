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
  select auth.uid() is not null and exists (
    select from public.poster_templates t
    where t.id=target and t.owner_organisation_id is not null
      and (public.owns_organisation(t.owner_organisation_id) or exists (
        select from public.organisation_members m
        join public.member_permissions p on p.organisation_id=m.organisation_id and p.user_id=m.user_id
        where m.organisation_id=t.owner_organisation_id and m.user_id=auth.uid()
          and p.permission in ('manage_events','download_tables')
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
using (public.is_platform_admin());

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
  select from public.poster_templates t where t.id=target and t.published and (
   t.visibility='public'
   or exists(select from public.poster_template_grants g where g.template_id=t.id and g.user_id=auth.uid())
   or (t.owner_organisation_id is not null and public.can_manage_organiser_template(t.id))
  )
 );
$$;

create function public.create_organiser_template(target_organisation uuid, template_name text, template_category text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare result uuid:=gen_random_uuid(); actor uuid:=auth.uid();
begin
 if actor is null or not (
   public.owns_organisation(target_organisation) or exists (
     select from public.organisation_members m
     join public.member_permissions p on p.organisation_id=m.organisation_id and p.user_id=m.user_id
     where m.organisation_id=target_organisation and m.user_id=actor
       and p.permission in ('manage_events','download_tables')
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
declare item public.poster_templates;
begin
 if not public.can_manage_organiser_template(target) then raise insufficient_privilege; end if;
 select * into item from public.poster_templates where id=target for update;
 if not found or split_part(object_path,'/',1)<>target::text
   or split_part(object_path,'/',2)<>'template'
   or not exists(select from storage.objects where bucket_id='restricted-template-assets' and name=object_path)
 then raise exception 'Private template image is unavailable'; end if;
 update public.poster_template_versions
 set design=jsonb_set(design,'{template_path}',to_jsonb(object_path),true)
 where template_id=target and version=item.version;
 update public.poster_templates set review_status='pending_review' where id=target;
 insert into public.audit_events(organisation_id,actor_id,action,detail)
 values(item.owner_organisation_id,auth.uid(),'poster_template_submitted',jsonb_build_object('template_id',target));
end; $$;

create function public.review_organiser_template(
 target uuid, template_name text, template_category text, definition jsonb, decision text
) returns void language plpgsql security definer set search_path=''
as $$
declare item public.poster_templates; revision integer; template_path text;
begin
 if not public.is_platform_admin() then raise insufficient_privilege; end if;
 if decision not in ('pending_review','approved','rejected')
   or char_length(btrim(template_name)) not between 1 and 80
   or template_category not in ('overall','match','slots','players','qualification','certificate')
   or definition is null or jsonb_typeof(definition)<>'object'
 then raise exception 'Invalid template review input'; end if;
 select * into item from public.poster_templates where id=target for update;
 if not found or item.owner_organisation_id is null then raise exception 'Organiser template unavailable'; end if;
 template_path:=definition->>'template_path';
 if template_path is null or split_part(template_path,'/',1)<>target::text
   or split_part(template_path,'/',2)<>'template'
   or not exists(select from storage.objects where bucket_id='restricted-template-assets' and name=template_path)
 then raise exception 'Private template image is unavailable'; end if;
 if decision='approved' and (
   jsonb_typeof(definition->'mapping')<>'object'
   or (definition->'mapping'->>'schemaVersion')<>'2'
   or jsonb_typeof(definition->'mapping'->'text')<>'array'
   or jsonb_array_length(definition->'mapping'->'text')=0
   or definition->>'mapping_reviewed'<>'true'
 ) then raise exception 'A reviewed, non-empty v2 mapping is required'; end if;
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

commit;
