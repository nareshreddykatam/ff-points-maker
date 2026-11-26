begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(4);
insert into auth.users (id) values
 ('10000000-0000-0000-0000-000000000021'),
 ('10000000-0000-0000-0000-000000000022');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000021';
update profiles set display_name = 'Player One';
select is((select display_name from profiles), 'Player One', 'user can set own display name');
select throws_ok($$update profiles set display_name = repeat('a',81)$$, '23514', null, 'database rejects overlong display name');
select throws_ok($$update profiles set user_id = gen_random_uuid()$$, '42501', null, 'profile identity is immutable to the user');
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000022';
select is((select display_name from profiles), null::text, 'other profile remains unchanged');
reset role;
select * from finish(true);
select 'profile pgTAP suite passed' as verification;
rollback;
