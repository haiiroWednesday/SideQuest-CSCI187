-- TEST ONLY: disposable PostgreSQL proof of the transaction invariant for #117.
-- This is NOT a migration or an application-facing RPC. No client role receives
-- permission. Only the seven base fields are accepted by this limited prototype.
-- Every object and row created here is rolled back at the end.
begin;
create schema sq_post_fixture;
revoke all on schema sq_post_fixture from public, anon, authenticated;
create table sq_post_fixture.operations (
  operation_id uuid primary key,
  retry_hash text not null check (retry_hash ~ '^[0-9a-f]{64}$'),
  edit_hash text not null unique check (edit_hash ~ '^[0-9a-f]{64}$'),
  payload jsonb not null,
  event_id uuid unique references public.events(id) on delete set null,
  check (retry_hash <> edit_hash)
);
alter table sq_post_fixture.operations enable row level security;
revoke all on sq_post_fixture.operations from public, anon, authenticated;

-- The caller is the fixture owner. Production role, grants, rate limits, hash
-- derivation, optional fields and retention policy remain separate review work.
create function sq_post_fixture.submit(
  op uuid, retry_digest text, edit_digest text, draft jsonb
) returns uuid language plpgsql security invoker set search_path = pg_catalog as $$
declare
  old_op sq_post_fixture.operations%rowtype;
  normalized jsonb;
  new_id uuid;
  day date;
  begins time;
  finishes time;
  campus_now timestamp := statement_timestamp() at time zone 'America/Los_Angeles';
begin
  if op is null or retry_digest is null or edit_digest is null
    or retry_digest !~ '^[0-9a-f]{64}$' or edit_digest !~ '^[0-9a-f]{64}$'
    or retry_digest = edit_digest
  then raise exception 'invalid operation' using errcode = '22023'; end if;
  if draft is null or jsonb_typeof(draft) <> 'object' then
    raise exception 'invalid draft' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_object_keys(draft)) <> 7
    or exists (select 1 from unnest(array['title','hostName','description','location','date','start','end']) as k
               where jsonb_typeof(draft->k) is distinct from 'string')
  then raise exception 'unsupported draft' using errcode = '22023'; end if;
  normalized := jsonb_build_object(
    'title', btrim(draft->>'title'), 'hostName', btrim(draft->>'hostName'),
    'description', btrim(draft->>'description'), 'location', btrim(draft->>'location'),
    'date', draft->>'date', 'start', draft->>'start', 'end', draft->>'end');
  if char_length(normalized->>'title') not between 1 and 80
    or char_length(normalized->>'hostName') not between 1 and 60
    or char_length(normalized->>'description') not between 1 and 1000
    or char_length(normalized->>'location') not between 1 and 120
    or (normalized->>'title') collate pg_catalog."und-x-icu" !~ '[[:alnum:]]'
    or (normalized->>'hostName') collate pg_catalog."und-x-icu" !~ '[[:alnum:]]'
    or (normalized->>'location') collate pg_catalog."und-x-icu" !~ '[[:alnum:]]'
    or (normalized->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or (normalized->>'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or (normalized->>'end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  then raise exception 'invalid draft' using errcode = '22023'; end if;
  day := (normalized->>'date')::date;
  begins := (normalized->>'start')::time;
  finishes := (normalized->>'end')::time;
  if begins >= finishes then raise exception 'invalid interval' using errcode = '22023'; end if;

  -- Serializes the logical operation across connections, not just one Node
  -- process. Hash collisions only serialize unrelated operations. The primary
  -- key remains a backstop if transaction isolation prevents a fresh snapshot.
  perform pg_advisory_xact_lock(hashtextextended(op::text, 0));
  select * into old_op from sq_post_fixture.operations where operation_id = op;
  if found then
    if old_op.retry_hash <> retry_digest or old_op.edit_hash <> edit_digest
      or old_op.payload is distinct from normalized or old_op.event_id is null
    then raise exception 'operation cannot be replayed' using errcode = '22023'; end if;
    return old_op.event_id;
  end if;

  if day < campus_now::date or day > (campus_now::date + interval '1 year')::date
     or (day = campus_now::date and begins < date_trunc('minute', campus_now)::time)
  then raise exception 'outside posting window' using errcode = '22023'; end if;
  insert into public.events(title, host_name, description, location, event_date, start_time, end_time)
    values (normalized->>'title', normalized->>'hostName', normalized->>'description',
            normalized->>'location', day, begins, finishes)
    returning id into new_id;
  -- If this insert fails, the preceding event insert rolls back as well.
  insert into sq_post_fixture.operations(operation_id,retry_hash,edit_hash,payload,event_id)
    values (op,retry_digest,edit_digest,normalized,new_id);
  return new_id;
end $$;
revoke all on function sq_post_fixture.submit(uuid,text,text,jsonb) from public, anon, authenticated;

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
