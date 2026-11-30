-- REVIEW ONLY. The current shared editing proposal is on security hold.
-- Verify client roles cannot attach a key to an existing event or mutate it.
-- Run in a disposable database; every write is rolled back.
begin;
insert into public.events (id, title, host_name, description, location, event_date, start_time, end_time)
values ('11111111-1111-4111-8111-111111111111', 'Sketch walk', 'Art Club', 'Bring a pencil', 'Mission Gardens',
        (now() at time zone 'America/Los_Angeles')::date + 3, '19:00', '20:30');

do $$
begin
  if public.claim_event_edit_key('11111111-1111-4111-8111-111111111111', repeat('a',64)) then
    raise exception 'legacy claim must deny even its owner';
  end if;
end $$;

set local role anon;
do $$
begin
  begin
    perform public.claim_event_edit_key('11111111-1111-4111-8111-111111111111', repeat('a',64));
    raise exception 'anon could invoke the retired claim RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.update_event_with_key('11111111-1111-4111-8111-111111111111', repeat('a',64), '{"title":"Taken"}');
    raise exception 'anon could invoke the held update RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.events set title = 'Taken' where id = '11111111-1111-4111-8111-111111111111';
    raise exception 'anon still has direct update privilege';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.event_edit_keys;
    raise exception 'anon can read private key hashes';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role authenticated;
do $$
begin
  begin
    perform public.claim_event_edit_key('11111111-1111-4111-8111-111111111111', repeat('b',64));
    raise exception 'authenticated caller could claim an unrelated event';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.update_event_with_key('11111111-1111-4111-8111-111111111111', repeat('b',64), '{"title":"Taken"}');
    raise exception 'authenticated caller could invoke the held update RPC';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if exists(select 1 from public.event_edit_keys where event_id = '11111111-1111-4111-8111-111111111111') then
    raise exception 'a denied claim left a key';
  end if;
  if not exists(select 1 from public.events where id = '11111111-1111-4111-8111-111111111111' and title = 'Sketch walk') then
    raise exception 'a denied edit changed the event';
  end if;
end $$;
rollback;
