# Database activation checklist for Daven — shared Supabase project `dhqfxkybsbrmxsbifnaq`

Prepared Nov 29 from the live project (read with SQL in the dashboard) and the files on #119
(`integration/release-real-stack-acceptance-20261129`, a9d2383) plus `review/post-edit-on-release-candidate`.
Nothing here has been applied. Each step is yours to approve and run. Do them in this order; a step only
depends on steps above it.

**Live today:** `events` (9 base columns), `profiles`, `my_plans`, `someday_ideas`, `busy_times`,
`sidequest_under_limit()`, posting-rule insert policy, own-row policies on the personal tables.
Auth: email provider only, **2 emails per hour (built-in mail)**, Site URL `http://localhost:3000`, no redirect URLs.

Before every step: Dashboard → Database → Backups, confirm today's backup exists (free plan: daily). Run each
file's test from `supabase/tests/run-all.sh` on a scratch database first (`bash supabase/tests/run-all.sh` with
`PGHOST/PGPORT/PGUSER` pointing at a throwaway Postgres 16).

| # | What | File | Needs | Why it matters for Dec 2 | Verify after | Roll back |
|---|---|---|---|---|---|---|
| 0 | **Custom SMTP for sign-in emails** (settings, not SQL) | Auth → Emails → SMTP settings; then Auth → Rate limits → raise "emails/h" | A mail account (Resend, SendGrid, or SCU's mail if allowed); sender address; keep the password only in Supabase | **Blocker.** With built-in mail only 2 sign-in codes go out per hour for the whole project; Cyn already hit "The email limit was reached" | Send a code to a scu.edu address; check Auth logs | Turn custom SMTP off (back to 2/h) |
| 1 | Site URL and redirect URLs (settings) | Auth → URL Configuration | The hosted origin (once we have one) | Links in emails point to `localhost:3000` today | Email link opens the hosted app | Put the old value back |
| 2 | Event tags | `supabase/migrations/20261125020000_event_tags.sql` | — | The server log says every new post drops its tags ("Free food" etc.) | `select tags, tags_by from events limit 1;` works; post with a tag from the app; `supabase/tests` tags test | `alter table events drop column tags, drop column tags_by;` (drops saved tags) |
| 3 | How to attend (drop-in) | `supabase/proposals/20261126000000_event_attend_REVIEW_ONLY.sql` | 2 (independent, but same table; do one at a time) | "Drop in any time" is lost on save today | Post a drop-in event; row has `attend='dropin'`; `event_attend_review.sql` | `alter table events drop column attend;` |
| 4 | Private-session guard for personal tables | `supabase/proposals/20261124010000_private_session_guard_REVIEW_ONLY.sql` | Personal tables (live) | Signed-out or revoked tokens can't read or change personal rows | `private_session_guard_review.sql`; sign in, plan, sign out, plan again is refused | `drop policy` for each restrictive policy the file creates (names in the file) |
| 5 | Google connections (only if Calendar is in the demo) | `supabase/proposals/20261125000000_google_connections_REVIEW_ONLY.sql` | 4; server needs `SIDEQUEST_TOKEN_KEY` (32 bytes, base64) | Without it, a server restart disconnects every Google Calendar | Connect, restart server, still connected | `drop table google_connections;` (everyone reconnects) |
| 6 | Calendar busy refresh | `supabase/proposals/20261127000000_calendar_busy_refresh_REVIEW_ONLY.sql` | 5 | Re-importing Google busy time replaces old rows in one step | Import twice; no duplicate busy rows | Drop the function the file creates |
| 7 | Groups storage, then Groups RPCs | `…20261120000000_group_plan_storage_REVIEW_ONLY.sql`, then `…20261120010000_group_plan_rpcs_REVIEW_ONLY.sql` | 4 | Groups stay off (`SIDEQUEST_GROUPS_ENABLED=false`) until both are in; the Codex real-stack audit still has a failing invitation check (reconcile with PR #116 first) | `group_plan_storage_review.sql`, `group_plan_rpc_review.sql`; two accounts, invite, answer | Drop the RPCs, then the tables (group data lost) |
| 8 | Open invites (optional) | `…20261125030000_open_invites_REVIEW_ONLY.sql` | 4, 7 | Not needed for the demo | `open_invites_review.sql` | Drop its tables and functions |
| 9 | **Publish + edit key (replacement)** | `supabase/proposals/20261129000000_event_publish_and_edit_key_REVIEW_ONLY.sql` (review branch) | 2, 3 (it grants update on `tags`, `tags_by`, `attend` when present); app wiring not done yet | Editing your own event, and no duplicate events when a post response is lost (#117) | `event_publish_edit_key_review.sql`; post from the app twice with the same operation → one row | Drop trigger `sidequest_record_post_operation`, functions `publish_event`, `sidequest_post_outcome`, `update_event_with_key`, `sidequest_edit_key_matches`, `sidequest_record_post_operation`, the update policy, `revoke update (…) on events from anon`, then `drop table event_post_operations` |

**Never apply** `supabase/proposals/20261129000000_event_edit_key_REVIEW_ONLY.sql` from #118 (7662561): it lets
any anonymous caller take a new event's edit key. Reproduction: `supabase/proposals/tests/evidence_first_draft_claim_race.sql`.

Risks to keep in mind
- Steps 2, 3 and 9 change the public `events` table. Do them when nobody is posting, and run the app's post form
  right after each one: the server's schema probe reports missing or extra columns at startup.
- Every proposal's test runs in an isolated Postgres. That is not proof against the hosted PostgREST or a real JWT;
  check each step from the app afterwards.
- The free plan has daily backups only. A roll back that drops a column loses what was saved in it.
