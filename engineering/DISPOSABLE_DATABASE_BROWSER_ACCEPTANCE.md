# Disposable database-backed browser acceptance

> **Historical engineering record.** The following notes preserve the earlier milestone or candidate's original scope and results. They are not a current release checklist. See [final release verification](FINAL_RELEASE_VERIFICATION.md) for the completed release's evidence.

This extends the existing real Supabase integration workflow on the private-session security branch. The default application build tests public database reads and authenticated Schedule persistence. A second build enables the production design flag, not the sample-data demo, and repeats public database-backed browser checks.

## Evidence required
- Shared catalog configuration; two overlapping, same-title occurrences with different IDs and verified database rows.
- An invalid missing-end post returns 400 and leaves no row.
- Separate browser contexts at 320 and 1280 pixels display both occurrences and their own descriptions after a real read, including after reload.
- A signed-in browser saves and removes a plan at 320 pixels. Independent database reads verify ownership and that the public event survives.
- Existing real Auth, group permission and revocation tests remain unchanged in scope.

## Isolation
The existing workflow creates a disposable loopback Supabase project, uses generated test keys, and destroys its volumes even on failure. The Node server receives only the publishable key; the harness uses its local privileged key for read-back verification and existing test-user provisioning. No hosted project, seed migration, production flag or real student's data is changed. Fixture records have unique per-run titles; no demo entry point or local catalog seed is loaded.

The workflow is not a hosted staging acceptance test, a real external-source ingestion test, a cross-device personal-session test or proof of all UI layout behavior. Check exact-head CI before claiming success. Team review remains required before integration.

## November 29 extension
Both actual builds must demonstrate a genuine WebSocket handshake and event-change frame, an independent browser updating without navigation, and a database-backed organizer/member/outsider group flow. Group responses currently require their explicit Refresh controls; this is not a claim of private group WebSocket delivery. The quiet build runs independently even if the first suite fails, and the harness labels every mobile interaction before execution. Someday is intentionally excluded from the new acceptance scope. The branch tests the #102 integration baseline, not newer unmerged #88 navigation changes.

The realtime test now requires two simultaneously subscribed independent browser profiles (mobile and desktop) to receive the same event ID without navigation. The quiet run also exercises the signed-in typed busy-time picker, verifies the exact owner/date/time in PostgreSQL, checks the other account cannot see it, and removes the row through the UI. No profile-image or Google Calendar behavior is asserted; those depend on separate branch integration and provider verification.

## Latest design integration candidate
This candidate combines the 17 newer design commits with the previously tested security and database branch. The real browser suite follows the current account panel, code-entry labels, first-run setup and Schedule busy-time editor, and checks provider revocation after panel sign-out. No product flags or database schema have been activated on a hosted service. Google Calendar and separate schema-recovery PRs remain outside this candidate pending owner review and integration.

## Additional backend acceptance

The disposable harness now writes a profile and exercises a Someday idea through edit, deferral, event linking, completion and deletion. It checks the stored owner and fields directly and attempts a cross-account edit. A separate group fixture sends simultaneous authenticated actions at the same revision and requires exactly one success, one conflict and one resulting state change. These checks do not establish retry safety after an interrupted write, hosted deployment behavior, imported-source reconciliation or WebSocket recovery.

On November 29, the quiet UI-only run passed 12 checkpoints locally against disposable Supabase CLI 2.119.0, including these additions. The test build used `SIDEQUEST_PUBLIC_QUIET=true SIDEQUEST_PUBLIC_GROUP_LOGIN=true`; the harness was run with `--expect-quiet --ui-only`. This result is for commit `70f6f23`, not the separate schema-recovery branch. The full run's natural-expiry checks were not repeated for this change.

The subsequent quiet run passed 13 checkpoints after adding a real-socket reconnection case. One browser is taken offline and its actual catalog socket is explicitly closed; a second connected browser receives the frame for a database-backed post. After going online, the first browser completes a new WebSocket handshake and renders the missed event without navigation. This verifies reconnect reconciliation for the public catalog on one server. It does not establish private group realtime, multi-server delivery, ordering or duplicate suppression.

On November 29, a further quiet run passed 14 checkpoints, including three concurrent public writes with distinct IDs, observed frames and rendered cards in both connected browsers, and independent database reads. This does not deliberately reorder or duplicate notifications.

### Lost-response diagnostic: confirmed defect

Run the disposable harness with `--diagnose-lost-post` using the same local-only setup. A loopback proxy forwards an event POST, drains its successful 201 response, and closes the client connection without forwarding the response. A privileged fixture read verifies the first row. Retrying the identical body through the application then produced a second row with a different ID. This was reproduced on `0316a5e` against local PostgreSQL/PostgREST; no hosted database was used. The diagnostic deliberately reports the existing defect, not a passing retry-safety guarantee.

A candidate fix requires an opaque client-generated operation ID that is retained for retries and is different for intentionally separate submissions. The database must atomically associate the operation ID and a canonical payload fingerprint with the created event, return the original result for matching retries, and reject reuse with different payloads. Retention/expiry and cleanup must be explicitly defined; deleting an identity too soon makes an old retry duplicate again. Concurrency, uncertain commits, access grants and migration rollout need Daven and release-owner review. No schema or API change is proposed as approved by this diagnostic.

### Schema recovery against real PostgREST

On November 29, the built server at `45665568ee421e7ca0d18745cfa03c6769408117` was tested against a separate loopback Supabase CLI 2.119.0 project. Its events table had the tracked base and tags migrations but lacked the review-only attendance column. A drop-in POST returned 503 and an independent database read found no row. After applying `supabase/proposals/20261126000000_event_attend_REVIEW_ONLY.sql` **only to the disposable database** and notifying PostgREST to reload its cache, the same running server accepted a drop-in event and two concurrent drop-in events; all three database rows retained `attend = 'dropin'`. Revoking anonymous/authenticated SELECT caused the probe and write to fail closed with no row; restoring the grant allowed a subsequent correct write without restarting the server.

An intermediate observation matters: immediately after ALTER TABLE, a SELECT of the new column succeeded while PostgREST's insert schema cache still rejected it with PGRST204; the app returned 503. Waiting until PostgREST's OpenAPI schema advertised the column allowed the next post to succeed. This is a local recovery test, not proof that a hosted migration is approved or deployed. The one-off diagnostic was tied to the exact temporary container and is not a reusable CI test.

## Combined release follow-up
The five follow-up commits from #112 are reconciled with candidate 7e7e707, retaining the current design selectors, first-run dismissal, signed-in flows, Calendar database checks and sign-out verification. Prior reported results above apply to their own revisions; this combined version requires new exact-head CI. The lost-response diagnostic remains opt-in and deliberately documents a known failure, not a passing idempotency test. No production code or hosted configuration changes are included.
