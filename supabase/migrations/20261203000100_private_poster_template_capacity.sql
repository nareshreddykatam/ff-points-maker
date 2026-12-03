begin;

update storage.buckets
set file_size_limit = 20971520,
    allowed_mime_types = array['image/png','image/jpeg','image/webp']
where id = 'restricted-template-assets';

create function public.is_explicit_template_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.demo_role(auth.uid()) is null and exists (
    select from public.platform_roles where user_id = auth.uid() and role = 'super_admin'
  );
$$;
revoke all on function public.is_explicit_template_admin() from public, anon;
grant execute on function public.is_explicit_template_admin() to authenticated;

create policy template_asset_admin_read on storage.objects for select to authenticated using (
  bucket_id = 'restricted-template-assets' and public.is_explicit_template_admin()
  and public.can_upload_template_asset(case
    when split_part(name, '/', 1) ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
    then split_part(name, '/', 1)::uuid end)
);

commit;
