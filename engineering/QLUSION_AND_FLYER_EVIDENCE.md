# How Qlusion populated its calendar and what SideQuest can verify

See the [December 15 live acceptance update](INTAKE_ACCEPTANCE_2026-12-15.md) for revised evidence and unresolved conflicts.

Checked December 14, 2026. These are leads for source discovery. No archived club meeting is eligible for publication.

## Where the meetings came from

The [original project](https://github.com/v3ceban/qlusion/blob/fe5f66e35adff5809ee3e14c057371405c4c56aa/README.md) directs developers to the Qlusion organization. In the public website revision examined here,

* The [setup instructions](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/README.md#L147-L157) specify a project Drive JSON file and images. The [seed script](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/prisma/seed.js) imports club meetings with category, weekday, clock text and location through Prisma. The public files do not establish how contributors gathered the original JSON.
* The [new event page](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/app/my_events/new/page.jsx) checks for administrator or club administrator roles. The [form](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/components/EventCRUD/EventForm.jsx) supports subsequent edits.
* The [page](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/app/page.jsx) queries ClubEvent. The [client](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/components/HomePage.jsx) filters by weekday and embeds a separate directory. The [calendar generator](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/lib/calendar.js) turns stored meetings into outgoing weekly series through December 31. I found no incoming SCU or Instagram collector in this path. The deployed revision is unknown.

## What survives

The live domain returned 503 during this check. Compare the public homepage captures from [July 2025](https://web.archive.org/web/20250714041308/https://www.qlusion.com/), [October 2025](https://web.archive.org/web/20251013062505/https://www.qlusion.com/), [January 2026](https://web.archive.org/web/20260115150654/https://www.qlusion.com/) and [August 2026](https://web.archive.org/web/20260810172247/https://www.qlusion.com/). Project the embedded meeting objects onto name, location, day and time and compare sorted tuples. All four contained the same 47 rows, eight with blank venues. ACM listed Tuesday at 5:45 without a meridiem or room. Repeating it would fabricate dates.

The [embedded directory](https://airtable.com/embed/appe9g0nayQGaEwk3/shr0cCfcwDyg7lRur?viewControls=on) still worked. It linked [ACM](https://scuacm.com/) and public profiles for [African Student Association](https://instagram.com/asa_scu), [Ballet Folklorico](https://www.instagram.com/balletfolkloricodescu/) and [APSU](https://www.instagram.com/scu.apsu/). Use those links to find dated organizer notices. Keep invite links and personal information out of the catalog. Only 19 meeting names matched the 162 distinct [CSI directory](https://www.scu.edu/csi/organizations/directory/) names exactly after decoding. Aliases and subgroups require manual comparison.

## Finding announcements hidden in images

Ten fall undergraduate digests contained 388 image references with empty alternative text. Restricting the sample to large public newsletter images yielded 108 distinct URLs and 106 OCR text outputs. This was a local investigation. No inbox, OCR or registration access runs in the collector. Duplicate flyers can have different URLs, so compare image hashes before transcribing. Compare Tesseract page segmentation modes 6 and 11 and verify every clock against public text. One morning time was misread as a word.

The [QPR page](https://www.scu.edu/qpr/) directed readers to newsletters. The [November](https://www.scu.edu/email/bewell/fall-2026/november-2026/) and [December](https://www.scu.edu/email/bewell/fall-2026/december-2026/) public issues agree on four 2027 sessions. Neither supplies rooms. Anonymous registration form reads returned 401. No matching start was present in the staging export examined.

| Training | Pacific time in both issues | Flyer discrepancy |
| --- | --- | --- |
| QPR, Jan 12 | 2:30 to 4 pm | Flyer ends at 4:30 pm |
| Mental Health First Aid, Jan 29 | 9 am to 5 pm | OCR could not verify start |
| QPR, Feb 11 | 1 to 3 pm | None observed |
| QPR, Feb 24 | 9 to 10:30 am | Flyer ends at 11 am |

The reader accepts only these two issues. Review the next term before expanding the allowlist. Eight notices produce four held records with both evidence links. The two disputed ends carry an additional warning. A failed issue stays visible in the result. This does not establish completeness.

Run from the repository root with an authorized catalog export in CATALOG.

```sh
SIDEQUEST_INDEPENDENT_FEEDS='{"scu-bewell":{"approved":true}}' node app/scripts/refresh-independent-events.mjs --approved-read --output /tmp/bewell-review.json
node app/scripts/review-club-announcements.mjs --catalog "$CATALOG" --snapshot /tmp/bewell-review.json
SIDEQUEST_LIVE_INDEPENDENT_CONTRACTS=1 node --test --test-name-pattern=BeWell app/scripts/campus-intake/independentContracts.live.test.mjs
```

## The spreadsheet and the first public event endpoint

The [April 10, 2024 import](https://github.com/qlusion/website/commit/0afb0b10ac2857ccda05945733b5a42d6bb130d0) describes the spreadsheet to CSV to SQL transfer. The accompanying compressed SQL dump contains 169 value rows, 157 with a nonblank organization name and 43 with both a day and a time. Count the insert tuples as text without executing the dump. Omit contacts and social fields.

The [April 13 revision](https://github.com/qlusion/website/commit/45b88be7acf3faa0fb70dd45fb593aefc214ccb9) adds a 43-row public/data.json. Compare organization name, location, weekday and clock after lowercasing and collapsing whitespace. Forty tuples match the spreadsheet. Two names have character substitution and ACM changes from 5:30 pm to 5:45 pm. This supports a filtered, edited subset. The [client](https://github.com/qlusion/website/blob/45b88be7acf3faa0fb70dd45fb593aefc214ccb9/src/components/Main.jsx) actually requests [events.php](https://github.com/qlusion/website/blob/45b88be7acf3faa0fb70dd45fb593aefc214ccb9/public/events.php) by weekday. The JSON fetch is commented out. The PHP filters on the stored day and checks for a time. The [Airtable addition](https://github.com/qlusion/website/commit/a1a6a4a27272413beb46bfac6ec6ce333e2d5c3b) followed on April 15.

The [October database change](https://github.com/qlusion/website/commit/85030cf3b3611f49ce8f7371f77414642c0cb586) removes public/data.json and adds a Prisma seed reading a separate file. Only six April JSON tuples match the 47 meetings in the August 2026 capture under that strict comparison. Formatting differences count as mismatches. This cannot establish how many meetings actually changed. The live www domain again returned 503. The collection method before the spreadsheet, club consent, later seed lineage and current maintenance remain unknown. Require publisher confirmation and current dated occurrences with stable IDs before reconsidering Qlusion.

## APB and other leads checked December 14

The [CSI directory](https://www.scu.edu/csi/organizations/cso/directory/apb/) points to the club's Instagram. The [APB link page](https://linktr.ee/SCU_APB) has a Google Calendar subscription link. Decoding the linked calendar ID and requesting the anonymous public ICS returned 404. The embed returned 401. Neither proves the calendar is empty. The Tech Interactive tour form exposed no confirmed start in the public text. No form was submitted. The 90-day LiveWhale group queries for APB, Activities Programming Board and Center for Student Involvement returned zero results, which can also mean a group name is wrong. The central feed showed no matching APB title or organizer. [ASG News](https://www.asgscu.org/news) carries announcements and statements. [CSI advertising](https://www.scu.edu/csi/organizations/resources/advertising/) explains how clubs submit to This Week at SCU. Neither supplied an APB calendar. Request an organizer-published public export or a sanctioned current schedule with occurrence IDs and updates. Avoid private subscription URLs and sign-in workarounds.

Rechecked the [five matching lacrosse starts and the disputed dates](CLUB_SPORTS_EXTERNAL_SCHEDULES.md) against both original schedules and the 285-row staging response. No lacrosse listing surfaced. Neither source establishes end times. Keep the January 29 and March 13 discrepancies open. The first three matching Bellomy Field dates fall within the 90-day horizon. Confirm spectator access and published ends before any publication proposal.

## Reconstructing club acquisition independently of Qlusion (December 14)

The [current CSI directory](https://www.scu.edu/csi/organizations/directory/) is dated October 3, 2026. Use it for organization identity, not meeting dates. The [CSI MCC profile](https://www.scu.edu/csi/organizations/cso/directory/mcc/) independently enumerates 16 umbrella organizations and says membership is open to the SCU community. This is evidence of general membership eligibility, not proof that every event is open. The [historical MCC directory](https://scumcc.wordpress.com/the-clubs/) shows that consolidated club meeting schedules existed well before Qlusion. A shared upstream source is plausible, but the original spreadsheet's provenance remains unknown.

The following are undated publisher-profile claims transcribed during the earlier research pass. They are not Winter 2027 schedules. All list Shapell Lounge; confirm the actual term, room, exceptions and audience before deriving dated occurrences.

| Publisher | Weekly schedule claim (Pacific) |
| --- | --- |
| [ASA](https://www.mccscu.com/cultural-clubs/asa) | Mon 17:00–18:00 |
| [APSU](https://www.mccscu.com/cultural-clubs/apsu) | Mon 19:20–20:20 |
| [Barkada](https://www.mccscu.com/cultural-clubs/barkada) | Tue 19:20–20:20 |
| [CSA](https://www.mccscu.com/cultural-clubs/csa) | Mon 18:10–19:10 |
| [Hermanas Unidas](https://www.mccscu.com/cultural-clubs/hermanas) | Thu 20:30–21:30 |
| [Igwebuike](https://www.mccscu.com/cultural-clubs/igwe) | Wed 17:00–18:00 |
| [Intandesh](https://www.mccscu.com/cultural-clubs/intandesh) | Mon 20:30–21:30 |
| [JSA](https://www.mccscu.com/cultural-clubs/jsa) | Tue 18:10–19:10 |
| [Hawai'i Club](https://www.mccscu.com/cultural-clubs/hawaii) | Wed 20:30–21:30 |
| [KSA](https://www.mccscu.com/cultural-clubs/ksa) | Wed 19:20–20:20 |
| [LSU](https://www.mccscu.com/cultural-clubs/lsu) | Wed 18:05–19:05 |
| [QPOCA](https://www.mccscu.com/cultural-clubs/qpoca) | Tuesday, printed as `5;00-6:00 pm`. Start unverified. The undated poster cannot resolve the profile error. |
| [TLC](https://www.mccscu.com/cultural-clubs/togetherladiesincolor) | Thu 17:00, end missing |
| [VSA](https://www.mccscu.com/cultural-clubs/vsa) | Tue 20:30–21:30; profile also describes Fri 17:15–18:15 after week six |
| [USAA](https://www.mccscu.com/cultural-clubs/usaa-undocumented-student-allies-association) | Thu 18:00–19:00 |
| [MENA](https://www.mccscu.com/cultural-clubs/mena-middle-eastern-north-african) | Thu 19:20–20:20 |

The [DISC directory](https://www.scu.edu/scdi/diversity-and-inclusion-student-center/) instead gives KSA Thursday 18:35, with no end; hold both claims. The MCC overview graphic also had conflicting rows in the earlier pass. Do not assume either version supersedes the other. The CSA page previously exposed unrelated footer links: do not assign its linked calendar to CSA without independent ownership evidence. Five clear comparisons with the [April 2024 Qlusion JSON](https://github.com/qlusion/website/blob/45b88be7acf3faa0fb70dd45fb593aefc214ccb9/public/data.json) (ASA, Barkada, CSA, JSA and VSA) differ in weekday or start time.

Additional verified discovery routes:
- The [ECP club directory](https://www.scu.edu/ecp/studentclubs/) has a dedicated student-clubs event calendar section. The retrieved public text did not expose event rows; keep the existing calendar access-pending classification.
- The [History Club department page](https://www.scu.edu/cas/history/beyond-the-classroom/history-club/) explicitly directs students to its public social profile for updates, and documents a Fall 2026 event. This is a useful publisher route, not an upcoming dated event.
- The [current CSI event-planning policy](https://www.scu.edu/csi/organizations/events/) requires 25Live for most reservations but a separate form for designated recreation facilities. A reservation is not proof of a public event; only an authorized public-event export is eligible for an intake proposal.
- The [Winter 2027 involvement fair](https://www.scu.edu/csi/engagement/fairs/) still has no confirmed precise date/start in the retrieved listing.

Implementation acceptance: extend the existing CSI roster audit with explicit, reviewed publisher aliases; keep schedule claims separate from the occurrence feed until quarter, exceptions, source ownership and explicit times are verified. Reuse the existing public calendar reader for provider-issued recurring occurrence IDs and the organizer export for approved dated events. Never generate a database ID from a mutable clock, a historical Qlusion row, or an undated club page. Distinguish missing sources from canceled meetings. Do not register speculative newsletter URLs as active adapters.

A standalone offline audit of transcribed source fields passed seven tests in the local environment, including KSA conflict retention, VSA conditional timing, missing ends, ambiguous clocks, reversed ranges and wrong origin. Raw HTML acquisition, live calendar exports and complete application regression were not available in that environment (GitHub DNS failure). No runtime adapter or publication permission is changed by this documentation update. All 16 profile claims remain held; zero confirmed Winter 2027 occurrences.

## December 15: historical snapshots, current publisher evidence, and review hardening

### Qlusion's historical JSON revisions

Compared the sorted projection (organization name, category, meeting day, time, venue), with normalized whitespace and case, of all 43 rows in the following revisions:

| Revision (UTC) | Rows | Rows with image field |
| --- | ---: | ---: |
| [April 13, 2024](https://github.com/qlusion/website/blob/45b88be7acf3faa0fb70dd45fb593aefc214ccb9/public/data.json) | 43 | 0 |
| [May 15, revision 1](https://github.com/qlusion/website/blob/988eca4794df09a3f6f83a740d0dfe27d20b5224/public/data.json) | 43 | 7 |
| [May 15, revision 2](https://github.com/qlusion/website/blob/a763b1bb6e38639a1c1d2b9aa6b58b729b673773/public/data.json) | 43 | 7 |
| [May 15, revision 3](https://github.com/qlusion/website/blob/3c581c2749ef0682f552d4c046e62613c4ae9e67/public/data.json) | 43 | 9 |
| [May 15, revision 4](https://github.com/qlusion/website/blob/35cb779d1b7236a6c2274451b663813e1b4f4e23/public/data.json) | 43 | 28 |

All five projections matched. The checked JSON updates do not establish that the deployed MySQL database was unchanged. The [original SQL commit](https://github.com/qlusion/website/commit/89b72be5eb45ad8fa354a8060c2dbbd5c745efcc) additionally exposes spreadsheet-style field names and confirms the import format. The 169 tuples include 157 named organizations; the unfiltered database also has blank categories and a Sports category, so the earlier ten-category comparison applies to the filtered schedule dataset. Do not republish contact fields. Original spreadsheet provenance is still unknown.

A historical replay of the clock logic in the [December 2024 calendar generator](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/lib/calendar.js) on the 43 April rows found 15 missing ends filled with an assumed hour, five weekday strings not matching exact weekday keys, three empty locations, two non-numeric starts, and one ambiguous AM/PM converted to morning. Findings overlap. This is a counterfactual replay, not a measurement of the deployed calendar. The code generates weekly repeats through December 31 without academic-term or holiday limits, and its detailed recurrence implementation is commented out. Do not replicate this recurrence policy.

Contemporaneous official corroboration: the [2024 Pride Month page](https://www.scu.edu/belonging/heritage-month-celebrations/pride-month/) identifies a May 22 QPOCA meeting from 5 to 6 p.m. in Shapell, agreeing with the historical weekday, start and room and supplying the omitted end for that occurrence only. The [Fall 2024 heritage program](https://www.scu.edu/belonging/heritage-month-celebrations/hispaniclatinex/) identifies LSU's October 1 meeting at 6:05 to 7:05 p.m. in Shapell, differing from the earlier Qlusion schedule. Neither proves where Qlusion obtained its spreadsheet.

### Current dated publisher claims (all held)

The [annual gallery schedule](https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/) and individual gallery pages distinguish receptions from exhibitions. The receptions are free and public. All three detail pages link calendar exhibition entries; distinct reception occurrence IDs are unverified. Preserve the linked parent IDs as evidence, not publication IDs.

| Reception | Pacific date and time | Linked calendar ID | Review |
| --- | --- | --- | --- |
| [Mayuko Ono Gray](https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/mayuko-ono-gray/) | February 18, 2027, 17:00–18:00, Dowd Lobby | 458168 | Within 90 days; central listing presents exhibition as all-day; distinct reception identity and live duplicate check pending |
| [Looking Closely](https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/looking-closely-observation--practice/) | April 8, 2027, 17:00–18:30, Dowd Lobby | 506163 | Year established by same-page exhibition interval; outside current 90-day window |
| [Senior Art Exhibition](https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/senior-art-exhibition/) | May 14, 2027, 17:00–18:30, Dowd Lobby | 506164 | Detail supplies missing overview end; exhibition opening differs (May 10 overview vs May 11 detail); outside window |

Do not publish daily gallery hours or inherit an exhibition's ID for its reception. The public calendar detail responses did not expose sufficient event data and the staging API could not be retrieved, so these are publisher-verified time claims, not confirmed gaps in the catalog.

### Other independent routes

- [Into the Wild](https://www.scuitw.org/calendar): 14 historical cards in the retrieved calendar, 13 spanning multiple dates and one same-day. Individual calendar export links are present but two retrieval attempts failed. The Tuolumne and Butano trip descriptions disagree with their structured schedule fields. Do not import historical events, overnight intervals, or off-campus events outside the supported contract.
- [Leavey organization directory](https://www.scu.edu/business/undergraduates/beyond-the-classroom/student-organizations/): direct club publisher routes, including a Microfinance Mailchimp subscription. Its proposed archive/RSS addresses did not retrieve successfully. Do not enable a speculative feed.
- [Bronco Ventures](https://www.scu.edu/cioccacenter/bronco-ventures/): the general BVA Cafe monthly pattern says third Thursday, but dated winter listings include February 11 and March 11, 2027 (second Thursdays). Preserve dated claims rather than expand the general pattern. Current dynamic listing and individual occurrence identities require independent confirmation.

### Offline prototype checks and integration limitations

The local MCC receipt comparator now validates clock intervals, exact source identities, held-only schemas, required review reasons, bounded receipts and conditional schedules. Reordering claims does not imply a schedule change. An unavailable source cannot carry old claims as new evidence. The parser still only accepts the verified Shapell Lounge field; a changed venue is unsupported pending review, not automatically accepted. Sixteen MCC tests passed, including replay of the 16 publisher fields (15 held profiles, 16 schedule claims, one unsupported literal punctuation error). Seven additional gallery tests passed using transcribed detail and overview fields, including missing end, conflicting claims, invalid date, wrong parent origin and no allocated occurrence identity.

These 23 local tests are not full application regression or live HTML acquisition. No runtime code, workflows, publication permission or database changes are included here. The terminal still cannot resolve github.com; do not claim a production build or live acceptance. The prior workflow write restriction remains respected. Keep research and approved runtime work on PR #311 rather than opening another PR.

### Historical-to-current roster reconciliation (offline review)

Compared the 157 named SQL rows from April 2024 with 162 distinct RSO names listed in the October 3, 2026 [CSI directory](https://www.scu.edu/csi/organizations/directory/). Only name, category and the presence of an old schedule were projected; no contacts or social metadata were retained. Exact comparison used case folding and collapsed whitespace. A separate candidate-alias comparison removed accents, punctuation and trailing parenthetical descriptors and expanded ampersands to "and"; proposals do not assign an organizer identity.

- 53 exact name matches; 13 of these have a different category.
- 20 distinct candidate aliases; 84 remaining names unresolved by this limited method.
- 17 of the 43 old scheduled names match a present name exactly.
- Examples of alias proposals are ACM to Association for Computing Machinery (ACM), Queer and Qualified to Queer & Qualified, and Ballet Folklorico de SCU to Ballet Folklórico de SCU. Category changes include Japanime and Clara Craft Club (Special Interest to Recreational), and Black Business Association (Academic & Professional to Business).

No claim is made that unresolved organizations dissolved. Different directory scopes, renamed clubs and the RSO renewal cycle all matter. Do not treat a name match as a current meeting confirmation. A local roster-audit replay with the projected public name data reproduced these counts, including tests for collisions, extra fields and duplicate rows. The existing runtime directory auditor and canonical organizer mapping remain unchanged.

### Further source discovery and date-specific schedule corrections

**KATCHUP** is a separate campus platform from Qlusion. Its publicly indexed [event exploration page](https://katchup.world/student/explore?filter=events) and event records attribute material to the SCU Korean Student Association Instagram profile. Direct page retrieval failed in this environment; the following are indexed secondary claims, not verified organizer exports. No evidence yet establishes how the service collects the posts or whether it supplies an authorized reusable feed.

| KATCHUP reference | Claim | Disposition |
| --- | --- | --- |
| [645](https://katchup.world/student/events/645) | November 10, 2026, Tue 19:20–20:20, Shapell Lounge, Pepero Day | Historical |
| [781](https://katchup.world/student/events/781) | November 17, 2026, Tue 19:20–20:20, Shapell Lounge, Shout in Silence | Historical |
| [608](https://katchup.world/student/events/608) | November 14, 2026, 18:00–21:00, Alameda Hall 103, reveal night | Historical; eligibility/RSVP unverified |
| [897](https://katchup.world/student/events/897) | December 1, 2026, 19:00 to midnight December 2, LC 203, study night | Historical and crosses midnight |
| [743](https://katchup.world/student/events/743) | January 16–18, 2027, retreat, location TBD | Held; no precise time or venue, multi-day |

The two November Tuesday claims add to the conflicting MCC Wednesday and DISC Thursday schedule claims. No weekly recurrence follows from them. Look for original post permalinks and publisher consent; never adopt third-party record IDs as canonical SCU occurrence IDs. No direct original Instagram post was retrieved.

**AI Kitchen:** an indexed snapshot of the [publisher schedule](https://theaikitchen.org/schedule.html) shows five named winter sessions, all 13:00–15:00 Pacific: January 8 (personal AI agents), January 29 (AI agents for everyday work), February 5 (AI avatars and human connection), February 12 (family travel agent), and February 26 (AI in art). The first three list Williman Room, and the last two the planned AI Center in Heafey Hall. Five other dates list speakers TBD; do not turn placeholder bookings into events. The historical cancellation notes explicitly reschedule November 13 to January 29 and November 6 to February 12. The latest direct text retrieval did not render these dynamic rows, and the linked Google Calendar could not be retrieved. Keep all five as held indexed leads pending fresh calendar instances, venue confirmation, and duplicate checks. Reuse the existing AI Kitchen public calendar source rather than register another adapter by assumption.

**Ethics certificate training:** the [Markkula Center](https://www.scu.edu/ethics/events/ethical-decision-making-certificate-workshop/) directly lists two classes February 10 and 17, 2027, 18:00–20:30, Vari Hall 133. Both sessions are required for certification and registration/application are required. The [linked calendar entry](https://events.scu.edu/ethics/event/ethics-certificate-training-feb-10-17) could not be retrieved; no distinct provider instance IDs or catalog comparison confirmed. Preserve the two-date participation requirement; do not present as two independent drop-ins.

**Engineering:** the [F26W10 official newsletter](https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/) gives February 20 at 11:45 in its Order of the Engineer prose but 10:45–12:15 in the event card. The January 13 registration deadline is not an event. Eligibility is restricted to graduate students with an engineering bachelor's degree. Hold the contradictory start rather than select the earliest time from the page.

**Admissions:** the [Slate public registration index](https://slate.scu.edu/register/?c=&country=) includes orientations, interview slots and graduate program sessions. It is a discovery lead only, not an open-campus event feed. Check the original eligible audience, full same-day interval, venue and stable ID. Do not submit forms or access private bookings.

**Faith clubs:** the [CSF directory](https://www.scu.edu/csf/getconnected/) corroborates active club names, and [Abide's publisher page](https://abide.bridgewaysv.org/santaclara/) displays a Friday 18:30–21:00 claim in Graham 163 explicitly labeled Fall 2025. Do not silently advance that schedule into Winter 2027.

### Local comparison defect and patch verification

The exact PR comparison module (blob 7c4e6e7cdc213a8e33bc445f57ec2a0cfafc38f0) classified an impossible date and reversed end time as unmatched event leads. A local patch checks strict date/time types, calendar round trips and end-after-start before candidate matching. Invalid fields stay held as schedule-review; missing ends stay null, never assumed. An existing catalog ID remains unchanged and no occurrence ID is allocated.

This pass ran 32 local Python tests (MCC 16, gallery 7, roster 9) and 16 isolated Node comparison tests (9 new, 7 adapted existing scenarios). Node dependencies were reproduced only for the two invoked functions, not full gateway/CLI modules. This is not the complete application suite. All 48 passed. The patch and prototypes remain local; the GitHub terminal DNS restriction prevents the required full application test/build before committing runtime changes. Documentation only on #311; no new PR, workflow write, deployment or live catalog write.

