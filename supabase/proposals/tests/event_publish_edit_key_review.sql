-- Run after supabase/proposals/20261129000000_event_publish_and_edit_key_REVIEW_ONLY.sql in an isolated
-- PostgreSQL database as its owner. Every test write is rolled back.
-- 1. The first draft's race is gone: another anonymous caller cannot attach a key to someone else's event.
-- 2. Retry identity: same operation returns the same event; changed payload or key is a conflict; a deleted
--    event's operation is refused; a bad payload leaves no operation row.
-- 3. Editing: right key only, posting rules still hold, no direct UPDATE without the key.
begin;
set local role anon;
do $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  ev jsonb := jsonb_build_object('title', 'Sketch walk', 'host_name', 'Art Club', 'description', 'Bring a pencil',
                                 'location', 'Mission Gardens', 'event_date', today + 3, 'start_time', '19:00', 'end_time', '20:30');
  op uuid := '11111111-1111-4111-8111-111111111111';
  fp text := repeat('f', 64);
  host_key text := repeat('a', 64);
  attacker_key text := repeat('e', 64);
  r record;
  first_id uuid;
  plain_id uuid;
  n int;
begin
  -- Old-draft functions must not exist.
  if to_regprocedure('public.claim_event_edit_key(uuid, text)') is not null then
    raise exception 'claim_event_edit_key still exists';
  end if;

  -- Publish once.
  select * into r from public.publish_event(op, fp, host_key, ev);
  if r.outcome <> 'created' or r.event_id is null then raise exception 'first publish: %', r; end if;
  first_id := r.event_id;

  -- Section 1: an attacker who sees the id cannot attach a key to it.
  --   (a) a different operation with the attacker's key creates the attacker's own event, never touches the victim
  select * into r from public.publish_event('22222222-2222-4222-8222-222222222222', fp, attacker_key, ev);
  if r.event_id = first_id then raise exception 'attacker operation landed on the victim event'; end if;
  --   (b) the victim's event cannot be edited with the attacker's key
  if public.update_event_with_key(first_id, attacker_key, '{"title":"Hijacked"}') then raise exception 'attacker edited the event'; end if;
  --   (c) a plain insert gets no key, and nothing else can attach one later
  insert into public.events (title, host_name, description, location, event_date, start_time, end_time)
    values ('Plain post', 'Club', 'Details', 'Room', today + 2, '10:00', '11:00') returning id into plain_id;
  if public.update_event_with_key(plain_id, attacker_key, '{"title":"Hijacked"}') then raise exception 'edited a plain post'; end if;
  --   (d) the attacker cannot read or write the operations table
  begin perform 1 from public.event_post_operations; raise exception 'anon read event_post_operations';
  exception when insufficient_privilege then null; end;
  begin insert into public.event_post_operations (operation_id, fingerprint, event_id, edit_key_hash) values (gen_random_uuid(), fp, plain_id, attacker_key);
    raise exception 'anon wrote event_post_operations';
  exception when insufficient_privilege then null; end;
  --   (e) the trigger's settings cannot be smuggled into a plain insert from a previous call
  if current_setting('sidequest.post_operation_id', true) <> '' then raise exception 'operation setting left behind'; end if;

  -- Section 2: retry identity.
  select * into r from public.publish_event(op, fp, host_key, ev);
  if r.outcome <> 'replayed' or r.event_id <> first_id then raise exception 'retry did not replay: %', r; end if;
  select count(*) into n from public.events where title = 'Sketch walk';
  if n <> 2 then raise exception 'expected the host event and the attacker event only, found %', n; end if;
  select * into r from public.publish_event(op, repeat('0', 64), host_key, ev);
  if r.outcome <> 'conflict' or r.event_id is not null then raise exception 'changed payload was not a conflict: %', r; end if;
  select * into r from public.publish_event(op, fp, attacker_key, ev);
  if r.outcome <> 'conflict' then raise exception 'changed key was not a conflict: %', r; end if;
  -- A bad payload leaves no operation behind, so a corrected retry with a new id still works.
  begin
    perform public.publish_event('33333333-3333-4333-8333-333333333333', fp, host_key, ev || '{"event_date":"2000-01-01"}');
    raise exception 'a past date was published';
  exception when insufficient_privilege or check_violation then null;
  end;
  if exists (select 1 from public.sidequest_post_outcome('33333333-3333-4333-8333-333333333333', fp, host_key)) then
    raise exception 'a refused publish left an operation row';
  end if;

  -- Section 3: editing.
  if not public.update_event_with_key(first_id, host_key, jsonb_build_object('title', 'Moonlight sketch walk', 'location', 'Benson Center')) then
    raise exception 'the poster could not edit';
  end if;
  if (select title from public.events where id = first_id) <> 'Moonlight sketch walk' then raise exception 'edit not saved'; end if;
  update public.events set title = 'Direct' where id = first_id;
  if (select title from public.events where id = first_id) <> 'Moonlight sketch walk' then raise exception 'direct update without key changed the event'; end if;
  begin
    perform public.update_event_with_key(first_id, host_key, jsonb_build_object('event_date', today - 1));
    raise exception 'an edit moved the event into the past';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.update_event_with_key(first_id, host_key, '{"start_time":"21:00"}');
    raise exception 'an edit put the start after the end';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- A deleted event's operation is a tombstone: the retry is refused, not re-created.
do $$
declare r record; n int;
begin
  delete from public.events where title = 'Moonlight sketch walk';
  set local role anon;
  select * into r from public.publish_event('11111111-1111-4111-8111-111111111111', repeat('f', 64), repeat('a', 64),
    jsonb_build_object('title', 'Sketch walk', 'host_name', 'Art Club', 'description', 'Bring a pencil', 'location', 'Mission Gardens',
                       'event_date', (now() at time zone 'America/Los_Angeles')::date + 3, 'start_time', '19:00', 'end_time', '20:30'));
  reset role;
  if r.outcome <> 'gone' or r.event_id is not null then raise exception 'retry after delete was not refused: %', r; end if;
  select count(*) into n from public.events where title in ('Sketch walk', 'Moonlight sketch walk') and host_name = 'Art Club' and location = 'Mission Gardens';
  -- Only the attacker's own copy is left.
  if n <> 1 then raise exception 'retry after delete created an event (% rows)', n; end if;
end $$;
rollback;
