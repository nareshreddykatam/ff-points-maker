create function public.workspace_standings(target uuid, target_group uuid default null, match_no integer default null)
returns table(
  rank bigint, team_id uuid, team_name text, matches_played bigint, booyahs bigint,
  placement_points bigint, raw_kills bigint, kill_points numeric, total_points numeric,
  participation text, matches_completed bigint, matches_scheduled bigint
)
language sql stable security invoker set search_path = ''
as $$
 with scope as (
   select g.id, g.match_count, e.kind, e.strict_approval
   from public.event_groups g join public.events e on e.id = g.event_id
   where e.id = target and (target_group is null or g.id = target_group)
     and (match_no is null or match_no between 1 and g.match_count)
 ), roster as (
   select t.id, t.name, min(gt.slot) as slot
   from public.event_teams t
   left join public.group_teams gt on gt.team_id = t.id and gt.group_id in (select id from scope)
   where t.event_id = target and t.active
     and (target_group is null and match_no is null or gt.group_id is not null)
   group by t.id, t.name
 ), latest as (
   select distinct on (r.group_id, r.match_number)
     r.group_id, r.match_number, r.version,
     r.submitted and ((s.kind = 'scrim' and not r.strict_approval and not s.strict_approval)
       or r.approved_at is not null) as completed
   from public.result_revisions r join scope s on s.id = r.group_id
   where r.event_id = target and r.match_number between 1 and s.match_count
     and (match_no is null or r.match_number = match_no)
     and ((s.kind = 'scrim' and not s.strict_approval and not r.strict_approval)
          or (r.submitted and r.approved_at is not null))
   order by r.group_id, r.match_number, r.version desc
 ), scored as (
   select m.team_id, min(m.team_name) as saved_name, count(*) as mp,
     count(*) filter (where m.placement = 1) as wins,
     sum(m.placement_points) as pp, sum(m.raw_kills) as kills, sum(m.kill_points) as kp
   from latest l join public.match_results m using (group_id, match_number, version)
   where m.event_id = target and m.placement is not null and m.raw_kills is not null
     and m.placement_points is not null and m.kill_points is not null
   group by m.team_id
 ), absent as (
   select distinct a.team_id
   from latest l join public.match_absences a using (group_id, match_number, version)
   where a.event_id = target and match_no is not null
 ), progress as (
   select (select count(*) from latest where completed) as done,
     (select coalesce(sum(case when match_no is null then match_count else 1 end), 0) from scope) as scheduled
 ), rows as (
   select t.id, t.name, t.slot, s.mp, s.wins, s.pp, s.kills, s.kp,
     coalesce(s.saved_name, t.name) as ranking_name, a.team_id is not null as was_absent
   from roster t left join scored s on s.team_id = t.id left join absent a on a.team_id = t.id
 )
 select case when r.mp is not null then row_number() over (
     order by (r.mp is not null) desc, (r.pp + r.kp) desc nulls last,
       r.kills desc nulls last, r.wins desc nulls last, r.pp desc nulls last,
       case when r.mp is not null then lower(r.ranking_name) end collate "C",
       case when r.mp is null then r.slot end nulls last, r.id
   ) end,
   r.id, r.name, coalesce(r.mp, 0), coalesce(r.wins, 0), coalesce(r.pp, 0),
   coalesce(r.kills, 0), coalesce(r.kp, 0), coalesce(r.pp + r.kp, 0),
   case when r.mp is not null then 'played' when r.was_absent then 'absent' else 'pending' end,
   p.done, p.scheduled
 from rows r cross join progress p
 order by 1 nulls last, r.slot nulls last, lower(r.name) collate "C", r.id;
$$;

revoke all on function public.workspace_standings(uuid, uuid, integer) from public, anon;
grant execute on function public.workspace_standings(uuid, uuid, integer) to authenticated;
