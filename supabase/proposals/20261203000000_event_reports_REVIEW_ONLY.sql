-- REVIEW ONLY: students report a post that is not real, and enough reports hide it with no one approving.
-- Do not apply until Daven approves. Requires 20261124010000_private_session_guard_REVIEW_ONLY.sql
-- (sidequest_private_active_actor) and 20261130000000_event_owner_edit_delete_REVIEW_ONLY.sql
-- (events.posted_by), both already applied on sidequest-staging.
-- Behaviour test: supabase/proposals/tests/event_reports_review.sql.
-- After applying, set SIDEQUEST_REPORTS_ENABLED=true on the Render service so the app offers Report.
--
-- Dec 3, Cyn: "if this is gonna get big, we can't have team members approving." So the database decides:
--   * A signed-in SCU account may report a student's post once ("not_real" or "wrong_details").
--     Nobody can read reports back through the Data API, so no one learns who reported whom.
--   * Reports are weighed by who sends them: an account confirmed more than 7 days ago counts 1,
--     a newer one counts 0.5. A poster's report on their own post counts nothing.
--   * A post whose weighed reports reach 3 is hidden. sidequest_hidden_event_ids() lists those posts
--     for the SideQuest server, which leaves them out of Discover. Imported listings (no poster) never hide.
--   * Deleting the event deletes its reports. Deleting an account deletes the reports it sent.
--
-- Rollback (in this order):
--   drop function public.sidequest_hidden_event_ids();
--   drop table public.event_reports;
begin;

create table public.event_reports (
  event_id uuid not null references public.events (id) on delete cascade,
  reporter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text not null default 'not_real' check (reason in ('not_real', 'wrong_details')),
  created_at timestamptz not null default now(),
  primary key (event_id, reporter)
);
comment on table public.event_reports is
  'One report per account per post. Written by signed-in SCU accounts, never readable through the Data API.';

alter table public.event_reports enable row level security;
revoke all on public.event_reports from anon, authenticated;
grant insert (event_id, reason) on public.event_reports to authenticated;

-- The reporter is the caller's live session, set by the database. Nobody reports in another's name.
create policy event_reports_insert_own on public.event_reports for insert to authenticated
  with check (reporter = (select public.sidequest_private_active_actor()));

-- The posts enough students have reported. Security definer so it can weigh reports nobody can read.
create function public.sidequest_hidden_event_ids()
returns table (event_id uuid) language sql stable security definer set search_path = ''
as $$
  select r.event_id
  from public.event_reports r
  join public.events e on e.id = r.event_id
  join auth.users u on u.id = r.reporter
  where e.posted_by is not null and r.reporter <> e.posted_by
  group by r.event_id
  having sum(case when u.email_confirmed_at < now() - interval '7 days' then 1.0 else 0.5 end) >= 3
$$;
alter function public.sidequest_hidden_event_ids() owner to postgres;
revoke all on function public.sidequest_hidden_event_ids() from public, anon, authenticated;
grant execute on function public.sidequest_hidden_event_ids() to anon, authenticated;

commit;
