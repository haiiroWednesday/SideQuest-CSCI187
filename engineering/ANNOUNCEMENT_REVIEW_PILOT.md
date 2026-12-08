# Announcement review pilot (December 7, 2026)

This is the first executable boundary for organizer-authorized announcement delivery, following the proposal in PR #298. It deliberately consumes **redacted structured public-event blocks**, not raw email, and does not deploy an inbox or web endpoint. A real gateway must independently verify publisher identity and permission, redact MIME and attachments, and sign the resulting envelope. The signature does not prove the original sender. No secrets, personal inbox access, mailing list membership changes, or database writes.

## Contract

`createAnnouncementReview({sources, secret, clock})` returns a synchronous review function accepting the exact JSON string and a `sha256=<hex>` HMAC. Sources are trusted operator configuration with explicit reuse approval and exact public origins. The signed envelope has version, sourceId, deliveryId, issuedAt and blocks. Every block has nine exact lines: Event, Organizer, Location, Starts, Ends, Audience, Status, Event ID, Public URL. Unknown clock values use unknown, which stays held; explicit UTC/offset clocks use the existing normalizer. Reject extra lines, private markers, email addresses, unapproved URLs and query tokens. The limited grammar is intentionally conservative and is not an automatic extractor of arbitrary newsletters.

Repeated gateway delivery is idempotent within a five-minute in-memory window. Independent forwards produce stable evidence fingerprints for downstream deduplication, not canonical event IDs. No delivery ID or raw message appears in returned records. Existing normalizeOrganizerExport maintains same-origin evidence and date validation; all records remain held for authority, identity and duplicate review. No automatic publication even for a valid signature. The existing reviewedSyncPlan and prepareReviewedPublication remain separate; only an independent reviewer can approve identity, source reuse, audience and duplicate resolution. No database changes.

## Remaining production work

1. Establish a dedicated project mailbox with authorized publisher delivery, starting with ASG/CSI, Graduate Engineering, ACM and other club newsletters. Students may voluntarily forward specific public announcements. No broad personal mailbox authorization.
2. Choose inbound transport and implement actual provider-specific authentication, replay protection, MIME/attachment validation, redaction, short retention and durable private deduplication. Do not send private mail to an LLM. Add deterministic structured extraction plus optional evidence-bound AI; reject prompt injection, personalized invitations and uncertain audience. The current pilot assumes the gateway already removed private context; the narrow marker checks are defense in depth, not a privacy classifier.
3. Compare a real, authorized set of newsletter announcements to the public organizer records and quantify missed events, duplicates and false positives. Verify correction/cancellation, timestamps, source eligibility, existing same-day and assumed-end policies, source freshness and realtime notices. Preserve catalog IDs and personal scheduling; no migration without ingestion-owner review.
4. Add a private review queue with access control, retention and deletion. The existing catalog remains the only consumer-facing boundary; no new React feed or mailbox-specific recommendation path.

Run `node --test app/scripts/campus-intake/announcementReview.test.mjs`. Synthetic tests only; no real mail has been received. Existing campus intake CI also runs the tests.

## Public link enrichment

Public event pages can supply JSON-LD Event evidence when an approved newsletter lacks time or venue. The new adapter parses schema.org Event objects from explicitly approved Luma, LiveWhale and Eventbrite event URLs. It rejects unrelated graph objects, floating dates and private query tokens, preserves cancellations and unknown audience, and returns held normalized candidates. A Devpost submission deadline is not an event time. No automatic link fetch from mail, no inferred identity approval, no publication. The separate live audit probes three fixed historical organizer pages and logs only review fields and retrieval status. Zero structured rows is a valid audit outcome, not proof of working extraction. See PR #298 for public archive discovery.
