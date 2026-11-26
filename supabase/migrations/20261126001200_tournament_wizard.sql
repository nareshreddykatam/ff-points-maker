begin;
create function public.create_tournament_plan(target_org uuid,event_name text,starts_on date,ends date,slots integer,points integer[],multiplier numeric,rounds jsonb)
returns uuid language plpgsql security invoker set search_path=''
as $$
declare event uuid; item record;
begin
 if rounds is null or jsonb_typeof(rounds)<>'array' or jsonb_array_length(rounds)>50 then raise exception 'Invalid tournament rounds'; end if;
 event:=public.create_tournament(target_org,event_name,starts_on,ends,slots,points,multiplier);
 for item in select * from jsonb_to_recordset(rounds) as x(name text,groups integer,capacity integer,matches integer,qualifiers integer) loop
  perform public.add_tournament_round(event,item.name,item.groups,item.capacity,item.matches,item.qualifiers);
 end loop;
 return event;
end; $$;
revoke all on function public.create_tournament_plan(uuid,text,date,date,integer,integer[],numeric,jsonb) from public,anon,authenticated;
grant execute on function public.create_tournament_plan(uuid,text,date,date,integer,integer[],numeric,jsonb) to authenticated;
commit;
