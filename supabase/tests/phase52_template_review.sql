-- Run only in a disposable migrated database. Auth/Storage fixtures are synthetic.
begin;
insert into auth.users(id,email,raw_app_meta_data)
values ('10000000-0000-4000-8000-000000000001','owner-a@example.invalid','{}'),
       ('10000000-0000-4000-8000-000000000002','owner-b@example.invalid','{}'),
       ('10000000-0000-4000-8000-000000000003','reviewer@example.invalid','{}'),
       ('10000000-0000-4000-8000-000000000004','demo@example.invalid','{"ff_local_demo":true,"ff_demo_role":"admin"}');
insert into public.platform_roles values ('10000000-0000-4000-8000-000000000003','super_admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare org uuid; t uuid; src text; replacement text; mapping jsonb;
begin
 org:=public.create_organisation('QA A');
 t:=public.create_organiser_template(org,'Board','overall');
 src:=t||'/template/v1'; replacement:=t||'/template/v2';
 insert into storage.objects(bucket_id,name) values ('restricted-template-assets',src),('restricted-template-assets',replacement);
 perform public.submit_organiser_template(t,src);
 mapping:=jsonb_build_object('template_path',src,'mapping_reviewed',true,'mapping','{"schemaVersion":2,"layout":"table","capacity":1,"text":[{"field":"team_name","source":"row","rowIndex":0,"x":0.1,"y":0.1,"width":0.5,"height":0.1,"fontSize":18,"color":"#ffffff"}]}'::jsonb);
 begin perform public.review_organiser_template(t,'Board','overall',mapping,'approved'); raise exception 'Owner approved'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
 perform public.create_organisation('QA B');
 if exists(select from public.poster_templates where id=t) or exists(select from storage.objects where name=src) then raise exception 'Tenant visibility'; end if;
 begin update public.poster_template_versions set design='{}' where template_id=t; raise exception 'Direct mapping write'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
 if exists(select from storage.objects where name=src) or exists(select from public.poster_templates where id=t) then raise exception 'Demo visibility'; end if;
 begin perform public.review_organiser_template(t,'Board','overall',mapping,'rejected'); raise exception 'Demo review'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 if not exists(select from storage.objects where name=src) then raise exception 'Reviewer missing source'; end if;
 perform public.review_organiser_template(t,'Board','overall',mapping,'approved');
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
 if not public.can_use_poster_template(t) then raise exception 'Approved unavailable'; end if;
 perform public.submit_organiser_template(t,replacement);
 if public.can_use_poster_template(t) or (select design->>'template_path' from public.poster_template_versions where template_id=t and version=3) is distinct from src then raise exception 'Revision integrity'; end if;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 begin perform public.review_organiser_template(t,'Board','overall',jsonb_build_object('template_path',replacement),'approved');
 exception when raise_exception then if sqlerrm <> 'A reviewed, valid v2 mapping is required' then raise; end if; end;
 if exists(select from public.poster_templates where id=t and published) then raise exception 'Missing mapping accepted'; end if;
 perform public.review_organiser_template(t,'Board','overall',jsonb_build_object('template_path',replacement),'rejected');
 begin perform public.activate_template_version(t,3); raise exception 'Legacy reactivation'; exception when insufficient_privilege then null; end;
end; $$;
rollback;
