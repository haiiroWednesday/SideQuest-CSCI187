# Disposable database-backed browser acceptance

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
