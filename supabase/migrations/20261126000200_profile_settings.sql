begin;
alter table public.profiles add column display_name text
  check (display_name is null or char_length(btrim(display_name)) between 1 and 80);
grant update (display_name) on public.profiles to authenticated;
create policy profiles_self_update on public.profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
commit;
