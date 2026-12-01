-- Scratch PostgreSQL only. Simulated claims, not JWT signature verification.
-- Proves: the database records who posted, only that active SCU account can edit or delete,
-- edits obey the same rules as posting, nobody can claim or read ownership, and guests cannot post.
begin;
-- The rules count days on campus time, so "yesterday" here must too. On a UTC runner between 4pm and
-- midnight in Santa Clara, current_date is already tomorrow and "yesterday" would still be today.
set local timezone = 'America/Los_Angeles';
insert into auth.users(id,email,email_confirmed_at) values
 ('11111111-1111-4111-8111-111111111111','owner@scu.edu',now()),
 ('22222222-2222-4222-8222-222222222222','other@scu.edu',now()),
 ('33333333-3333-4333-8333-333333333333','outside@example.test',now());

-- An event from before this change (an older guest post or an import) has no owner.
insert into public.events(title,host_name,description,location,event_date,start_time,end_time)
values ('Guest open mic','Guest club','Bring a song.','Benson Center',current_date+2,'18:00','19:00');

-- Guests can read but can no longer post, claim, edit or delete.
set role anon;
do $check$ begin
  if not exists (select 1 from public.events where title = 'Guest open mic') then raise exception 'anon cannot read events'; end if;
  begin
    insert into public.events(title,host_name,description,location,event_date,start_time,end_time)
    values ('Guest post','Guest club','x','Benson Center',current_date+2,'18:00','19:00');
    raise exception 'anon posted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.events(title,host_name,description,location,event_date,start_time,end_time,posted_by)
    values ('Claimed','Guest','x','Benson Center',current_date+2,'18:00','19:00','11111111-1111-4111-8111-111111111111');
    raise exception 'anon set posted_by';
  exception when insufficient_privilege then null; end;
  begin perform posted_by from public.events; raise exception 'anon read posted_by';
  exception when insufficient_privilege then null; end;
  begin delete from public.events; raise exception 'anon may delete';
  exception when insufficient_privilege then null; end;
  begin update public.events set title = 'anon edit'; raise exception 'anon may edit';
  exception when insufficient_privilege then null; end;
end $check$;
reset role;

-- The owner posts; the database records the owner.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
insert into public.events(title,host_name,description,location,event_date,start_time,end_time)
values ('Watercolor studio','Art club','Paint with us.','Dowd 104',current_date+3,'15:00','16:30');
do $check$ begin
  if (select count(*) from public.sidequest_my_event_ids()) <> 1 then raise exception 'Owner does not see own event'; end if;
  begin perform posted_by from public.events; raise exception 'authenticated read posted_by';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.events(title,host_name,description,location,event_date,start_time,end_time,posted_by)
    values ('Forged','Art club','x','Dowd 104',current_date+3,'15:00','16:00','22222222-2222-4222-8222-222222222222');
    raise exception 'authenticated forged posted_by';
  exception when insufficient_privilege then null; end;
end $check$;
reset role;
do $check$ begin
  if (select posted_by from public.events where title = 'Watercolor studio') <> '11111111-1111-4111-8111-111111111111'
     or (select posted_by from public.events where title = 'Guest open mic') is not null then
    raise exception 'Owner not recorded by the database';
  end if;
end $check$;

-- Another SCU account can neither edit nor delete it, nor any guest post.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $check$ begin
  update public.events set title = 'Hijacked'; if found then raise exception 'Other account edited'; end if;
  delete from public.events; if found then raise exception 'Other account deleted'; end if;
  if exists (select 1 from public.sidequest_my_event_ids()) then raise exception 'Other account owns events'; end if;
end $check$;

-- An outside (non-SCU) account cannot post, edit or delete.
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
do $check$ begin
  begin
    insert into public.events(title,host_name,description,location,event_date,start_time,end_time)
    values ('Outside','Outside','x','Benson Center',current_date+2,'12:00','13:00');
    raise exception 'Outside account posted';
  exception when insufficient_privilege then null; end;
  update public.events set title = 'Outside edit'; if found then raise exception 'Outside account edited'; end if;
  delete from public.events; if found then raise exception 'Outside account deleted'; end if;
end $check$;

-- The owner edits within the rules, cannot break them, and cannot move ownership.
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $check$ begin
  update public.events set title = 'Watercolor open studio', start_time = '15:30' where title = 'Watercolor studio';
  if not found then raise exception 'Owner could not edit'; end if;
  begin update public.events set event_date = current_date - 1 where title = 'Watercolor open studio';
    raise exception 'Owner moved the event into the past';
  exception when insufficient_privilege then null; end;
  begin update public.events set title = repeat('x', 81) where title = 'Watercolor open studio';
    raise exception 'Owner broke the title rule';
  exception when insufficient_privilege or check_violation then null; end;
  begin update public.events set posted_by = '22222222-2222-4222-8222-222222222222';
    raise exception 'Owner reassigned ownership';
  exception when insufficient_privilege then null; end;
  update public.events set title = 'Mine now' where title = 'Guest open mic';
  if found then raise exception 'Owner edited a guest post'; end if;
end $check$;

-- Posting and editing apply the same rules: each bad input is refused both ways.
do $check$
declare
  bad record;
  ok_insert boolean;
  ok_update boolean;
begin
  for bad in select * from (values
      ('title too long',        repeat('t', 81), 'Art club',       'Dowd 104',       'x',               current_date + 3),
      ('title with no letters', '!!!',           'Art club',       'Dowd 104',       'x',               current_date + 3),
      ('host too long',         'Studio',        repeat('h', 61),  'Dowd 104',       'x',               current_date + 3),
      ('location too long',     'Studio',        'Art club',       repeat('l', 121), 'x',               current_date + 3),
      ('description too long',  'Studio',        'Art club',       'Dowd 104',       repeat('d', 1001), current_date + 3),
      ('date in the past',      'Studio',        'Art club',       'Dowd 104',       'x',               current_date - 1),
      ('date past one year',    'Studio',        'Art club',       'Dowd 104',       'x',               current_date + 400)
    ) as t(label, title, host, loc, descr, day)
  loop
    begin
      insert into public.events(title,host_name,description,location,event_date,start_time,end_time)
      values (bad.title, bad.host, bad.descr, bad.loc, bad.day, '10:00', '11:00');
      ok_insert := true;
    exception when insufficient_privilege or check_violation then ok_insert := false; end;
    begin
      update public.events set title = bad.title, host_name = bad.host, location = bad.loc,
             description = bad.descr, event_date = bad.day
       where title = 'Watercolor open studio';
      ok_update := found;
    exception when insufficient_privilege or check_violation then ok_update := false; end;
    if ok_insert or ok_update then
      raise exception 'Rules drifted for "%": insert allowed %, update allowed %', bad.label, ok_insert, ok_update;
    end if;
  end loop;
  if not exists (select 1 from public.events where title = 'Watercolor open studio') then
    raise exception 'A refused edit changed the event';
  end if;
end $check$;

-- A revoked session loses edit and delete.
reset role;
delete from auth.sessions where user_id = '11111111-1111-4111-8111-111111111111';
set role authenticated;
do $check$ begin
  update public.events set title = 'After sign-out'; if found then raise exception 'Revoked session edited'; end if;
  delete from public.events; if found then raise exception 'Revoked session deleted'; end if;
  if exists (select 1 from public.sidequest_my_event_ids()) then raise exception 'Revoked session listed events'; end if;
end $check$;
reset role;
insert into auth.sessions(id,user_id) values ('11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111');

-- The owner deletes; the guest post is untouched.
set role authenticated;
do $check$ begin
  delete from public.events where title = 'Watercolor open studio';
  if not found then raise exception 'Owner could not delete'; end if;
  if exists (select 1 from public.sidequest_my_event_ids()) then raise exception 'Deleted event still listed'; end if;
end $check$;
reset role;
do $check$ begin
  if (select count(*) from public.events) <> 1 or not exists (select 1 from public.events where title = 'Guest open mic') then
    raise exception 'Unexpected rows after delete';
  end if;
end $check$;
rollback;
