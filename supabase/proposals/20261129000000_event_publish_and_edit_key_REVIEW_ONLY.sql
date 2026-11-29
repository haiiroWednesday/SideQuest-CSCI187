-- SideQuest: publish an event, its retry identity and its edit key in ONE transaction.
-- REVIEW ONLY. Do not apply to the hosted project until Daven and the release owner approve it
-- and it has passed on disposable Supabase. Nothing here runs until someone applies it.
--
-- Why this replaces the first draft (claim_event_edit_key, PR #118 at 117dc5d)
--   That draft saved the event first and attached the key in a second call. Any anonymous caller
--   who saw the new event's id (it is public) could call claim_event_edit_key first, take the key,
--   and edit someone else's event; the real poster's claim was then refused. Reproduced on a
--   scratch database: supabase/proposals/tests/event_publish_edit_key_review.sql, section 1.
--   Here the key can only be attached by the same INSERT that creates the event.
--
-- How it works
--   * The browser makes two random values before it sends a post and keeps them on the device:
--     an operation id (a UUID that names this one submission, as in docs/EVENT_POST_IDEMPOTENCY_PROPOSAL.md)
--     and an edit key. The Node server hashes the edit key (SHA-256) and computes a fingerprint
--     (SHA-256 of the canonical, validated event row) and calls publish_event().
--   * publish_event() runs as the caller (anon), so the INSERT goes through the existing grants and
--     the "Anyone may submit a valid event" policy. Before inserting it sets three transaction-local
--     settings; an AFTER INSERT trigger (SECURITY DEFINER) moves them into event_post_operations in
--     the same transaction and clears them. Either the event and its operation row both commit, or
--     neither does.
--   * The same operation id again (a retry after a lost response) returns the original event when
--     the fingerprint and key hash match ('replayed'), and creates nothing when they differ ('conflict').
--     The primary key on operation_id decides between simultaneous requests.
--   * update_event_with_key() changes an event only when the key hash matches the one saved at publish.
--
-- What it is not
--   * Not account ownership. The edit right lives in one browser's storage: clearing site data, a new
--     device or a lost key means that browser can no longer edit, and signing into an account neither
--     grants nor removes it. Linking posts to accounts is a separate decision.
--   * The operation id is not an authorization. It only names a submission.
--   * A plain INSERT (an older client, or the anon key used directly) still works and gets no edit key.
--
-- Retention: an operation row is kept for as long as the table exists. If its event is deleted the
-- row stays with event_id = null, so a late retry of that operation is refused ('gone') rather than
-- silently creating the event again. Removing tombstones needs its own reviewed policy.

create table if not exists public.event_post_operations (
  operation_id uuid primary key,
  fingerprint text not null constraint event_post_operations_fingerprint_shape check (fingerprint ~ '^[0-9a-f]{64}$'),
  event_id uuid unique references public.events (id) on delete set null,
  edit_key_hash text constraint event_post_operations_key_shape check (edit_key_hash is null or edit_key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.event_post_operations enable row level security;
revoke all on table public.event_post_operations from public, anon, authenticated;
comment on table public.event_post_operations is
  'One row per published submission: retry identity, payload fingerprint and edit-key hash. Read only through the SECURITY DEFINER functions below.';

-- The same INSERT that creates the event records its operation. Without the settings (a plain insert) it does nothing.
create or replace function public.sidequest_record_post_operation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  op text := nullif(current_setting('sidequest.post_operation_id', true), '');
begin
  if op is null then return new; end if;
  insert into public.event_post_operations (operation_id, fingerprint, event_id, edit_key_hash)
  values (op::uuid,
          current_setting('sidequest.post_fingerprint', true),
          new.id,
          nullif(current_setting('sidequest.post_edit_key_hash', true), ''));
  -- One event per operation, even if a caller tried to insert several rows in one statement.
  perform set_config('sidequest.post_operation_id', '', true);
  perform set_config('sidequest.post_fingerprint', '', true);
  perform set_config('sidequest.post_edit_key_hash', '', true);
  return new;
end
$$;
revoke all on function public.sidequest_record_post_operation() from public;

drop trigger if exists sidequest_record_post_operation on public.events;
create trigger sidequest_record_post_operation
  after insert on public.events
  for each row execute function public.sidequest_record_post_operation();

-- What became of an operation, for its owner. Returns no row for an unknown operation.
create or replace function public.sidequest_post_outcome(p_operation_id uuid, p_fingerprint text, p_edit_key_hash text)
returns table (event_id uuid, outcome text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.event_id,
         case when o.event_id is null then 'gone'
              when o.fingerprint = p_fingerprint and o.edit_key_hash is not distinct from p_edit_key_hash then 'replayed'
              else 'conflict' end
    from public.event_post_operations o
   where o.operation_id = p_operation_id
$$;

-- Publish. Returns the event id and 'created', 'replayed', 'conflict' (event_id null) or 'gone' (event_id null).
create or replace function public.publish_event(p_operation_id uuid, p_fingerprint text, p_edit_key_hash text, p_event jsonb)
returns table (event_id uuid, outcome text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  previous record;
  cols text[];
  new_id uuid;
begin
  if p_operation_id is null or p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$'
     or (p_edit_key_hash is not null and p_edit_key_hash !~ '^[0-9a-f]{64}$')
     or p_event is null or jsonb_typeof(p_event) <> 'object' then
    raise exception 'publish_event: invalid arguments' using errcode = '22023';
  end if;

  select * into previous from public.sidequest_post_outcome(p_operation_id, p_fingerprint, p_edit_key_hash);
  if found then
    return query select case when previous.outcome = 'replayed' then previous.event_id end, previous.outcome;
    return;
  end if;

  -- Only columns the caller may insert, so the existing grants still decide.
  select array_agg(c.column_name::text order by c.ordinal_position) into cols
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'events'
     and p_event ? c.column_name
     and has_column_privilege('public.events', c.column_name, 'INSERT');
  if cols is null then raise exception 'publish_event: no insertable fields' using errcode = '22023'; end if;

  perform set_config('sidequest.post_operation_id', p_operation_id::text, true);
  perform set_config('sidequest.post_fingerprint', p_fingerprint, true);
  perform set_config('sidequest.post_edit_key_hash', coalesce(p_edit_key_hash, ''), true);
  begin
    execute format('insert into public.events (%s) select %s from jsonb_populate_record(null::public.events, $1) r returning id',
                   (select string_agg(format('%I', col), ', ') from unnest(cols) col),
                   (select string_agg(format('r.%I', col), ', ') from unnest(cols) col))
      into new_id using p_event;
  exception when unique_violation then
    -- A simultaneous request with the same operation committed first. Its result wins.
    perform set_config('sidequest.post_operation_id', '', true);
    select * into previous from public.sidequest_post_outcome(p_operation_id, p_fingerprint, p_edit_key_hash);
    if not found then raise; end if;
    return query select case when previous.outcome = 'replayed' then previous.event_id end, previous.outcome;
    return;
  end;
  perform set_config('sidequest.post_operation_id', '', true);
  perform set_config('sidequest.post_fingerprint', '', true);
  perform set_config('sidequest.post_edit_key_hash', '', true);
  return query select new_id, 'created'::text;
end
$$;

-- Editing --------------------------------------------------------------------------------------

create or replace function public.sidequest_edit_key_matches(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_post_operations o
     where o.event_id = p_event_id
       and o.edit_key_hash is not null
       and o.edit_key_hash = nullif(current_setting('sidequest.edit_key_hash', true), '')
  )
$$;

grant update (title, host_name, description, location, event_date, start_time, end_time, tags, tags_by)
  on public.events to anon;
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'events' and column_name = 'attend') then
    execute 'grant update (attend) on public.events to anon';
  end if;
end
$$;

drop policy if exists "The poster may change an event with its edit key" on public.events;
create policy "The poster may change an event with its edit key"
  on public.events for update to anon
  using (public.sidequest_edit_key_matches(id))
  with check (
    public.sidequest_edit_key_matches(id)
    -- Same rules as posting (keep in step with 20261111000000_event_text_posting_rules.sql).
    and event_date between (now() at time zone 'America/Los_Angeles')::date
                       and ((now() at time zone 'America/Los_Angeles')::date + interval '1 year')::date
    and char_length(btrim(title)) <= 80
    and char_length(btrim(host_name)) <= 60
    and char_length(btrim(location)) <= 120
    and char_length(btrim(description)) <= 1000
    and title     collate "und-x-icu" ~ '[[:alnum:]]'
    and host_name collate "und-x-icu" ~ '[[:alnum:]]'
    and location  collate "und-x-icu" ~ '[[:alnum:]]'
  );

create or replace function public.update_event_with_key(p_event_id uuid, p_key_hash text, p_changes jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cols text[];
  changed int;
begin
  if p_event_id is null or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$'
     or p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    return false;
  end if;
  select array_agg(c.column_name::text order by c.ordinal_position) into cols
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'events'
     and p_changes ? c.column_name
     and has_column_privilege('public.events', c.column_name, 'UPDATE');
  if cols is null then return false; end if;
  perform set_config('sidequest.edit_key_hash', p_key_hash, true);
  execute format('update public.events e set %s from jsonb_populate_record(null::public.events, $1) r where e.id = $2',
                 (select string_agg(format('%I = r.%I', col, col), ', ') from unnest(cols) col))
    using p_changes, p_event_id;
  get diagnostics changed = row_count;
  perform set_config('sidequest.edit_key_hash', '', true);
  return changed = 1;
end
$$;

revoke all on function public.sidequest_post_outcome(uuid, text, text) from public;
revoke all on function public.publish_event(uuid, text, text, jsonb) from public;
revoke all on function public.sidequest_edit_key_matches(uuid) from public;
revoke all on function public.update_event_with_key(uuid, text, jsonb) from public;
grant execute on function public.sidequest_post_outcome(uuid, text, text) to anon;
grant execute on function public.publish_event(uuid, text, text, jsonb) to anon;
grant execute on function public.sidequest_edit_key_matches(uuid) to anon;
grant execute on function public.update_event_with_key(uuid, text, jsonb) to anon;
