# Which campus listings actually reach students?

Public evidence checked December 28, 2026. These are reference products. SideQuest reads its own approved sources.

## Up-To at Santa Clara

[Up-To’s December 25 disclosure, §§8 and 9](https://up-to.co/privacy#campus-information) identifies two routes into the campus calendar. Most events come from SCU’s public calendar. An SCU inbox receives university lists, club newsletters and campus services mail. Software can use Gemini to extract event details and credit the sender. Athletics uses SCU Athletics’ public calendar. The [terms, §7](https://up-to.co/terms#campus-information-may-be-wrong) say staff do not check every extracted listing before publication.

Student posts follow a separate path. The [App Store listing and release notes](https://apps.apple.com/us/app/up-to/id6761499477) describe verified SCU posting, repeating events and one-hour map posts. The photo tool can combine up to four photos into one draft for the poster to check. The [Discover screenshot](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/69/a0/53/69a05355-ef2b-ef13-6984-a81b095abef6/03-discover.png/300x650bb.webp) credits Instagram on one example. That label alone cannot establish automated collection. The exact mail subscriptions, sync interval and duplicate rules remain undisclosed.

[Home](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/d8/2c/d3/d82cd39b-ad3e-63e5-146f-895e5c090943/01-home.png/300x650bb.webp) aligns minutes remaining beside titles. [Event detail](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/55/75/cd/5575cd2b-b8c2-3530-7eb7-f8f1a0b61556/04-event.png/300x650bb.webp) separates directions and calendar export from attendance. In [§2](https://up-to.co/privacy#what-we-collect), the free food alert uses a start window from 30 minutes ago through 45 minutes ahead, independent of user location. The evening pick uses follows, saves and 120 days of attendance responses for verified students. It excludes declined events and can explain the choice.

Show remaining minutes only with a published end and keep the organizer link visible before someone leaves for the venue. Hold uncertain newsletter extractions for review, as in the [BroncosGo thesis](https://scholarcommons.scu.edu/cseng_senior/352/). SCU’s [design symposium](https://www.scu.edu/engineering/undergraduate/senior-design/2026-senior-design/presentation-schedule/) mentions Google Calendar integration, but the thesis describes a student portal as future work. Neither establishes a running public feed.

## CalEvents at Berkeley

The [December 27 source tree][sources] resolves a stale README entry. BEGIN [moved from WordPress to iCalendar][begin] after ten failed fetches. The [adapters returned 2,598 rows][status] and [1,431 reached the feed][events]. The right column counts the primary source after processing. All twelve sources reported success, including four with zero rows.

| Public input | Adapter behavior | Received → published |
| --- | --- | ---: |
| Berkeley LiveWhale | Weekly iCalendar windows from one week back to eight ahead, plus 70 named groups | 2,035 → 1,059 |
| Cal Bears | SIDEARM `/calendar.ashx/calendar.ics` | 343 → 244 |
| BAMPFA | Google Calendar links on the museum calendar, current month plus three | 96 → 34 |
| Cal Performances | WordPress `/wp-json/wp/v2/cp_event`, embedded show times | 35 → 5 |
| Haas, Law, BRSL, CLTC | WordPress `/wp-json/tribe/events/v1/events`, pages of 100 | 7, 63, 0, 0 → same |
| Simons, AI Risk, BEGIN | `/api/events`, `/events.json`, `/api/public/events.ics` respectively | 16, 0, 0 → same |
| Luma | `luma.ts` takes the first response from 12 named calendars without following cursors | 3 → 3 |

The [daily job][job] targets 4 a.m. Pacific, retries once and checks feed health before publishing a snapshot PR. [LiveWhale is critical][health]. A last good fetch can cover up to 48 hours. Their [incident report][cuts] documents a valid-looking export missing 491 of 873 events in one test. The reader checks the calendar terminator, splits suspect weeks into days and requests JSON for cut days or groups.

The [pipeline][pipeline] groups recurring dates before [matching duplicates][dedupe]. Within a normalized title and first Pacific date, LiveWhale gets priority. Distinct starts survive within the winner, so an extra performance carried only by a lower-ranked source can disappear. A second pass compares venue and title variants across sources at the same instant. The job counted 477 duplicate removals. Only 174 published rows link to another source.

### Check the gain after merging

CalLink returned [24 events October 16][ok], then [HTML instead of JSON][fail]. By [October 29][outage] it had failed 13 times in a row. The team [added eight public student-life groups][student]. Two snapshots 21 minutes apart around that change show why input volume misleads. LiveWhale gained 354 rows. The whole feed went from 1,809 to 1,810. Fourteen title, date, time and venue combinations appeared, 13 disappeared and 26 unchanged combinations switched IDs. Other feeds could change between runs.

Reproduce in a clone of [CalEvents](https://github.com/akhil-neelam-ai/Cal-Events-Discovery) with history. These exact tuples are an audit key, unsuitable as a permanent identity.

```python
import json, subprocess

def read(rev, name):
    return json.loads(subprocess.check_output(["git", "show", f"{rev}:public/{name}.json"]))

def snapshot(rev):
    rows = read(rev, "events")["events"]
    keys = {(r["title"], r["date"], r["time"], r["location"]): r["id"] for r in rows}
    assert len(keys) == len(rows)
    print(next(s["count"] for s in read(rev, "status")["sources"] if s["name"] == "livewhale"), len(rows))
    return keys

before, after = map(snapshot, ("1f261e9", "a18510c"))
print(len(after.keys() - before.keys()), len(before.keys() - after.keys()),
      sum(before[k] != after[k] for k in before.keys() & after.keys()))
```

Replay one day with two performances in SideQuest, then reorder sources and reopen the saved occurrence. Compare eligible additions and lost links. On phones, keep actions horizontal and the close control reachable after scrolling. Berkeley’s [preview reviewer][design] flagged vertical ticket tabs as easy to miss.

[sources]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/tree/4f134526043000f996cd678f146e93b38fb36ba6/scripts/sources
[begin]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/commit/4252e4677f6276bb13c0d0cd83a078c09ae4bba8
[status]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/4f13452/public/status.json
[events]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/4f13452/public/events.json
[job]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/4f13452/.github/workflows/update-events.yml
[health]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/4f13452/scripts/lib/feedHealthPolicy.ts
[cuts]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/4f13452/docs/solutions/integration-issues/livewhale-feed-caps-and-cuts-responses.md
[pipeline]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/4f13452/scripts/updateEvents.ts
[dedupe]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/4f13452/scripts/lib/dedupe.ts
[ok]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/094345c/public/status.json
[fail]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/057de69/public/status.json
[outage]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/878a43a/public/status.json
[student]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/commit/2feaa5836e4799afb6a9b2f9e6b5d1e6f72c95a5
[design]: https://github.com/akhil-neelam-ai/Cal-Events-Discovery/blob/4f13452/docs/design/2026-11-19-flyer-wall-redesign.md
