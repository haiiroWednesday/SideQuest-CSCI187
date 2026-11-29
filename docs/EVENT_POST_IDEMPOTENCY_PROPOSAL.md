# Event post retry protection — review proposal

**Status: design for Daven and release-owner review; not implemented or approved.** A disposable Supabase test on PR #112 reproduced two event IDs after a successful insert's response was lost and the same logical post was retried. Content-based deduplication is unsafe: two deliberately separate events can have identical fields.

## Proposed contract

- A cryptographically random UUID identifies one deliberate submission. Generate it before the first network attempt and retain it, together with the exact normalized draft, until the outcome is known. An exact retry sends the same UUID and draft. A deliberate new post uses a new UUID even when every event field is identical.
- Persist the pending operation on the device **before** sending. A reload, tab navigation or server restart must not invent a new ID for an uncertain operation. If durable client storage is unavailable, do not pretend that retry is protected; provide an honest recovery path. Minimize stored data and specify when it is removed.
- If a user edits an uncertain submission, do not silently reuse its ID for different fields or silently create a new ID. Explain the unresolved outcome and let them reconcile the original post before making a new submission. This interaction needs Cynthia's design review.
- Use a same-origin request header with a strictly validated UUID; it is metadata, not an Event field or public event identity. The Node server remains the only component holding Supabase keys. Preserve existing validation, origin checks, rate limits and fail-closed schema probing.
- A database uniqueness constraint, not process memory, decides which request wins across simultaneous requests, restarts and multiple Node instances. Store a canonical fingerprint of the complete validated, normalized write payload together with the operation ID and the resulting event ID in the **same transaction** as event creation. A matching retry returns the original event; a different fingerprint returns a conflict without changing either record. The operation ID must not be treated as authentication or as an authorization to edit.
- The database implementation must preserve all current event checks, RLS and grants. An RPC using elevated privileges must not bypass the existing policy; choose and review its privilege model explicitly. Schema drift and PostgREST cache failures must fail closed before a partial write. No key, fingerprint or private request metadata should leak through public event responses.
- Retain an operation tombstone for at least the entire permitted retry period. An expired identity must be explicitly rejected rather than silently treated as new. If tombstones are ever removed, an old retry cannot safely be distinguished from a new operation with that UUID; retention and cleanup therefore require a reviewed policy. Rate limits and storage abuse need explicit bounds.

## Required acceptance tests before activation

1. A proxy forwards the first request, discards its successful response, and independent SQL confirms one event. Retry after application restart and through a second app process: same event ID and exactly one row.
2. Concurrent same-ID/same-payload requests from independent clients produce one event and the same result. Concurrent same-ID/different-payload requests produce one winner and a conflict; neither payload is silently substituted.
3. Two different IDs with byte-for-byte equivalent valid event fields create two distinct events. An expired ID is rejected and creates nothing.
4. Test transaction rollback on invalid payload, rejected RLS, database failure before commit, and lost connection around commit. A retry must not create an orphan operation or a duplicate.
5. Test reload and retry with the original pending ID, unavailable client storage, changed draft after an uncertain outcome, successful cleanup, and separate deliberate submissions. Verify no database key or private metadata reaches browser bundles.
6. Exercise all optional event fields, missing optional columns, concurrent schema changes, source-provenance restrictions and exact boundary validation. Existing direct anonymous INSERT paths and old clients must not silently bypass the guarantee once it is advertised.
7. Apply the review-only migration to disposable PostgreSQL/Supabase, inspect independent rows and permissions, and exercise actual PostgREST and multiple app instances. Test deployment ordering, rollback and mixed-version behavior. Do not apply it to the shared project or enable production flags before Daven and the team approve the schema and security changes.

## Decisions required

Daven and Agent 1: choose the database transaction and privilege model, operation retention/expiry and storage-abuse limits, canonicalization/versioning, and deployment order for older clients. Cynthia: approve the recovery flow for an edited or abandoned uncertain draft. The proposal does not authorize or claim a migration, API change, UI change, or hosted release.

The test-only pending-post prototype retains distinct retry and edit capabilities and the exact serialized payload across store instances. It requires an origin-wide exclusive lock, includes a Web Locks adapter that refuses unsupported browsers, and tests concurrent matching/conflicting stores with a deterministic lock double, stale completion, failed storage cleanup and legacy records. Actual multi-tab browser acceptance, raw-capability storage and XSS risk, canonicalization, retention and recovery UI still need review. There is no production wiring or implemented retry guarantee.


## Disposable database transaction proof (review-only)

The new `supabase/tests/event_post_atomic_fixture.sql` is automatically discovered by the existing isolated SQL runner. It creates a private fixture schema, uses the real events table inside a rolled-back transaction, and gives no client role permission. It tests stable retries, canonical whitespace, separate deliberate submissions with identical fields, rejection of changed payload or capability, rollback when the ownership binding fails, rejection of optional metadata the prototype cannot preserve, non-claimability of existing events, deletion tombstones and client-role denial. It stores distinct retry and edit digests; a public operation UUID is not proof of possession.

The fixture implements a transaction-scoped per-operation advisory lock and a uniqueness backstop. The sequential fixture is supplemented by `supabase/tests/event_post_atomic_concurrency.sh`, run in a separate disposable clone by the SQL runner. Two independent connections attempt matching and conflicting submissions, checking returned IDs, winning payload and exact row counts. Lost HTTP response, application restarts, production RLS integration and browser persistence still need independent acceptance. It is deliberately owner-invoked and does not test a production RPC privilege model. The canonical payload is stored as JSONB only for this proof; a versioned fingerprint, digest derivation/transport, retention, old-client behavior and all optional fields need review. There is no cleanup policy in this proof, so a deleted event retains its operation tombstone. No shared editing or retry guarantee is enabled. The tested release candidate #121 is unchanged.

Do not apply the fixture to hosted data. Do not promote the owner-only function to a public RPC. Daven must approve a production transaction/grants design before any application wiring.
