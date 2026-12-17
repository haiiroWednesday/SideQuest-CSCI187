# Announcement review pilot (December 7, 2026)

See [December 14 acceptance and publication conditions](INTAKE_ACCEPTANCE_2026-12-14.md) for the live checks, original session sources and remaining deployment gates.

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

## Comparing announcements with the catalog

`app/scripts/review-club-announcements.mjs` reads a current `GET /api/events` JSON export and either the public ACM-W collection snapshot or an approved, signed announcement delivery. It emits a review report on stdout. Exact start and room are used to suggest possible matches. Changed titles or newly published end times are flagged, multiple same-slot listings are ambiguous, and cancellations and untimed cards are held separately. Existing event IDs are carried as suggestions only.

```sh
node app/scripts/review-club-announcements.mjs --catalog events.json --snapshot independent-events.json
node app/scripts/review-club-announcements.mjs --catalog events.json --gateway delivery.json --sources approved-sources.json
```

The signed delivery file contains `envelope` (the exact signed JSON string) and `signature`, or an array of these objects for one review batch. Supply the key in `SIDEQUEST_ANNOUNCEMENT_GATEWAY_KEY`. Keep delivery files outside the repository. The command emits the event facts and candidate IDs, with no raw message or delivery ID. The mail gateway still handles durable replay prevention across runs.

## Confirmations, corrections, and freshness

Identical timed announcements from the same source collapse into one review item with all public evidence URLs. Several reminders from one publisher supply context for a single announcement. A changed time, room, or cancellation for the same provider occurrence is flagged for review and includes any candidates found at the old slot. Corrections and cancellations appear before routine matches.

The report shows when the archive was checked and distinguishes an unavailable read from a successful empty one. An unavailable source supplies no evidence of cancellation. A timestamp shows when the source was checked, which can differ from when the organizer confirmed an event.

The scheduled independent workflow can emit the public archive comparison alongside its collection receipt when `SIDEQUEST_ANNOUNCEMENT_CATALOG_URL` is set to an approved HTTPS Discover `/api/events` URL. The runner reads the catalog and the same origin’s /api/catalog/availability. An unavailable source in Discover blocks the comparison. Failures among independent feeds remain visible in sourceHealth, including feeds outside the comparison. A failed catalog read leaves the original intake result available without a misleading comparison report. Mailbox provisioning and provider delivery remain separate.

## Tests for independent sources

Use different checks for different failures. [CalEvents' source contracts](https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/87062f0/scripts/lib/sourceContracts.mjs) check live endpoint behavior independently of the main pipeline. [Scrapy contracts](https://docs.scrapy.org/en/latest/topics/contracts.html) similarly exercise explicit extraction expectations on sample URLs. [BroncosGo](https://scholarcommons.scu.edu/cseng_senior/352/) pairs extraction with human verification, which remains useful for uncertain event identity and audience.

| Check | What it catches |
| --- | --- |
| Offline parser and signed-delivery tests | Broken date handling, missing starts, changed signatures, and ambiguous slots |
| Repeat and reorder invariant | Duplicate reminders or input order changing the catalog match count or candidate IDs |
| Live public source contracts | RSS layout drift, Localist pagination or occurrence identity changes, and unreadable club iCalendar feeds |
| Known event replay | A recognized source returning different timing, room, or comparison results for the same archived event |
| Fixed-window catalog comparison | A second feed that adds no new eligible events after reconciliation |

Run the first checks via `node --test app/scripts/campus-intake/*.test.mjs`. Run the live contracts with `SIDEQUEST_LIVE_INDEPENDENT_CONTRACTS=1 node --test app/scripts/campus-intake/independentContracts.live.test.mjs` or the workflow's manual `verify_sources` input. The live job has no publication step. A valid empty feed can pass. ACM-W reports total cards, skipped cards, historical cards and current candidates so a loss of parser coverage can be investigated even when the endpoint returns HTTP 200.

## Public event pages

Public event pages can supply JSON-LD Event evidence when an approved newsletter lacks time or venue. The new adapter parses schema.org Event objects from explicitly approved Luma, LiveWhale and Eventbrite event URLs. It rejects unrelated graph objects, floating dates and private query tokens, preserves cancellations and unknown audience, and returns held normalized candidates. A Devpost submission deadline is not an event time. No automatic link fetch from mail, no inferred identity approval, no publication. The separate live audit probes three fixed historical organizer pages and logs only review fields and retrieval status. Zero structured rows is a valid audit outcome, not proof of working extraction. See PR #298 for public archive discovery.

## Inclusive Excellence monthly newsletter

Set an entry in SIDEQUEST_INDEPENDENT_FEEDS to `"scu-inclusive-newsletter":{"approved":true}` to include the current and previous campus months. Feed the resulting snapshot to review-club-announcements.mjs as for ACM-W. A missing issue gives a partial receipt. Two unreadable issues give a failed receipt. The collector reads only public SCU pages and requires no mailbox credentials.

The [November issue](https://www.scu.edu/email/inclusive-excellence-division/november-2026-newsletter/) yielded five historical MCC listings from the dated list format. The [December issue](https://www.scu.edu/email/inclusive-excellence-division/december-2026-newsletter/) yielded a LEAD Symposium notice for February 24, 2027, 4 to 8 pm Pacific. The 285-row staging response had no matching title or start on that date. The announcement lacks a room and stays in schedule review. No canonical ID or organizer is inferred from a newsletter. Counts cover supported list formats only. Prose, image-only flyers and older issues can contain additional events.

The [Engineering directory](https://www.scu.edu/engineering/beyond-the-classroom/student-organizations/) linked 25 profiles during this check. [AI Collaborate](https://linktr.ee/aicollaborate) points to [a term page](https://www.scuaic.com/winter-2026-events) with no dated listings. The [Maker Club](https://www.scu.edu/engineering/beyond-the-classroom/student-organizations/maker-club/) and [Bronco Robotics](https://www.scu.edu/engineering/beyond-the-classroom/student-organizations/bronco-robotics/) profiles provided no dedicated public schedule in their links. The existing server reader for IEEE vTools filters campus meetings across sections. That reader does not establish coverage of every student chapter meeting.

Local integration check against master 5fdae01 passed 1,806 application tests with 9 skipped. The live SJSU request hit its 12-second deadline on the first run. A separate full run passed all five live contracts. A passing rerun does not guarantee upstream availability.

## Arts and Club Sports public sources

A read-only comparison on December 13 Pacific time used the same 285-row staging response for all four sources. No private messages or subscription tokens are inputs to these readers.

| Public evidence | Upcoming rows | Review outcome |
| --- | ---: | --- |
| [Center for the Arts and Humanities RSS](https://us6.campaign-archive.com/feed?u=ebea52bf09292745c0b4b713c&id=81ffaaa43c) | 4 | Two Nnedi Okorafor sessions on February 24 had no catalog match. Student Coffeehouse and Brown Bag looked like existing events. |
| [December Club Sports News](https://www.scu.edu/email/recreation/club-sports---emails/december-club-sports-news/) | 1 | The January 31 Shotokan and MCC workshop had no match. |
| Inclusive Excellence | 1 | LEAD Symposium lacked a venue. |
| ACM-W | 0 | No future eligible cards in the ten most recent issues. |

The arts reader separates sessions under a shared heading, checks the weekday against the date and requires a complete clock range. The public [issue](https://mailchi.mp/694c03d0ad46/cah-april-newsletter-day-of-giving-fellowships-and-prizes-and-other-exciting-events-11032932) identifies a noon session at de Saisset and another at 4 pm in the St. Clare Room. Neither session should inherit the other's room or collapse into the LEAD event at the same time.

The sports reader checks three calendar months. It uses year-labelled archive links and confirmed SCU page IDs for November and December 2026, which had no links on the [index](https://www.scu.edu/recreation/clubsports/club-sports-newsletters/) at discovery. Later unindexed pages need independent verification. The reader handles schedule cards and a narrow workshop announcement format. Untimed home openers and away games stay out. The [APB link page](https://linktr.ee/SCU_APB) offered a calendar, but its anonymous ICS export returned HTTP 404.

For local reproduction, use a public catalog array from GET /api/events and run these commands from the repository root.

```sh
SIDEQUEST_INDEPENDENT_FEEDS='{"scu-cah-archive":{"approved":true},"scu-club-sports-newsletter":{"approved":true},"scu-inclusive-newsletter":{"approved":true},"scu-acmw-archive":{"approved":true}}' \
  node app/scripts/refresh-independent-events.mjs --approved-read --output /tmp/independent-events.json
node app/scripts/review-club-announcements.mjs --snapshot /tmp/independent-events.json --catalog /tmp/catalog.json
```

When exact room strings differ, a matching date and complete interval plus at least two common title words and two shared place words can suggest an existing listing for review. Reviewers see both names and both locations. Such matches cannot change an ID, establish venue equivalence or publish an event. The number of unmatched slots measures leads in one snapshot, not confirmed additions.

## Individual Luma notices

For the optional `scu-luma` source, configure only reviewed public SCU event slugs. For example, `{"scu-luma":{"approved":true,"slugs":["6puczb8w","n8n-j2jq","akrlpsha"]}}` rechecks three historical pages. No mailbox is connected. A maximum of twelve entries bounds traffic. Repeated slugs are fetched once. A failure index points to the first position of that slug in the configuration, starting at zero.

The [original Buildathon page](https://luma.com/6puczb8w) still described a scheduled event in structured metadata while the headline explicitly directed readers to another page. The [replacement](https://luma.com/n8n-j2jq) has a distinct identifier and a different venue description. A replay as of November 10 flags the original for correction and keeps the replacement and [robotics workshop](https://luma.com/akrlpsha) separate. The reader never follows embedded instructions or subscribes to an individual's calendar. Historical pages are omitted from current reports.

The [Leavey directory](https://www.scu.edu/business/undergraduates/beyond-the-classroom/student-organizations/) also led to the [Microfinance archive](https://us21.campaign-archive.com/home/?u=1b56d1d2e37419ef7b4b1c955&id=1298790c6f) and [Investment Fund feed](https://us5.campaign-archive.com/feed?u=db7ff9c149f78d6e0faf65a7a&id=13989d600f). The newest issue dates were April 2025 and May 2026 respectively. The RSS channel timestamps were current. Check actual item dates before treating either archive as fresh.
