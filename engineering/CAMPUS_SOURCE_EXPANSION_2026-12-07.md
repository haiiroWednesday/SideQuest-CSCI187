# Campus source expansion, December 7, 2026

Current master omits #188 (closed unmerged), although #184, #164, #162 and #92 are integrated. This candidate ports the independent ACM and Circuit adapters from #188, retaining the current production event contract, and registers the organizer-linked AI Kitchen calendar. It is separate from #242 (partial outage disclosure), #290 (realtime invalidation) and #211 (earlier freshness work). No SQL or personal Google integration changes.

## Live source evidence and remaining gates

- [Graduate Engineering index](https://www.scu.edu/engineering/current-student-resources/current-graduate-students/) links Fall 2026 weeks 1–10. [Week 10](https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/) lists December 8 Finals Week Recharge, 9am–5pm, Graduate Engineering Programs Desk (Heafey 243); December 4 AI Kitchen and December 2 Samsung/IEEE are past as of Dec 7. The February ceremony is outside the 45-day window. The browser rendered the actual source page; raw HTML was not available from this environment. 
- [SCU ACM](https://www.scuacm.com/calendar) is a JS-rendered calendar; #188 records a prior teammate's successful live download of the club's public calendar. Current direct ICS fetch was blocked. Do not claim a current read or a current event count.
- [AI Kitchen schedule](https://theaikitchen.org/schedule.html) directly links its Google Calendar with ID c_65897020b77ac3e46324b38ad1ca4588a7f92815f3926a76bd855684906732d5@group.calendar.google.com. Direct ICS access and event visibility remain unverified. Do not infer weekly sessions from the general Friday schedule or cancelled/unnamed dates.
- GitHub live acceptance workflow runs the actual catalog adapters against these three sources separately. A successful zero count is legitimate but is not proof of future event coverage. If a source fails the real read, do not enable it without resolution. No deployment or hosted write performed.
- Newsletter extraction now accepts structured event cards only, rejects unknown layouts/partial issue reads, preserves distinct events in one room and time, and applies the current assumed-end flag only to an explicit start without a published end. This intentionally does not guess events from announcements.

## Next source families to investigate

[Official engineering organizations](https://www.scu.edu/engineering/beyond-the-classroom/student-organizations/): AI Collaborate, ACM-W, Maker Club, Bronco Robotics, AIAA, ASME, ASCE, BMES, SHPE, SWE, NSBE, SCID, Women in Cybersecurity, EWB and others. [AI Collaborate](https://www.scuaiclub.com/) and [Hack-A-Stack](https://luma.com/ogfcovu2) demonstrate independent sites/registration pages, not yet verified ongoing feeds.

[CSI directory](https://www.scu.edu/csi/organizations/directory/) and [Get Connected](https://www.scu.edu/csi/getconnected/) are organizer discovery, not events. [ASG weekly email](https://www.scu.edu/csi/organizations/resources/advertising/) is a high-leverage organizer-approved intake channel. [Leavey club directory](https://www.scu.edu/business/undergraduates/beyond-the-classroom/student-organizations/) provides leads beyond the existing newsletter. Request source links/public exports; do not scrape student logins, private room bookings, or private social channels. Compare central LiveWhale occurrences before adding any departmental mirror.

Next: review real runner output, compare against independently verified organizer dates and staging catalog, reconcile existing source-health/realtime PRs with Daven, and only then activate on a tested release. No assumed recurrence, invented starts, personal calendar access or database migration.

## Follow-up: real acceptance and additional club calendars

[Run 47996319204](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47996319204), head 594b54844ee447a3a518057e4d64e624f63b0231, completed 2026-12-08 05:42 UTC. Production adapters reported Circuit 1, ACM 0, AI Kitchen 1 eligible events, all healthy. This supersedes the initial execution-environment DNS limitation for these adapters. No hosted deployment checked.

Three additional independent organizer links found on Dec 7:
- [SCU XR Club](https://linktr.ee/scuxr): c_o24uvhe4kmahdthshgfrfobado@group.calendar.google.com. Organizer link verified; actual public ICS and eligible counts pending the new live runner.
- [Multicultural Center](https://www.mccscu.com/calendar-events): c_3304f71f15fa47d32973b52b43a10447ab7190e6b767f8e735cba65117bb80b0@group.calendar.google.com. Organizer link verified; actual public ICS and eligible counts pending the new live runner.
- [Society of Women Engineers](https://linktr.ee/scuswe): scu.edu_hb8qfpcmucjt83tjffilnpkc5k@group.calendar.google.com. Organizer link verified; actual public ICS and eligible counts pending the new live runner.

The Multicultural Center page expressly presents its calendar for cultural club meetings and MCC events. The adjacent general weekly meeting-time image is not a source of dated occurrences. XR and SWE link their own event calendars in Linktree. Do not read private feeds or invent recurring events from meeting descriptions. If an organizer-linked calendar fails anonymous public access, hold that source out of the default registry rather than degrading global freshness.

Additional independent sites: [Product Launch](https://www.scuproduct.org/), [Bronco Ventures](https://www.scu.edu/bva/events/), [AI Collaborate](https://www.scuaiclub.com/). None has a verified recurring feed yet. Public organizer page discovery is not equivalent to current event ingestion.

## Six-source acceptance result and release scope

[Run 47996560502](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47996560502) on 27f4d9770ac758ec427c887ce7107324fd0f02d7 returned four successful public reads: Circuit (1 eligible), ACM (0), AI Kitchen (1), XR (0). MCC and SWE both returned HTTP 404. The two failed sources are retained in the research manifest but removed from the default runtime and release acceptance list. They require a working public export; the failure is not an empty calendar. The next release acceptance run tests the four registered candidates. This is a scope reduction, not a claim that six sources work.

React CI on the same head passed 1,796 tests, failed one pre-existing README traceability assertion, and skipped seven. Restore the actual repository link to the canonical editable diagram alongside the existing Drive link; no assertion or diagram is changed.

## Broader coverage strategy (research leads, not live integrations)

- [CSI directory](https://www.scu.edu/csi/organizations/directory/) and [Get Connected](https://www.scu.edu/csi/getconnected/) supply the denominator for organization coverage, including over 200 organizations and peer educators. Record organization-to-source relationships separately from event count. Track never checked, blocked, healthy empty, healthy with events, and stale.
- [ASG weekly announcements](https://www.scu.edu/csi/organizations/resources/advertising/) provide an existing reviewed submission channel. Ask ASG/CSI for a permitted structured export of event notices (not personal mailboxes or mailing lists). Preserve correction/cancellation and registration links. Source-page discovery alone is insufficient.
- [MCC umbrella organizations](https://scu.edu/bulletin/undergraduate/chapter-2-transformative-experiences-and-learning-resources/chartered-student-organizations.html), [IDEAS](https://www.scu.edu/scdi/diversity-and-inclusion-student-center/ideas/), [Commuter Student Union](https://www.scu.edu/csi/new-students/commuters/), [Law student organizations](https://law.scu.edu/student-services/student-engagement/student-organizations-and-publications/), and [Campus groups](https://www.scu.edu/cas/gender-and-sexuality-studies/beyond-the-classroom/campus-groups/) are separate coverage cohorts; do not infer an attendee's identity from membership or interests. Support event-level audience, cost, access accommodations, language, membership/registration, location and timing only where the organizer confirms them. Unknown remains unknown. Do not import internal meetings, private RSVPs or personal data.
- [CSI event planning](https://www.scu.edu/csi/organizations/events/) confirms 25Live is the room reservation channel. A reservation does not establish a public event; investigate a sanctioned public event view/export, not the internal system.
- Keep #242 and #290 separate for source outage disclosure and realtime invalidation; use existing ID/provenance and assumed-end contracts. Before declaring any integration released, compare the exact deployed SHA and public catalog against independently observed organizer events.
