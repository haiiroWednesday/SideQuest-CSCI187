# Competitor sources and the Mission Santa Clara concert feed

December 28 follow-up. [Qlusion's source history](research/QLUSION_SOURCES.md) compares the meeting records across 20 months. [Up-To and CalEvents](research/CAMPUS_PEERS.md) traces newsletter intake and tests how many extra listings survive reconciliation.

## What the projects actually collect

| Project | Evidence checked | What SideQuest can use |
| --- | --- | --- |
| [CalEvents](https://github.com/akhil-neelam-ai/Cal-Events-Discovery/tree/87062f0/scripts/sources) | The source code uses Berkeley LiveWhale JSON and group iCalendar feeds, Luma calendars, Cal Athletics SIDEARM iCalendar, WordPress Events Calendar for multiple departments, and a separate Cal Performances API. | Read the performing organization's own feed. Compare group feeds with the central feed by occurrence before treating a mirror as new coverage. |
| [Campus Compass](https://devpost.com/software/college-campus) | [The MIT-licensed De Anza scraper](https://github.com/Wonyong02/campus-compass/blob/1700603/my_agent/scrape_events.py) combines category pages, the upcoming list, and month views and deduplicates repeated discoveries. | Check independent entry points for gaps, then reconcile. SideQuest's required start time and source identity still apply. |
| [BroncosGo](https://scholarcommons.scu.edu/cseng_senior/352/) | The SCU thesis abstract describes club newsletters feeding event extraction and human review. A reusable implementation or live export was not verified. | Use the SCU announcements list and direct club subscriptions as publisher channels. Connect their event evidence to the existing announcement review. |
| [Up-To](https://apps.apple.com/us/app/up-to-scu-campus-events/id6761499477) | The App Store description lists SCU's university calendar, departments, clubs, athletics and posts by verified SCU students. It does not identify the underlying feeds. | Track department and club coverage separately. Ask for a public feed or publisher confirmation before adopting an endpoint. |
| [UNSW Campus Events](https://devpost.com/software/campus-events) | Societies provide announcement text, including social posts, and check the AI-extracted fields before saving. | Use a review form to receive approved announcements from clubs whose calendars are inaccessible. |
| [Agora](https://github.com/TheAdityaKedia/agora) | Public code documents scheduled site scrapers. Its README describes Gmail inbox monitoring as planned. | Test authorized email delivery with actual messages before reporting it as an active source. |

The SideQuest reader uses the documented [Localist public API](https://developer.localist.com/doc/api) and SideQuest's own source utilities. No competitor code was copied.

## Live SCU result

On December 9, 2026 Pacific time, SJSU's School of Music concert group returned two events in the 45-day request. One was outside the configured Mission venue. The independent collection command returned one held record for [SJSU Choirs: Home for the Holidays](https://events.sjsu.edu/event/home-for-the-holidays-concert), December 12 at 7:30 p.m. at Mission Santa Clara. Live API occurrence ID `53764905337934` remains the same across the event and list responses. The provider's end is null. Discover was missing this concert at the time of the comparison.

The collector requires an exact campus venue and address, a published public listing, a matching event instance, and an explicit start. It retains the public listing URL and leaves events in review for audience and duplicate checks. It can run through the existing independent collection workflow after ingestion-owner review and configuration. It does not write to Discover or the database.

```sh
SIDEQUEST_INDEPENDENT_FEEDS='{"sjsu-concerts-scu":{"approved":true}}' \
  node app/scripts/refresh-independent-events.mjs --approved-read --output /tmp/sjsu-concerts.json
```

## Coverage still missing

### Fixed-window source audit

On December 9 Pacific time, the review intake also downloaded 62 iCalendar event components from [Society of Physics Students](https://linktr.ee/scu.sps) and 74 from [Queer & Qualified](https://linktr.ee/qqscu). Both produced zero eligible upcoming records. The [Chinese Student Association calendar link](https://linktr.ee/SCU_CSA) still had a public export returning HTTP 404. Only the two successful feeds were registered for review intake.

The 45-day LiveWhale audit used the existing Discover parser and got 120 eligible central events. Arts & Sciences contributed eight eligible rows and Office for Multicultural Learning one, all with occurrence IDs already in the central snapshot. The Campus Calendar, School of Law and Global Engagement filtered reads produced no eligible rows under the same rules. All five reads succeeded. The audit measures a single current snapshot, and these overlapping routes can be sampled again without permanently polling them.

```sh
cd app
SIDEQUEST_LIVE_SOURCE_BREADTH=1 npx vitest run tests/sourceBreadth.live.test.ts --disableConsoleIntercept
```

The [Campus Recreation newsletter index](https://www.scu.edu/recreation/clubsports/club-sports-newsletters/) still ended at October 2026 when checked. The December issue went out by email and advertised a timed MCC and Shotokan Karate event. That is a measurable reason to connect authorized mail delivery even with a public archive available. The SCU undergraduate announcements list and separate club subscriptions should be tracked as different sources. Measure every new source against the same date window and count added student-attendable occurrences and distinct organizers.

### What club newsletters add

The [ACM-W newsletter signup](https://www.scuacmw.com/newsletter.html) leads to a verified [public Mailchimp archive](https://us17.campaign-archive.com/home/?u=fdde31514ee30327007146546&id=e3ac79e8a9). Its RSS feed includes full public issues. On Dec. 10 the recurring review command read 10 issues, recognized the event sections in seven, and recovered seven past on-campus cards with verified starts. There were zero upcoming results. Replaying the archived issues on dates before the events recovered the past candidates for review without listing them as current.

| Organizer or channel | What the sample established |
| --- | --- |
| ACM and ACM-W | The existing ACM calendar includes ACM-W and BroncoSec. ACM-W's separate newsletters add detail. On Dec. 2, the public calendar gave a generic workshop title while the newsletter advertised the Gingerbread Social in the same room and time. LeetCode and the Nov. 18 guest speaker matched the calendar's date, time and room. Treat these as possible corroboration, with the original event ID preserved. |
| AI Collaborate and Bronco Robotics | Four reminders in one mailbox announced the same Nov. 19 robotics workshop. A separate [Nov. 15 Buildathon](https://luma.com/n8n-j2jq) had a public page under its co-host n8n. Follow co-host event pages as well as club-owned ones. A recurring public archive for AIC's email channel was not verified. |
| APB, MCC, SCCAP and ASG | The mailbox receives distinct issues from these organizations, including ASG's digest and direct organization mail. No structured public export of these newsletters was established in this audit. Cover them via confirmed public archives or an approved project inbox. |

The ACM-W reader uses dated campus-room cards from the issue's own event section. It skips generic weekly text, off-campus promotions, ambiguous dates and announcements without a verified start. It keeps the public issue URL and places every candidate in review. The issue URL is evidence rather than an occurrence ID. A reviewer deciding whether a newsletter describes an existing listing should compare the organizer, date, room and start and look for a title or public-link match. Date, time and room alone do not authorize merging two events.

```sh
SIDEQUEST_INDEPENDENT_FEEDS='{"scu-acmw-archive":{"approved":true}}' \
  node app/scripts/refresh-independent-events.mjs --approved-read --output /tmp/acmw-review.json
```

## Qlusion and CSI source audit, December 13, 2026

The indexed October 12 [Qlusion page](https://www.qlusion.com/) displayed a day picker and the same ten categories in the same order as the [SCU directory](https://www.scu.edu/csi/organizations/directory/). The current request failed upstream. The matching categories suggest a shared classification scheme. No listing, public feed or documentation established how Qlusion obtained events. Keep the historical host disabled.

[CSI event planning](https://www.scu.edu/csi/organizations/events/) directs student organizations to 25Live for campus space requests. A request does not establish approval, public access or an event time. No evidence connects 25Live to Qlusion.

Run Campus event intake manually with verify_sources enabled. The club-directory artifact lists unresolved names by category and includes registry access status for exact aliases. The current ten panels yielded 162 distinct names. Six mapped to individual registry entries, including CSA and SWE whose access remains unresolved. The other 156 need source checks, starting with AI Collaborate, SCU Maker Club and Santa Clara University Robotics. Shared calendars may already list their events. The audit excludes organizations outside those panels and never writes to Discover.
