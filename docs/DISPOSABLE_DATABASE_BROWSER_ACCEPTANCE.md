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
