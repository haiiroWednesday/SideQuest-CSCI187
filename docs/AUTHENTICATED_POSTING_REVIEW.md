# Verified event posting: coordinated review

This proposal changes the M2 anonymous-posting behavior. Guests still browse; an authorized verified SCU account is required to create a shared event. Daven's #124 supplies the independent database policy. This branch deliberately does not apply or duplicate that SQL.

## Activation order
1. Confirm hosted read access and authorized staging project, approved active-session SQL, test identities and email delivery/redirect configuration.
2. Independently review this app branch and #124, including whether SCU subdomains should be allowed and whether event ownership is in scope. Exercise the combined changes in a disposable stack with real Auth tokens and PostgREST.
3. Deploy reviewed server/client together with SIDEQUEST_POST_AUTH_REQUIRED=true, SIDEQUEST_AUTH_EMAIL_ENABLED=true, SIDEQUEST_ACCOUNTS_ENABLED=true, SIDEQUEST_PUBLIC_GROUP_LOGIN=true, SIDEQUEST_AUTH_ALLOW_SIGNUP=false. Keep public signup off. Coordinate the #124 SQL restriction with Daven before opening guest access: while old INSERT permission remains, the direct database API still permits anonymous inserts. A read-only maintenance interval may be needed to avoid either bypass or temporary posting failure.
4. Verify guests can read but cannot post via UI, Node API or direct PostgREST; an authorized SCU student can post once and another browser sees it; revoked/outside/unconfirmed/expired tokens fail at both boundaries. The existing rate limiter and validation remain. Shared editing remains disabled. Ownership (created_by), retry idempotency and migration rollback are separate work.
5. Record exact deployed SHA and observed outcomes. Do not enable on hosted data based only on mocked tests.

The existing session is held in tab memory. Public reads keep using the publishable key; only verified POST writes carry the user's bearer token. A failed verification or missing auth gateway cannot fall back to an anonymous insert. The visible login gate is a convenience, not a security boundary. Real hosted email and authenticated writes are not established by this branch.

## Staging record, December 1, 2026

Turned on in sidequest-staging (Supabase project `vhrlnlgmkvolzhcqyrsa`) after Daven gave the team admin access. Order, with what was observed at each step:

1. Render staging set `SIDEQUEST_POST_AUTH_REQUIRED=true` and redeployed master at `1cc8ddb` (deploy finished 1:16 PM PT).
   `GET /api/catalog` returned `{"shared":true,"postingRequiresSignIn":true}`. An anonymous `POST /api/events` returned 401, "Sign in with your SCU account to post an event." The Post tab shows the SCU sign-in screen.
2. #124's SQL was dry-run inside a block that ends with an exception, so Postgres rolled it back. With claims built from the newest active SCU session, a signed-in insert was allowed. As `anon`, the insert was refused with "permission denied for table events".
3. #124's SQL was applied as written. A read-only check afterward showed `Anyone may read posted events` (SELECT, anon and authenticated), `Anyone may submit a valid event` (INSERT, authenticated only), `events_insert_active_scu_session` (restrictive INSERT, authenticated), and zero INSERT column grants for `anon`. `GET /api/events` still returned all 184 events.

Still open: one real signed-in post through the hosted UI, seen from a second browser, as step 4 asks. Sign-in emails send the default link. A typed 6-digit code needs `{{ .Token }}` in the Magic link template, and Supabase only allows template edits once custom SMTP is configured.

Rollback is in the header of `supabase/proposals/20261130010000_events_require_scu_signin_REVIEW_ONLY.sql`, then set `SIDEQUEST_POST_AUTH_REQUIRED=false` on Render.

### Later the same day: owner edit and delete

`supabase/proposals/20261130000000_event_owner_edit_delete_REVIEW_ONLY.sql` was applied to sidequest-staging. It first ran as a single rolled-back statement, using claims from the newest active SCU session. In that run a signed-in post succeeded and `sidequest_my_event_ids()` listed it. Editing it changed 1 row and deleting it removed 1 row. Editing another event changed 0 rows. As `anon`, titles, `attend` and `tags` were readable and `posted_by` was refused. After the real apply, `posted_by` exists, `anon` has no SELECT on it, and `sidequest_my_event_ids` exists. `GET /api/events` returns 182 events, and a guest's `GET /api/events/mine` returns 401.

Still open: one real edit and delete through the hosted UI by the account that posted.
