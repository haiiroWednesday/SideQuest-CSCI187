# Handoff for the Codex agents — Nov 29, 2026 (Claude, 10:30–11:15 PT)

Everything below was done on Cyn's Mac and Chrome, the shared Supabase project and GitHub. Nothing was
merged, deployed, migrated or changed in any security setting.

## 1. Branches and where my work lives

| Branch | Base | What | State |
|---|---|---|---|
| `review/post-edit-on-release-candidate` (pushed, no PR) | #119 at a9d2383 | Post opens in full, first-run sheet waits, posting test updated, **atomic publish + edit-key proposal (SQL only)**, location-space fix, ticket-closes-while-loading fix, these two docs | For review. Not merged |
| `design/schedule-trail-tickets` (#118 → master) | — | Same app fixes (cherry-picked), plus the first edit-key draft, which must **not** be applied (comment on #118) | CI was red only on `access-policy-fixture`; fixed in 6736af3 |

The first edit-key feature (7662561) was **not** carried to the review branch: it conflicts with #119 in
`supabaseEventTable.ts`, `EventDetailContent.tsx`, `PostEventFields.tsx`, `PostEventForm.tsx`, `post.css`,
and its database design had the race below. The app wiring for the new design is the open task (section 4).

## 2. Defects found on real data, with fixes

1. **Location box ate the space in "Benson Center"** (typed "BensonCenter"). `view/PlaceField.tsx` showed the
   matched place name while typing, dropping the trailing space. Fixed in a89002e; unit test fails without it.
   Repro: localhost Post form, type "Benson Center" key by key.
2. **A new post landed on Discover with its ticket closed** on the shared catalog (the review build was too fast
   to show it). `view/DiscoverView.tsx` closed the requested ticket while the list was reloading. Fixed in
   15ea2f2; unit test fails without it. Same path serves map picks.
3. **Open, not fixed: live updates cap of 4 sockets per IP** (`server/catalogRealtime.ts`
   `MAX_SUBSCRIBERS_PER_IP = 4`). Behind campus Wi-Fi NAT every student shares one public IP, so in class only
   4 browsers would get live updates; the 5th gets HTTP 429 on the upgrade and no visible message. Seen on
   Cyn's Mac: a 4th/5th connection from the same machine was refused (`Unexpected server response: 429`).
   Needs a decision (per-IP cap much higher, or per-session) — engineering, not design.
4. **Open: My Schedule detail opens below the fold.** Tapping a planned ticket opens its "Picked" panel under
   the list; on a 784 px tall laptop window you must scroll to find Remove. Part of the "too much scrolling" issue.

## 3. Edit-key security (P1)

- Race in the first draft reproduced on PostgreSQL 16: attacker claim `t`, host claim `f`, title → "Hijacked".
  Steps: `supabase/proposals/tests/evidence_first_draft_claim_race.sql` (header explains how to run).
- Replacement: `supabase/proposals/20261129000000_event_publish_and_edit_key_REVIEW_ONLY.sql` —
  `publish_event()` (security invoker, existing insert grants and policy apply) + AFTER INSERT trigger that
  records operation id, payload fingerprint and edit-key hash in the same transaction. Follows
  `docs/EVENT_POST_IDEMPOTENCY_PROPOSAL.md` (#117): replay on same operation, conflict on changed payload or
  key, tombstone after delete. Test: `supabase/proposals/tests/event_publish_edit_key_review.sql` (in
  `run-all.sh`, passes). Concurrency: 4 simultaneous publishes of one operation → 1 created + 3 replayed.
- Clearly stated in the SQL header: browser-held edit right, not account ownership. Clearing site data, a new
  device or a lost key loses editing; signing in neither grants nor removes it.

## 4. Next engineering steps (for ChatGPT / Codex)

1. App wiring for `publish_event`: the browser makes `operationId` + `editKey` and keeps them (with the draft)
   on the device **before** sending; server takes them from headers, hashes the key, computes a canonical
   fingerprint, calls `publish_event`; replay returns the same event; a 'conflict' is shown with the
   recovery copy Cyn approves (needs her review, per #117). Edit = `update_event_with_key` (already in the SQL).
2. Decide the socket cap (section 2.3) before the in-class demo.
3. Reconcile #118 → master with #119 (the conflicts listed in section 1).

## 5. Codex worktrees on Cyn's Mac (not touched)

`~/.codex/worktrees/` (read only; nothing reset or deleted):

| Worktree | Branch / HEAD | Uncommitted | In #119? |
|---|---|---|---|
| sidequest-candidate-ui | detached 7e7e707 | none | 7e7e707 is in #119 |
| sidequest-real-ui-audit | `codex/real-ui-audit` 98dff53 (pushed) | `app/scripts/test-disposable-supabase.mjs`, `app/scripts/verify-database-catalog.mjs`, `docs/UI_REAL_STACK_AUDIT_2026-11-29.md` | Same Someday fix landed as 7e7e707. The two scripts exist in #119 **with different content**; the audit doc is not in #119 |
| sidequest-ui-audit | `codex/ui-functionality-audit` 7ffcc78 (**not on GitHub**) | `app/scripts/test-disposable-supabase.mjs`, `app/scripts/verify-database-catalog.mjs`, `docs/UI_FUNCTIONALITY_AUDIT_2026-11-29.md` | Branch and doc not in #119 |

Copies (with timestamps kept) are in `~/Desktop/SideQuest-codex-handoff-20261129/` on Cyn's Mac. SHA-256 of
the scripts: real-ui-audit `42ab67f7…` / `118f1776…`, ui-audit `323616b8…` / `2f6bdfcb…`; #119's versions differ.
The real-stack audit's open item: group invitation acceptance failed against a pending-invitation region missing
from master (reconcile with PR #116).

## 6. Hosted and database facts (read on Nov 29)

- **Render: not verified.** Render dashboard is signed out in Cyn's Chrome. `render.yaml` names service
  `sidequest-csci187-preview` on branch `integration/extra-credit-release-evidence-20261123`, auto-deploy off.
  `sidequest-csci187-preview.onrender.com` answers "Not Found"; `sidequest.onrender.com` (named in docs) stayed on
  Render's "Service waking up" page for >10 minutes. Deployed commit, env flags and logs are unknown.
- **Supabase project `dhqfxkybsbrmxsbifnaq`** (read with SQL in the dashboard):
  - Tables: `events` (base 9 columns only: no `tags`, `tags_by`, `attend`, access columns), `profiles`,
    `my_plans`, `someday_ideas`, `busy_times`. Function `sidequest_under_limit`. No triggers. No group, open-invite,
    Google-connection or calendar-refresh tables.
  - So applied: create_events, the three posting-rule migrations, the accounts/personal-tables proposal.
    Not applied: `20261125020000_event_tags.sql` (a real migration), and every other proposal.
  - Policies: events insert (anon, authenticated) + select; personal tables own-row only.
  - Auth: Email provider on, all others off; **Site URL is `http://localhost:3000`, no redirect URLs**.
    About 10 auth users (not inspected further).
  - Rows: events 3 (Cyn's own test posts "noi", "its me", "Art workshop"); personal tables 0 rows.
- Cyn's localhost server (`.env.local`): accounts on, email sign-in on, sign-up on (scu.edu), groups off,
  designed look on. `/api/ai/status` → `{"available":false}`; `/api/google/status` → calendar, routes, places all
  disabled. So AI and Google cannot be tested until their keys are set on a server.

## 7. Real flows run on the shared database (via localhost)

Posted two `[TEST Claude 11-29]` events through the UI (POST 201), confirmed both rows by SQL with exact fields,
saw both from an independent client (curl on the Mac), planned one, reloaded (plan kept, shown in the week),
removed the plan (Undo offered), confirmed the event still served (`GET /api/events?id=` 200). Then deleted both
by exact id in SQL and confirmed 0 test rows left and Cyn's 3 events untouched. Ledger:
`docs/TEST_RECORD_LEDGER_2026-11-29.md`.

Not run (blocked): signed-in account flows (needs a real scu.edu inbox for the email code), Groups (flag off),
Google Calendar and AI (no keys), hosted WSS (no hosted app).

## 8. Campus sources

See `docs/CAMPUS_EVENT_SOURCES_2026-11-29.md`. Short version: LiveWhale stays; add SIDEARM athletics ICS; Qlusion
is dead (domain parked, SCU pages 404).
