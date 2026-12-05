-- Super Admin already accesses the global catalog through platform_overview.
-- Permit the same catalog metadata in draft upload and editing queries.
create policy global_gfx_admin_metadata on public.poster_templates
for select to authenticated using (
  owner_organisation_id is null and public.is_explicit_template_admin()
);

-- A global draft is private even when replacing artwork on a published template.
create policy global_gfx_upload_guard on storage.objects
as restrictive for insert to authenticated with check (
  bucket_id <> 'restricted-template-assets' or split_part(name, '/', 2) <> 'global-gfx'
  or (public.is_explicit_template_admin() and exists (
    select from public.poster_templates t where t.id::text = split_part(storage.objects.name, '/', 1)
      and t.owner_organisation_id is null
  ))
);

create policy global_gfx_read_guard on storage.objects
as restrictive for select to authenticated using (
  bucket_id <> 'restricted-template-assets' or split_part(name, '/', 2) <> 'global-gfx'
  or public.is_explicit_template_admin()
  or exists (
    select from public.poster_templates t
    join public.poster_template_versions v on v.template_id = t.id and v.version = t.version
    where t.id::text = split_part(storage.objects.name, '/', 1) and t.owner_organisation_id is null
      and t.published and t.visibility = 'public'
      and v.design->>'template_path' = storage.objects.name
  )
);

-- Check the active revision at transaction end. The legacy save RPC writes the
-- template and its version in separate statements, and activation reuses it.
create function private.check_global_gfx_publication()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  item public.poster_templates;
  definition jsonb;
  artwork text;
  mapping jsonb;
  info jsonb;
  capacity integer;
  category text;
  region jsonb;
  axis text;
begin
  select * into item from public.poster_templates where id = new.id;
  if not found then return null; end if;
  select design into definition from public.poster_template_versions
    where template_id = item.id and version = item.version;
  artwork := definition->>'template_path';
  info := definition->'global_gfx';
  if info is null and coalesce(split_part(artwork, '/', 2), '') <> 'global-gfx' then
    return null;
  end if;
  if not public.is_explicit_template_admin() or item.owner_organisation_id is not null then
    raise insufficient_privilege;
  end if;
  if not coalesce(artwork ~ ('^' || item.id::text || '/global-gfx/[0-9a-f-]+$'), false)
     or not exists (select from storage.objects o where o.bucket_id = 'restricted-template-assets' and o.name = artwork)
     or not coalesce(info->>'game' in ('any','free-fire','free-fire-max','bgmi'), false)
     or not coalesce(info->>'capacity' ~ '^([1-9]|[1-9][0-9]|100)$', false) then
    raise exception 'Invalid global GFX artwork or metadata';
  end if;
  if not item.published then return null; end if;
  capacity := (info->>'capacity')::integer;
  category := definition->>'category';
  mapping := definition->'mapping';
  if item.visibility <> 'public'
     or definition->'mapping_reviewed' is distinct from 'true'::jsonb
     or mapping->'schemaVersion' is distinct from '2'::jsonb
     or mapping->'capacity' is distinct from to_jsonb(capacity)
     or not coalesce(mapping->>'layout' in ('table','podium_table','slot_list','certificate'), false)
     or not coalesce(category in ('overall','match','slots','warheads','highest_kills','highest_placement','players','team_cards','team_intro','certificate','qualification','roadmap'), false)
     or jsonb_typeof(mapping->'text') is distinct from 'array' then
    raise exception 'A verified mapping is required before publication';
  end if;
  if jsonb_array_length(mapping->'text') not between 1 and 2000 then
    raise exception 'Invalid mapping field count';
  end if;
  if mapping ? 'images' and jsonb_typeof(mapping->'images') <> 'array' then
    raise exception 'Invalid mapping image list';
  end if;
  for region in select value from jsonb_array_elements(mapping->'text' || coalesce(mapping->'images','[]'::jsonb)) loop
    if region->>'source' in ('row','team') and
       (jsonb_typeof(region->'rowIndex') is distinct from 'number' or
        not coalesce(region->>'rowIndex' ~ '^(0|[1-9][0-9]?)$',false) or (region->>'rowIndex')::numeric >= capacity) then
      raise exception 'Invalid mapping row';
    end if;
    foreach axis in array array['x','y','width','height'] loop
      if jsonb_typeof(region->axis) is distinct from 'number'
        or (region->>axis)::numeric not between 0 and 1 then
        raise exception 'Invalid mapping coordinates';
      end if;
    end loop;
    if (region->>'width')::numeric <= 0 or (region->>'height')::numeric <= 0
       or (region->>'x')::numeric + (region->>'width')::numeric > 1.000001
       or (region->>'y')::numeric + (region->>'height')::numeric > 1.000001 then
      raise exception 'Mapping region is outside the artwork';
    end if;
  end loop;
  if exists (
    select from generate_series(0, capacity - 1) row_index
    cross join unnest(case
      when category in ('overall','match') then array['team_name','rank','matches_played','booyahs','placement_points','raw_kills','kill_points','total_points']
      when category = 'players' then array['player_name','player_kills']
      else array['team_name'] end) field_name
    where not exists (
      select from jsonb_array_elements(mapping->'text') f
      where f->>'source' = 'row' and f->'rowIndex' = to_jsonb(row_index)
        and f->>'field' = field_name
    )
  ) then raise exception 'Required global GFX mapping fields are missing'; end if;
  return null;
end;
$$;

revoke all on function private.check_global_gfx_publication() from public, anon, authenticated;
create constraint trigger verify_global_gfx_publication
after insert or update on public.poster_templates deferrable initially deferred
for each row execute function private.check_global_gfx_publication();
