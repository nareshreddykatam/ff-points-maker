begin;

-- Phase 3 local preparation only. This change has not been applied to any hosted project.
-- Supplied organiser PNGs exceed the Phase 2 five MiB per-image limit.
update storage.buckets
set file_size_limit = 20971520,
    allowed_mime_types = array['image/png','image/jpeg','image/webp']
where id = 'restricted-template-assets';

create policy template_asset_admin_read on storage.objects
for select to authenticated using (
  bucket_id = 'restricted-template-assets'
  and public.is_platform_admin()
);

commit;
