-- APPLIED to sidequest-staging on December 1, 2026, by hand, with Cynthia's go-ahead. A rolled-back dry run
-- passed first: post, listed as mine, edit 1 row, delete 1 row, edit someone else's 0 rows, guests read
-- titles, attend and tags but not posted_by.
-- REVIEW ONLY: posting needs a signed-in SCU account, and posters can edit and delete their own events.
-- Guests still read. Apply this file first and 20261129010000_events_require_scu_signin (#124) after it.
-- Do not apply until Daven approves. Requires 20261124010000_private_session_guard_REVIEW_ONLY.sql
-- (sidequest_private_active_actor), which is already applied on sidequest-staging.
-- Behaviour test: supabase/proposals/tests/event_owner_edit_delete_review.sql.
--
-- Why this replaces the edit-key proposal (20261129000000): ownership is written by Postgres in
-- the same INSERT that creates the row (posted_by defaults to auth.uid()), so nobody can attach
-- themselves to an event someone else posted. That was the security hold on the key design.
--
-- What changes:
--   * events.posted_by: the posting account, set by the database. Clients have no grant to set,
--     change or read it. Older guest posts and imported events have no owner and cannot be
--     edited or deleted by anyone.
--   * Only signed-in SCU accounts may post (the existing rules, plus an active-session check, plus
--     posted_by must be the caller). The posting policy no longer applies to anon, so a guest
--     insert is refused here. #124 then also revokes anon's insert grant; either order is safe.
--   * Every column readers could see stays readable. A column added later (attend, for example)
--     needs its own SELECT grant, because table-wide SELECT is replaced by column grants.
--   * The owner may UPDATE the event's text and time fields under the same posting rules.
--   * The owner may DELETE the event.
--   * sidequest_my_event_ids(): the caller's own event IDs, so the app knows where to show Edit.
--
-- Rollback (in this order):
--   drop function public.sidequest_my_event_ids();
--   drop policy events_owner_delete on public.events; drop policy events_owner_update on public.events;
--   drop policy events_insert_active_owner on public.events;
--   revoke delete, update on public.events from authenticated;
--   revoke insert (title, host_name, description, location, event_date, start_time, end_time) on public.events from authenticated;
--   alter policy "Anyone may submit a valid event" on public.events to anon;
--   revoke select on public.events from anon, authenticated; grant select on public.events to anon, authenticated;
--   alter table public.events drop column posted_by;
begin;

alter table public.events
  add column posted_by uuid default auth.uid() references auth.users (id) on delete set null;
comment on column public.events.posted_by is
  'The SCU account that posted the event, set by the database at insert. Never exposed to clients.';
create index events_posted_by_idx on public.events (posted_by) where posted_by is not null;

-- Readers see every column except the owner. A table-wide SELECT would expose account IDs.
revoke select on public.events from anon, authenticated;
do $$
declare cols text;
begin
  select string_agg(format('%I', column_name), ', ' order by ordinal_position) into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'events' and column_name <> 'posted_by';
  execute format('grant select (%s) on public.events to anon, authenticated', cols);
end
$$;

-- Signed-in posting only. The base rules stay in one policy, now for authenticated alone.
alter policy "Anyone may submit a valid event" on public.events to authenticated;
grant insert (title, host_name, description, location, event_date, start_time, end_time) on public.events to authenticated;
create policy events_insert_active_owner on public.events as restrictive for insert to authenticated
  with check (posted_by is not null and posted_by = (select public.sidequest_private_active_actor()));

-- Owner edits: same text and date rules as posting. These repeat the posting policy's checks;
-- the review test runs the same bad inputs through both, so the two cannot drift apart unnoticed.
grant update (title, host_name, description, location, event_date, start_time, end_time) on public.events to authenticated;
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'events' and column_name = 'tags') then
    execute 'grant update (tags, tags_by) on public.events to authenticated';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'events' and column_name = 'attend') then
    execute 'grant update (attend) on public.events to authenticated';
  end if;
end
$$;
create policy events_owner_update on public.events for update to authenticated
  using (posted_by = (select public.sidequest_private_active_actor()))
  with check (
    posted_by = (select public.sidequest_private_active_actor())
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

-- Owner deletes.
grant delete on public.events to authenticated;
create policy events_owner_delete on public.events for delete to authenticated
  using (posted_by = (select public.sidequest_private_active_actor()));

-- The caller's own upcoming event IDs. Returns nothing for a signed-out or revoked session.
create function public.sidequest_my_event_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select e.id from public.events e
   where e.posted_by = (select public.sidequest_private_active_actor())
     and e.event_date >= (now() at time zone 'America/Los_Angeles')::date
   order by e.event_date, e.start_time
$$;
alter function public.sidequest_my_event_ids() owner to postgres;
revoke all on function public.sidequest_my_event_ids() from public, anon, authenticated;
grant execute on function public.sidequest_my_event_ids() to authenticated;

commit;
