-- SideQuest: let the person who posted an event change it, without accounts.
-- REVIEW ONLY until Daven approves it. Nothing here runs until someone applies it in Supabase.
-- Until it is applied, posting works exactly as before, and the app says editing is not turned on yet.
--
-- How it works
--   1. When the Node server saves a new post, it makes a random edit key, keeps only its SHA-256 hash,
--      and calls claim_event_edit_key() right away. The key itself goes back to the browser that posted
--      and is stored there. The database never sees the key, only the hash.
--   2. To change the event, that browser sends the key to the Node server, which hashes it and calls
--      update_event_with_key(). The function runs as the caller (anon), so the UPDATE goes through
--      row level security: the policy below lets it through only when the hash matches, and its
--      WITH CHECK repeats the posting rules from 20261111000000_event_text_posting_rules.sql.
--
-- What stays the same
--   * public.events keeps its SELECT grant. The hashes live in their own table that anon cannot read.
--   * No DELETE. Cancelling an event is a separate decision.
--   * A key can be claimed once per event, and only in the first two minutes after the event was saved.
--     The server claims it within milliseconds of the insert, before it announces the new event.
--   * Applies on top of every file in supabase/migrations. If 20261126000000_event_attend_REVIEW_ONLY.sql
--     is applied too, "attend" can be edited; organizer, contact, accessibility and host_kind cannot.

create table if not exists public.event_edit_keys (
  event_id uuid primary key references public.events (id) on delete cascade,
  key_hash text not null constraint event_edit_keys_hash_shape check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.event_edit_keys enable row level security;
revoke all on table public.event_edit_keys from public, anon, authenticated;
comment on table public.event_edit_keys is
  'SHA-256 hashes of edit keys. Read only by the SECURITY DEFINER functions below; never exposed to the API.';

-- Step 1: attach a key hash to a brand-new event.
create or replace function public.claim_event_edit_key(p_event_id uuid, p_key_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_at timestamptz;
begin
  if p_event_id is null or p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  select e.created_at into saved_at from public.events e where e.id = p_event_id;
  if saved_at is null or saved_at < now() - interval '2 minutes' then return false; end if;
  insert into public.event_edit_keys (event_id, key_hash) values (p_event_id, p_key_hash)
    on conflict (event_id) do nothing;
  return found;
end
$$;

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

-- The columns a key holder may change. tags_by is set by the server ('host'), never by the browser.
grant update (title, host_name, description, location, event_date, start_time, end_time, tags, tags_by)
  on public.events to anon, authenticated;
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'events' and column_name = 'attend') then
    execute 'grant update (attend) on public.events to anon, authenticated';
  end if;
end
$$;

drop policy if exists "The poster may change an event with its edit key" on public.events;
create policy "The poster may change an event with its edit key"
  on public.events for update to anon, authenticated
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
grant execute on function public.claim_event_edit_key(uuid, text) to anon, authenticated;
grant execute on function public.sidequest_edit_key_matches(uuid) to anon, authenticated;
grant execute on function public.update_event_with_key(uuid, text, jsonb) to anon, authenticated;
