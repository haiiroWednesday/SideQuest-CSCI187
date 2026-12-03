# Source expansion: predecessor evidence and live acceptance (December 3, 2026)

## Evidence from other apps
- [CalEvents source code](https://github.com/akhil-neelam-ai/Cal-Events-Discovery): central LiveWhale plus departmental/group feeds, REST/iCalendar/HTML adapters, daily scheduled snapshots, per-source health, last-good fallback, validation before release. The source matrix explicitly distinguishes 13 sources from 12 adapters.
- [BroncosGo SCU thesis](https://scholarcommons.scu.edu/cseng_senior/352/), June 4, 2026: club newsletters -> AI extraction -> human moderation -> database. Student-facing portal is future work in the abstract; no public API established.
- [LectureFree](https://devpost.com/software/university-event-calendar): Playwright reads UTS's public event page every 30 minutes; FastAPI/MongoDB/React; free-time matching.
- [Fist Bump](https://devpost.com/software/fist-bump-wr63c8): direct club leader event submissions.
- [Up-To](https://apps.apple.com/us/app/up-to-scu-campus-events/id6761499477): verified SCU student posts and university/department/club listings advertised; actual source interfaces undocumented.
- [Separate Berkeley CalEvents social project](https://www.calevents.app/): developer reports extracting social announcements and flyers across 1,000+ clubs. Coverage and permission independently unverified.
- [Bay Area Events](https://www.sfomo.org/coverage/): source freshness and unique contribution tracking. [Terms](https://www.sfomo.org/terms/) require written permission for redistribution; use as a research lead, not a bulk source.
- [Mapsee aggregator](https://github.com/tophe112-source/mapsee-aggregator): explicit candidate discovery/verification ledger, distinguish empty vs failed feeds, measure unique contribution, preserve duplicate identity.

## SideQuest next sources
| Candidate | Evidence | Current decision |
| --- | --- | --- |
| SCU ACM | https://www.scuacm.com/calendar; another local development session reports parsed actual calendar and zero eligible upcoming events Dec 3 | Integrate that existing local patch after review; avoid duplicating it |
| Graduate Engineering Circuit | https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/; another local session reports three timed upcoming entries | Review existing local patch, no hardcoded listings |
| Datta Center for High Tech Law | https://law.scu.edu/centers/hightech/current-students/info-for-1ls/ links Google Calendar directly | New candidate; raw feed and audience unverified; read-only probe only |
| This Week at SCU | https://www.scu.edu/csi/organizations/resources/advertising/ confirms weekly ASG-approved distribution | Request a permitted institutional feed or forwarded public announcement, no personal mailbox collection |
| Leavey News & Notes | https://onlinedegrees.scu.edu/admissions/requirements describes student newsletter | Obtain approved issues; review campus eligibility |
| Campus Recreation newsletter | https://www.scu.edu/recreation/about/newsletters/ | Discover events not already in fitness adapter |
| Qlusion | Earlier registry reports parked domain | Do not activate until operator supplies current endpoint |
| BroncoLink | SCU identifies it as former name of Handshake, not a general campus club calendar | Do not treat as public source |

## Run the new secondary-source audit
From app/, after npm ci:
```sh
npx vite build --ssr scripts/runCampusSourceAudit.ts --outDir .source-audit
node .source-audit/runCampusSourceAudit.js
node .source-audit/runCampusSourceAudit.js --candidates
```
The audit runs actual production adapters serially, with no DB or publication. It emits counts of eligible upcoming events, timestamp, duration, and status. An empty result is not an HTTP/parser failure, but may still mean filtering removed all rows. Counts are per-source, before cross-source deduplication. Main SCU LiveWhale is not covered by this secondary-calendar audit. The candidate check is explicit; it does not register a source in production. Use only with source access permission. Do not claim successful live verification from mocked tests.

The current environment cannot resolve the raw Google Calendar feed or the new newsletter issue. The official law subscription link is verified, not its response. Before enabling any candidate, run its live probe, compare actual rows against Discover, verify audience and time, quantify net new events, test cancellation and identity, and review with Daven. The latest branch of the other local development session is not available here. No database or deployment changes.
