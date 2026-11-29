-- Run after supabase/proposals/20261129000000_event_edit_key_REVIEW_ONLY.sql in an isolated PostgreSQL
-- database as its owner. Every test write is rolled back.
-- Checks: anon cannot read the key hashes; a key can be claimed once, only for a new event; the right
-- key changes the event, a wrong or missing key changes nothing; the posting rules still hold on edit;
-- a direct UPDATE without the function changes nothing; columns outside the grant cannot be set.
begin;
-- One fresh post and one old post (owner inserts, no policy).
insert into public.events (id, title, host_name, description, location, event_date, start_time, end_time)
values ('11111111-1111-4111-8111-111111111111', 'Sketch walk', 'Art Club', 'Bring a pencil', 'Mission Gardens',
        (now() at time zone 'America/Los_Angeles')::date + 3, '19:00', '20:30');
insert into public.events (id, title, host_name, description, location, event_date, start_time, end_time, created_at)
values ('22222222-2222-4222-8222-222222222222', 'Old post', 'Club', 'Details', 'Room',
        (now() at time zone 'America/Los_Angeles')::date + 3, '10:00', '11:00', now() - interval '1 hour');

set local role anon;
do $$
declare
  good text := repeat('a', 64);
  bad text := repeat('b', 64);
  ok boolean;
  row public.events;
  week date := (now() at time zone 'America/Los_Angeles')::date + 7;
begin
  -- The hashes are not readable.
  begin
    perform 1 from public.event_edit_keys;
    raise exception 'anon could read event_edit_keys';
  exception when insufficient_privilege then null;
  end;

  -- Claiming: once, only for a fresh event, only a well-formed hash.
  if public.claim_event_edit_key('11111111-1111-4111-8111-111111111111', 'not-a-hash') then raise exception 'claimed with a malformed hash'; end if;
  if not public.claim_event_edit_key('11111111-1111-4111-8111-111111111111', good) then raise exception 'could not claim a fresh event'; end if;
  if public.claim_event_edit_key('11111111-1111-4111-8111-111111111111', bad) then raise exception 'a second claim replaced the key'; end if;
  if public.claim_event_edit_key('22222222-2222-4222-8222-222222222222', good) then raise exception 'claimed an event older than two minutes'; end if;
  if public.claim_event_edit_key('33333333-3333-4333-8333-333333333333', good) then raise exception 'claimed an event that does not exist'; end if;

  -- The wrong key changes nothing.
  if public.update_event_with_key('11111111-1111-4111-8111-111111111111', bad, '{"title":"Hijacked"}') then raise exception 'wrong key reported a change'; end if;
  select * into row from public.events where id = '11111111-1111-4111-8111-111111111111';
  if row.title <> 'Sketch walk' then raise exception 'wrong key changed the title'; end if;

  -- A direct UPDATE, without the key set, changes nothing.
  update public.events set title = 'Direct' where id = '11111111-1111-4111-8111-111111111111';
  select * into row from public.events where id = '11111111-1111-4111-8111-111111111111';
  if row.title <> 'Sketch walk' then raise exception 'a direct update without the key changed the event'; end if;

  -- The right key changes what was sent and leaves the rest.
  ok := public.update_event_with_key('11111111-1111-4111-8111-111111111111', good,
    jsonb_build_object('title', 'Moonlight sketch walk', 'event_date', week, 'start_time', '18:30', 'end_time', '20:00'));
  if not ok then raise exception 'the right key did not change the event'; end if;
  select * into row from public.events where id = '11111111-1111-4111-8111-111111111111';
  if row.title <> 'Moonlight sketch walk' or row.event_date <> week or row.start_time <> '18:30' or row.end_time <> '20:00' then
    raise exception 'the edit was not saved as sent: %', row;
  end if;
  if row.location <> 'Mission Gardens' or row.host_name <> 'Art Club' then raise exception 'fields that were not sent changed'; end if;

  -- After the call, the key is not left set for the rest of the transaction.
  update public.events set title = 'Later' where id = '11111111-1111-4111-8111-111111111111';
  select * into row from public.events where id = '11111111-1111-4111-8111-111111111111';
  if row.title <> 'Moonlight sketch walk' then raise exception 'the key stayed set after the function returned'; end if;

  -- Columns outside the grant are ignored, not written.
  ok := public.update_event_with_key('11111111-1111-4111-8111-111111111111', good, '{"created_at":"2000-01-01T00:00:00Z"}');
  if ok then raise exception 'an edit with only ungranted columns reported a change'; end if;

  -- Posting rules still hold: a date in the past, an empty title, start after end.
  begin
    perform public.update_event_with_key('11111111-1111-4111-8111-111111111111', good,
      jsonb_build_object('event_date', (now() at time zone 'America/Los_Angeles')::date - 1));
    raise exception 'an edit moved the event into the past';
  exception when insufficient_privilege then null; -- the WITH CHECK refused it
  end;
  begin
    perform public.update_event_with_key('11111111-1111-4111-8111-111111111111', good, '{"title":"   "}');
    raise exception 'an edit emptied the title';
  exception when check_violation or insufficient_privilege then null;
  end;
  begin
    perform public.update_event_with_key('11111111-1111-4111-8111-111111111111', good, '{"start_time":"21:00"}');
    raise exception 'an edit put the start after the end';
  exception when check_violation then null;
  end;
  select * into row from public.events where id = '11111111-1111-4111-8111-111111111111';
  if row.title <> 'Moonlight sketch walk' or row.start_time <> '18:30' then raise exception 'a refused edit left a change behind'; end if;

  -- An event with no key cannot be edited, even with a well-formed hash.
  if public.update_event_with_key('22222222-2222-4222-8222-222222222222', good, '{"title":"Taken"}') then
    raise exception 'edited an event that has no key';
  end if;
end $$;
reset role;
rollback;
