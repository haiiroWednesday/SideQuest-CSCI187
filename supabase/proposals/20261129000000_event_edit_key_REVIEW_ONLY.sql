-- SideQuest: let the person who posted an event change it, without accounts.
-- REVIEW ONLY until Daven approves it. Nothing here runs until someone applies it in Supabase.
-- Until it is applied, posting works exactly as before, and the app says editing is not turned on yet.
--
-- SECURITY HOLD: shared event editing is disabled pending an atomic create-and-bind
-- contract reviewed with #117. An anonymous caller must never attach a key to
-- an already-published event. A recent creation timestamp is not ownership proof.
-- The remaining key-matching and update SQL is retained for isolated review only;
-- neither the claim nor update RPC is executable by public client roles.
-- Local demo catalogs remain separate. Do not apply this proposal to hosted data.

create table if not exists public.event_edit_keys (
  event_id uuid primary key references public.events (id) on delete cascade,
  key_hash text not null constraint event_edit_keys_hash_shape check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.event_edit_keys enable row level security;
revoke all on table public.event_edit_keys from public, anon, authenticated;
comment on table public.event_edit_keys is
  'SHA-256 hashes of edit keys. Read only by the SECURITY DEFINER functions below; never exposed to the API.';

-- Legacy claim RPC intentionally denies all calls, including privileged calls.
-- Keep a deny-only signature so an older server cannot revive the unsafe flow.
create or replace function public.claim_event_edit_key(p_event_id uuid, p_key_hash text)
returns boolean
language sql
security invoker
set search_path = ''
as $$ select false $$;

-- Used by the policy: does the hash set for this transaction match this event's key?
create or replace function public.sidequest_edit_key_matches(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_edit_keys k
     where k.event_id = p_event_id
       and k.key_hash = nullif(current_setting('sidequest.edit_key_hash', true), '')
  )
$$;

-- No client UPDATE privileges or edit policy are introduced by this proposal.
-- Withdraw the previous draft's grants if it was used in a disposable stack.
revoke update (title, host_name, description, location, event_date, start_time, end_time, tags, tags_by)
  on public.events from anon, authenticated;
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'events' and column_name = 'attend') then
    execute 'revoke update (attend) on public.events from anon, authenticated';
  end if;
end
$$;
drop policy if exists "The poster may change an event with its edit key" on public.events;

-- Step 2: change an event. Runs as the caller, so the grants and the policy above decide.
-- Only keys in p_changes that name a column the caller may update are written; the rest are ignored.
-- Returns true when exactly one event changed, false for a wrong key or an unknown event.
create or replace function public.update_event_with_key(p_event_id uuid, p_key_hash text, p_changes jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cols text[];
  sets text;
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
  select string_agg(format('%I = r.%I', col, col), ', ') into sets from unnest(cols) as col;
  execute format('update public.events e set %s from jsonb_populate_record(null::public.events, $1) r where e.id = $2', sets)
    using p_changes, p_event_id;
  get diagnostics changed = row_count;
  perform set_config('sidequest.edit_key_hash', '', true);
  return changed = 1;
end
$$;

revoke all on function public.claim_event_edit_key(uuid, text) from public;
revoke all on function public.sidequest_edit_key_matches(uuid) from public;
revoke all on function public.update_event_with_key(uuid, text, jsonb) from public;
revoke all on function public.claim_event_edit_key(uuid, text) from anon, authenticated;
grant execute on function public.sidequest_edit_key_matches(uuid) to anon, authenticated;
revoke all on function public.update_event_with_key(uuid, text, jsonb) from anon, authenticated;
