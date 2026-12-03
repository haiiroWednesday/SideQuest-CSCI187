-- Scratch PostgreSQL only. Simulated claims, not JWT signature verification.
-- Proves: only a signed-in account reports, once per post, in its own name; nobody reads reports back;
-- reports are weighed by account age; a poster's own report and reports on imported listings never hide;
-- weighed reports reaching 3 hide a post; deleting the post deletes its reports.
begin;
set local timezone = 'America/Los_Angeles';
insert into auth.users(id,email,email_confirmed_at) values
 ('11111111-1111-4111-8111-111111111111','poster@scu.edu',now() - interval '60 days'),
 ('22222222-2222-4222-8222-222222222222','old1@scu.edu',now() - interval '30 days'),
 ('33333333-3333-4333-8333-333333333333','old2@scu.edu',now() - interval '30 days'),
 ('44444444-4444-4444-8444-444444444444','new1@scu.edu',now() - interval '1 day'),
 ('55555555-5555-4555-8555-555555555555','new2@scu.edu',now()),
 ('66666666-6666-4666-8666-666666666666','old3@scu.edu',now() - interval '30 days');

insert into public.events(id,title,host_name,description,location,event_date,start_time,end_time,posted_by) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Free iPads in Benson','Totally real club','x','Benson Center',current_date+2,'18:00','19:00','11111111-1111-4111-8111-111111111111'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Imported listing','SCU','x','Benson Center',current_date+2,'12:00','13:00',null);

create function pg_temp.as_user(id uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', id::text, true) $$;
create function pg_temp.hidden(id uuid) returns boolean language sql as $$ select exists (select 1 from public.sidequest_hidden_event_ids() h where h.event_id = id) $$;

-- Guests can see which posts are hidden but cannot report.
set role anon;
do $check$ begin
  if exists (select 1 from public.sidequest_hidden_event_ids()) then raise exception 'something hidden before any report'; end if;
  begin
    insert into public.event_reports(event_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    raise exception 'anon reported';
  exception when insufficient_privilege then null; end;
end $check$;
reset role;

set role authenticated;
-- The poster's own report counts nothing.
select pg_temp.as_user('11111111-1111-4111-8111-111111111111');
insert into public.event_reports(event_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
-- Two older accounts and one new one: 1 + 1 + 0.5 = 2.5, still shown.
select pg_temp.as_user('22222222-2222-4222-8222-222222222222');
insert into public.event_reports(event_id, reason) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'not_real');
do $check$ begin
  begin
    insert into public.event_reports(event_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    raise exception 'reported the same post twice';
  exception when unique_violation then null; end;
  begin
    insert into public.event_reports(event_id, reporter) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '66666666-6666-4666-8666-666666666666');
    raise exception 'reported in another account''s name';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.event_reports(event_id, reason) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'spam');
    raise exception 'accepted an unknown reason';
  exception when check_violation then null; end;
  begin perform 1 from public.event_reports; raise exception 'read reports back';
  exception when insufficient_privilege then null; end;
end $check$;
select pg_temp.as_user('33333333-3333-4333-8333-333333333333');
insert into public.event_reports(event_id, reason) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'wrong_details');
select pg_temp.as_user('44444444-4444-4444-8444-444444444444');
insert into public.event_reports(event_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
do $check$ begin
  if pg_temp.hidden('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then raise exception 'hidden at 2.5'; end if;
end $check$;
-- A second new account brings it to 3: hidden.
select pg_temp.as_user('55555555-5555-4555-8555-555555555555');
insert into public.event_reports(event_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
do $check$ begin
  if not pg_temp.hidden('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then raise exception 'not hidden at 3'; end if;
end $check$;
-- An imported listing has no poster and never hides, however many report it.
select pg_temp.as_user('22222222-2222-4222-8222-222222222222');
insert into public.event_reports(event_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select pg_temp.as_user('33333333-3333-4333-8333-333333333333');
insert into public.event_reports(event_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select pg_temp.as_user('66666666-6666-4666-8666-666666666666');
insert into public.event_reports(event_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
do $check$ begin
  if pg_temp.hidden('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') then raise exception 'imported listing hidden'; end if;
end $check$;
reset role;

-- Deleting the post deletes its reports.
delete from public.events where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
do $check$ begin
  if exists (select 1 from public.event_reports where event_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then raise exception 'reports outlived the post'; end if;
end $check$;
rollback;
