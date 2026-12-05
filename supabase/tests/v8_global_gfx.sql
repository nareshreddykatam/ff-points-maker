begin;
insert into auth.users(id) values ('928872c2-46bd-41cb-ba67-03ec4e557011'),('928872c2-46bd-41cb-ba67-03ec4e557012');
insert into public.platform_roles(user_id,role) values ('928872c2-46bd-41cb-ba67-03ec4e557011','super_admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','928872c2-46bd-41cb-ba67-03ec4e557011',true);
select set_config('test.gfx',public.save_platform_template(null,'Global GFX rollback fixture','public',false,'{"style":"competitive","font":"system-ui","accent":"#ff7a1a","background":"#121714","text":"#ffffff"}')::text,true);
insert into storage.objects(bucket_id,name) values
('restricted-template-assets',current_setting('test.gfx')||'/global-gfx/928872c2-46bd-41cb-ba67-03ec4e557013'),
('restricted-template-assets',current_setting('test.gfx')||'/global-gfx/928872c2-46bd-41cb-ba67-03ec4e557014');
do $$
declare t uuid:=current_setting('test.gfx')::uuid;
  original text:=t::text||'/global-gfx/928872c2-46bd-41cb-ba67-03ec4e557013';
  other text:=t::text||'/global-gfx/928872c2-46bd-41cb-ba67-03ec4e557014';
  design jsonb;
begin
 design:=jsonb_build_object('style','competitive','font','system-ui','accent','#ff7a1a','background','#121714','text','#ffffff','category','overall','template_path',original,'global_gfx',jsonb_build_object('game','any','capacity',12));
 perform public.save_platform_template(t,'Global GFX rollback fixture','public',false,design);
 set constraints all immediate;
 set constraints all deferred;
 perform set_config('request.jwt.claim.sub','928872c2-46bd-41cb-ba67-03ec4e557012',true);
 if public.can_use_poster_template(t) or exists(select from storage.objects where name=original) then raise exception 'Draft visible to organiser'; end if;
 begin
   perform public.save_platform_template(t,'Global GFX rollback fixture','public',true,design);
   raise exception 'Ordinary organiser published global artwork';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub','928872c2-46bd-41cb-ba67-03ec4e557011',true);
 begin
   perform public.save_platform_template(t,'Global GFX rollback fixture','public',true,design);
   set constraints all immediate;
   raise exception 'Draft without mapping was published';
 exception when raise_exception then
   if sqlerrm <> 'A verified mapping is required before publication' then raise; end if;
 end;
 select design || jsonb_build_object('mapping_reviewed',true,'mapping',jsonb_build_object('schemaVersion',2,'layout','table','capacity',12,'text',
   (select jsonb_agg(jsonb_build_object('source','row','rowIndex',n,'field',field,'x',0.1,'y',0.1,'width',0.1,'height',0.1,'color','#ffffff','fontSize',14))
     from generate_series(0,11) n cross join unnest(array['team_name','rank','matches_played','booyahs','placement_points','raw_kills','kill_points','total_points']) field))) into design;
 perform public.save_platform_template(t,'Global GFX rollback fixture','public',true,design);
 set constraints all immediate;
 set constraints all deferred;
 perform set_config('request.jwt.claim.sub','928872c2-46bd-41cb-ba67-03ec4e557012',true);
 if not public.can_use_poster_template(t) or not exists(select from storage.objects where name=original) or exists(select from storage.objects where name=other) then raise exception 'Publication did not isolate the active artwork'; end if;
 perform set_config('request.jwt.claim.sub','928872c2-46bd-41cb-ba67-03ec4e557011',true);
 perform public.save_platform_template(t,'Global GFX rollback fixture','public',false,design);
 set constraints all immediate;
 perform set_config('request.jwt.claim.sub','928872c2-46bd-41cb-ba67-03ec4e557012',true);
 if public.can_use_poster_template(t) or exists(select from storage.objects where name=original) then raise exception 'Unpublished artwork remained visible'; end if;
end;
$$;
reset role;
select 'Global draft isolation, explicit role checks, required mapping, active artwork and unpublish passed' as verification;
rollback;
