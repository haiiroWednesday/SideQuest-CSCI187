# Database schema as deployed

The hosted database was built in this order. `migrations/` holds the first five files. The later changes went through review as `proposals/*_REVIEW_ONLY.sql` and were applied by the database owner with Supabase admin access. Each proposal has a SQL test in `proposals/tests/`, run in CI by `tests/run-all.sh`.

To rebuild a local copy that matches staging, apply the files in this order.

| Order | File | What it adds | On staging |
| --- | --- | --- | --- |
| 1 | `migrations/20261103000000_create_events.sql` | `public.events`, row-level security, public read | Yes |
| 2 | `migrations/20261108000000_event_date_sanity_bound.sql` | Event dates before 2100 | Yes |
| 3 | `migrations/20261110000000_event_date_posting_horizon.sql` | Posting window: today through one year ahead | Yes |
| 4 | `migrations/20261111000000_event_text_posting_rules.sql` | Posting text limits | Yes |
| 5 | `migrations/20261125020000_event_tags.sql` | `events.tags` | Yes |
| 6 | `proposals/20261124000000_accounts_personal_tables_REVIEW_ONLY.sql` | `profiles`, `my_plans`, `busy_times`, `someday_ideas`, each readable and writable only by its owner | Yes (checked Dec 3) |
| 7 | `proposals/20261126000000_event_attend_REVIEW_ONLY.sql` | `events.attend` (set time or drop in) | Yes (checked Dec 1) |
| 8 | `proposals/20261130000000_event_owner_edit_delete_REVIEW_ONLY.sql` | `events.posted_by`, and only the poster may edit or delete | Yes (checked Dec 3) |
| 8a | `proposals/20261124010000_private_session_guard_REVIEW_ONLY.sql` | Active-session guard | Prerequisite recorded in step 9 |
| 9 | `proposals/20261130010000_events_require_scu_signin_REVIEW_ONLY.sql` (PR #124) | Posting needs a verified SCU session | Yes (applied Dec 1). Needs `20261124010000_private_session_guard_REVIEW_ONLY.sql` first. |
| 10 | `proposals/20261120000000_group_plan_storage_REVIEW_ONLY.sql` | Group tables, closed to the API while Groups is off | Tables present (checked Dec 3) |
| 11 | `proposals/20261127000000_calendar_busy_refresh_REVIEW_ONLY.sql` | `sidequest_refresh_calendar_busy` stores imported Google busy windows | Successful save and readback reported in [PR #254](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/254) on Dec 6; no new independent database inspection |

Written and tested but not applied: `20261203000000_event_reports_REVIEW_ONLY.sql` (Report a post).

The remaining proposals (`google_connections`, `open_invites`, `event_edit_key`, `group_plan_rpcs`) were not part of the December 3 check. Check the hosted database before relying on them. Files in `archive/` were withdrawn and must not be applied.
