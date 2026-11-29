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

The test-only pending-post prototype demonstrates same-operation recovery after recreating the storage adapter, changed-payload refusal, and failure when storage is unavailable. It is not integrated into the application and does not solve atomic multi-tab access, client-data retention, database idempotency or server concurrency. It must not be represented as a retry fix.
