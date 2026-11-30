-- REVIEW ONLY: posting an event requires a signed-in, verified SCU account. Guests still read.
-- Do not apply until the team approves the scope change (M2 says anyone may post) and the
-- Node server posts with the signed-in user's token. Today it posts as anon and would break.
-- Requires 20261124010000_private_session_guard_REVIEW_ONLY.sql (sidequest_private_active_actor).
-- Behaviour test: supabase/proposals/tests/events_require_scu_signin_review.sql.
--
-- What changes:
--   * anon loses INSERT on public.events. A table-level REVOKE also removes every column grant:
--     title, host_name, description, location, event_date, start_time, end_time (create_events),
--     tags, tags_by (event_tags) and attend (event_attend proposal, if applied). SELECT is kept.
--   * "Anyone may submit a valid event" is narrowed to authenticated, not copied, so the date
--     horizon and text rules stay in one place. The name is kept: migrations and tests use it.
--   * A restrictive policy ANDs those rules with an active, unexpired, unrevoked session for a
--     confirmed scu.edu (or subdomain) address.
--
-- Rollback:
--   drop policy events_insert_active_scu_session on public.events;
--   alter policy "Anyone may submit a valid event" on public.events to anon, authenticated;
--   grant insert (title, host_name, description, location, event_date, start_time, end_time,
--     tags, tags_by) on public.events to anon;   -- plus attend, if that proposal is applied
begin;
revoke insert on public.events from anon;
alter policy "Anyone may submit a valid event" on public.events to authenticated;
create policy events_insert_active_scu_session on public.events as restrictive for insert to authenticated
  with check ((select public.sidequest_private_active_actor()) is not null);
commit;
