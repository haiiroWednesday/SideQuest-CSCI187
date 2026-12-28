# Public intake acceptance, December 14, 2026

**Decision: keep publication off.** Fourteen public notices became ten review items. Three had a time and place with no Discover match, five lacked a verified room, and two had plausible existing IDs. All ten stayed held. No newsletter lead filled December 14–20.

## Seven sessions checked against the publishers

Times are Pacific in 2027. A shared minute is insufficient evidence of a duplicate.

| Session | Published time and place | Decision |
| --- | --- | --- |
| Shotokan Karate and Multicultural Center self-defense workshop, Jan 31 | 11:30 am to 2 pm, Malley courts | [Club Sports News](https://www.scu.edu/email/recreation/club-sports---emails/december-club-sports-news/) welcomes all experience levels and asks for signup. The members' social is a separate December event. Confirm student access, signup conditions and a stable workshop ID. |
| Nnedi Okorafor meet and greet, Feb 24 | Noon to 12:45 pm, de Saisset Museum auditorium | The museum auditorium is more specific than the newsletter venue. Noon Mass and Music@Noon are unrelated. |
| Okorafor conversation and signing, Feb 24 | 4 to 5:30 pm, St. Clare Room, Learning Commons | Keep separate from the museum session and the simultaneous LEAD Symposium. LEAD still needs a venue. |
| QPR, Jan 12 | 2:30 to 4 pm in both issues | Earlier flyer evidence gives 4:30 pm. Resolve the end and room. |
| Mental Health First Aid, Jan 29 | 9 am to 5 pm | Both issues supply the morning start. Verify room, registration and prior coursework. |
| QPR, Feb 11 | 1 to 3 pm | Room missing. |
| QPR, Feb 24 | 9 to 10:30 am in both issues | Earlier flyer evidence gives 11 am. Resolve the end and room. Coffee and Donuts shares the start only. |

The [CAH issue](https://mailchi.mp/694c03d0ad46/cah-april-newsletter-day-of-giving-fellowships-and-prizes-and-other-exciting-events-11032932), [Arts & Sciences JSON](https://events.scu.edu/live/json/v2/events/id/534797/response_fields/location,group_title,status,description,cost,event_types) and [SCU flyer](https://events.scu.edu/live/image/gid/10/width/900/11220_3_Final_Nnedi_Okorafor_Flyer.png) agree on both intervals. The HTML detail request returned 403 here. The central feed, department feed and individual JSON all carried ID 534797, marked all-day with no structured location or end. Its text permits walk-ins and the parent lists public access. Midnight is a placeholder. The parent has no separate session IDs. Ask the publisher to split the listing into timed occurrences or approve a stable child mapping with the catalog owner. Never reuse the parent twice or mint IDs from the clocks. The reviewed writer rejects LiveWhale ownership and the CAH campaign link also differs from the registered RSS origin.

[November](https://www.scu.edu/email/bewell/fall-2026/november-2026/) and [December](https://www.scu.edu/email/bewell/fall-2026/december-2026/) agree on all four training ranges. The [QPR page](https://www.scu.edu/qpr/) says dates are TBD. The [MHFA page](https://www.scu.edu/mhfa/) describes preparation. Both linked registration forms returned HTTP 401 anonymously. No sign-in attempted. The [earlier flyer discrepancies](QLUSION_AND_FLYER_EVIDENCE.md) remain unresolved. The original training flyer was unavailable for a fresh visual check. Keep both issue links per session. Never substitute an office address or average the ends.

See [the Qlusion import history and APB alternatives](QLUSION_AND_FLYER_EVIDENCE.md#the-spreadsheet-and-the-first-public-event-endpoint) for the remaining source blockers.

## What ran

- [PR intake run on 8cab65f](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/49342613225) ran offline tests and isolated publication. Both collectors and both live jobs were skipped. No scheduled or manual run was found at that SHA.
- Replayed the independent collection and comparison commands locally under Node 22.24.0, using the workflow's production-only install and real anonymous requests. The first receipt reported a failed SJSU read. The failure cause was unavailable. Two subsequent collections received all nine sources. Replaying the first receipt retained all ten leads and labeled SJSU unavailable. A valid empty SJSU page on retry proves no more than that response.
- At 18:17 UTC the six announcement sources returned BeWell 8, CAH 4, Club Sports 1, Inclusive Excellence 1, ACM-W 0 and Luma 0. SJSU and the two iCalendars are tracked separately. SPS returned 62 outside the window. Queer & Qualified returned 74, with 60 outside the window, 12 unverified starts and two series or repeated UIDs. No source failure implies cancellation.
- [Staging](https://sidequest-csci187-rc121-staging.onrender.com/api/events) reported version 2ca0316, 285 distinct events and no unavailable sources. A temporary combination of #311 with merged #315 (d95db93) and draft #316 (03c2f47) used the real HTTP catalog handler, live official and club readers and empty in-memory posts. All 285 rows were unchanged. The only additions were two iSing and two Chanticleer performances with estimated ends, plus Winter Internships Fair with a published end. December 14–20 rose from 11 to 13. Both catalogs produced identical review rows. Brown Bag and Coffeehouse retained their candidate IDs. Authentic Connections already exists under SCU 534883.
- 143 intake tests passed including ten live checks. The combined application passed 1,812 tests with nine skipped, the separate 45/90-day live horizon check, 17 local notice tests, two directory tests and the production build. #316 remains offline. Keep local messages and even its time-only output out of CI.
- Disposable PostgreSQL 17.12 with the repository auth stub passed the revised workflow SQL sequence and a separate run including the documented group and busy-refresh tables. The operator rejected the review-only fixture and disabled writes. Two approved synthetic attempts produced one UUID, one mapping and one ownerless event. Anonymous read, strict Discover matching and the AI selection guard passed. No real event, hosted account, notification or browser delivery was exercised by that fixture.

## Reproduce the independent run

From the root use Node 22 and the workflow's dependency install in a clean checkout. Use an approved public target. Keep the catalog and availability JSON outside artifacts.

```sh
set -eu
tmp=$(mktemp -d)
export SIDEQUEST_INDEPENDENT_FEEDS='{"scu-bewell":{"approved":true},"scu-cah-archive":{"approved":true},"scu-club-sports-newsletter":{"approved":true},"scu-inclusive-newsletter":{"approved":true},"scu-acmw-archive":{"approved":true},"scu-luma":{"approved":true,"slugs":["6puczb8w","n8n-j2jq","akrlpsha"]},"sjsu-concerts-scu":{"approved":true},"scu-sps-calendar":{"approved":true,"transport":"public-ics"},"scu-queer-qualified-calendar":{"approved":true,"transport":"public-ics"}}'
SIDEQUEST_LIVE_INDEPENDENT_CONTRACTS=1 node --test app/scripts/campus-intake/*.test.mjs
status=0
node app/scripts/refresh-independent-events.mjs --approved-read --output "$tmp/receipt.json" || status=$?
origin=https://sidequest-csci187-rc121-staging.onrender.com
curl -fsS --max-time 45 --max-filesize 4000000 "$origin/api/events" -o "$tmp/catalog.json"
curl -fsS --max-time 45 --max-filesize 64000 "$origin/api/catalog/availability" -o "$tmp/health.json"
node app/scripts/review-club-announcements.mjs --catalog "$tmp/catalog.json" --availability "$tmp/health.json" --snapshot "$tmp/receipt.json"
exit "$status"
```

## Conditions for deployment

1. Have the ingestion owner approve the source list, artifact visibility and seven-day retention. Supply the approved JSON in SIDEQUEST_INDEPENDENT_FEEDS and canonical HTTPS /api/events URL in SIDEQUEST_ANNOUNCEMENT_CATALOG_URL. The separate central collector needs SIDEQUEST_CAMPUS_FEED_APPROVED=yes. Only Google API transports need the server-side API key. Use no private ICS tokens or mailbox exports.
2. After integration on the default branch, verify an actual scheduled run at minute 23 every six hours UTC. Inspect collect-independent, both review artifacts, checked times, per-source status and compared flags. Manual collect and verify_sources checks can supplement the schedule. Require HTTP 200 for events and availability, no reported outages, a nonempty valid catalog and the intended release and horizon. Availability and events are separate reads and cached sources can still be stale. Check known sessions and source freshness independently. On incomplete collection preserve healthy evidence, withhold coverage claims and retry failed sources. On a bad catalog keep only the receipt.
3. Obtain a publisher-issued occurrence ID, authorized reuse and canonical same-origin public link. Recheck organizer, room, eligibility, signup, status, Pacific date and explicit same-day interval. Record any corrections and all supporting links privately. No recipient data, registration tokens or inferred ends. A verified organizer export can enter review via app/scripts/review-organizer-export.mjs. Newsletter records, deduplication keys and #316 results cannot serve as publication requests.
4. Reconcile against fresh live listings, stored posts and mappings. A reviewer must resolve possible duplicates and confirm identity. Only an approved publish decision with no mapping and possibleDuplicate=false can yield propose-create in planReviewedSynchronization. The operator does not invoke the planner. No automatic handoff enforces this review. Keep updates and cancellations out of the first-insert path. Preserve IDs and require revision and consent review for changes.
5. Before allowing a source beyond review, require an explicit registry and origin review. The operator blocks verified-public-review-only sources. Preserve the LiveWhale and Qlusion exclusions. Validate the seven core draft fields plus provider, occurrenceId, sourceUrl, checkedAt within seven days and all four attestations using publishReviewed --validate from app. This validates a reviewer file, not publisher authorization. Require a protected reviewer process and an auditable record of approval.
6. Daven must approve schema, permissions, rollback and the restricted operator before any shared write. The review SQL is outside migrations. Direct SQL cannot enforce registry policy. Do not grant the browser, scheduler or public roles write access to the function. Only a separately authorized operator with explicit database configuration and SIDEQUEST_INTAKE_WRITE_APPROVED=yes may use --publish-reviewed. First prove a labeled staging fixture, identity-preserving retry, source attribution, anonymous read, two-browser refresh and reconnect, ordinary posting and safe cleanup. Verify notifications for out-of-process inserts before claiming automatic delivery. Keep live publication disabled until these checks pass.
