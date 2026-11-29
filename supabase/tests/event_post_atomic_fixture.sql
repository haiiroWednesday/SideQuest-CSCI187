-- TEST ONLY. The existing isolated SQL runner creates a throwaway database.
begin;
\ir ../review/event_post_atomic_fixture_setup.sql

do $$
declare
  op1 uuid := '11111111-1111-4111-8111-111111111111';
  op2 uuid := '22222222-2222-4222-8222-222222222222';
  op3 uuid := '33333333-3333-4333-8333-333333333333';
  op4 uuid := '44444444-4444-4444-8444-444444444444';
  d jsonb := jsonb_build_object('title','Atomic fixture workshop','hostName','Club',
    'description','Bring a pencil','location','Library',
    'date', ((now() at time zone 'America/Los_Angeles')::date + 3)::text,
    'start','12:00','end','13:00');
  first_id uuid;
  second_id uuid;
  unrelated uuid;
  count_before bigint;
begin
  select count(*) into count_before from public.events;
  first_id := sq_post_fixture.submit(op1,repeat('a',64),repeat('b',64),d);
  if sq_post_fixture.submit(op1,repeat('a',64),repeat('b',64),d) <> first_id
  then raise exception 'replay changed identity'; end if;
  if sq_post_fixture.submit(op1,repeat('a',64),repeat('b',64),d || '{"title":" Atomic fixture workshop "}') <> first_id
  then raise exception 'canonical replay changed identity'; end if;
  if (select count(*) from public.events) <> count_before + 1
  then raise exception 'retry inserted a duplicate'; end if;
  if not exists (select 1 from sq_post_fixture.operations where operation_id = op1
    and event_id = first_id and edit_hash = repeat('b',64) and retry_hash = repeat('a',64))
  then raise exception 'atomic ownership missing'; end if;

  begin
    perform sq_post_fixture.submit(op1,repeat('c',64),repeat('b',64),d);
    raise exception 'wrong retry capability accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform sq_post_fixture.submit(op1,repeat('a',64),repeat('c',64),d);
    raise exception 'changed edit capability accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform sq_post_fixture.submit(op1,repeat('a',64),repeat('b',64),d || '{"title":"Changed"}');
    raise exception 'changed payload accepted';
  exception when invalid_parameter_value then null; end;
  second_id := sq_post_fixture.submit(op2,repeat('c',64),repeat('d',64),d);
  if first_id = second_id or (select count(*) from public.events) <> count_before + 2
  then raise exception 'deliberately distinct identical posts collapsed'; end if;

  begin
    perform sq_post_fixture.submit(op3,repeat('e',64),repeat('b',64),d);
    raise exception 'duplicate edit capability accepted';
  exception when unique_violation then null; end;
  if (select count(*) from public.events) <> count_before + 2
    or exists(select 1 from sq_post_fixture.operations where operation_id = op3)
  then raise exception 'failed binding left a partial event or operation'; end if;
  begin
    perform sq_post_fixture.submit(op3,repeat('e',64),repeat('f',64),d || '{"attend":"dropin"}');
    raise exception 'unsupported metadata silently dropped';
  exception when invalid_parameter_value then null; end;
  begin
    perform sq_post_fixture.submit(op3,repeat('e',64),repeat('f',64),d || '{"end":"12:00"}');
    raise exception 'invalid interval accepted';
  exception when invalid_parameter_value then null; end;

  -- A public event ID is never a capability; this submission creates a new
  -- event even if its operation ID happens to equal an existing event's ID.
  insert into public.events(title,host_name,description,location,event_date,start_time,end_time)
    values ('Unrelated fixture','Club','Original','Library',(d->>'date')::date,'12:00','13:00')
    returning id into unrelated;
  if sq_post_fixture.submit(unrelated,repeat('1',64),repeat('2',64),d) = unrelated
    or exists(select 1 from sq_post_fixture.operations where event_id = unrelated)
  then raise exception 'existing event claimed'; end if;

  delete from public.events where id = first_id;
  begin
    perform sq_post_fixture.submit(op1,repeat('a',64),repeat('b',64),d);
    raise exception 'deleted operation recreated';
  exception when invalid_parameter_value then null; end;
  if not exists(select 1 from sq_post_fixture.operations where operation_id = op1 and event_id is null)
  then raise exception 'missing deletion tombstone'; end if;
end $$;

-- Anon/authenticated cannot call the function or read stored hashes.
set local role anon;
do $$ begin
  begin
    perform sq_post_fixture.submit(null,null,null,null);
    raise exception 'anon invoked private fixture';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from sq_post_fixture.operations;
    raise exception 'anon read private operation';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
do $$ begin
  begin
    perform sq_post_fixture.submit(null,null,null,null);
    raise exception 'authenticated invoked private fixture';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from sq_post_fixture.operations;
    raise exception 'authenticated read private operation';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
