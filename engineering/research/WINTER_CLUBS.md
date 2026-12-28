# Winter clubs in Discover

December 28, 2026. Pacific dates. This is a local comparison of the draft with `eed2278`. Both used the public feeds. Neither version had student posts. [Screens and checks](../flow-demo/DISCOVER.md#winter-club-events).

**464 → 473 listings.** Twenty additions, eleven removals. The 453 retained IDs kept their dates, start and end times, titles and venues. Two existing AI Collaborate listings now credit the student organization as host. A new calendar read can change the counts.

| Change in Discover | Added | Removed |
| --- | ---: | ---: |
| SCU Club Sports, four teams | 12 | 0 |
| AI Collaborate | 4 | 0 |
| AI Kitchen workshops | 2 | 0 |
| Drahmann study cafés, explicitly open to students | 2 | 0 |
| Peer coach team meetings and team dinner | 0 | 11 |

The two workshops and two cafés are campus programs. The 16 student club additions cover only five groups. No Qlusion records, undated meeting times or Family Weekend review records were imported.

## Checking a game

[Campus Recreation](https://www.scu.edu/recreation/clubsports/schedules/) links to [Club Sports](https://scu.dserec.com/online/clubsports). Open **All Events**, then **List**. The [public table](https://scu.dserec.com/online/clubsports/club/events) appears after the site loads its data. Set the date range to December 28, 2026 through March 27, 2027. The calendar view alone also showed a pending fixture.

The [reader](../../app/server/clubSports.ts) requests the same public list without credentials. It requires event approval in both status fields, matching displayed and event clocks, home status, no off-campus flag and an active season. Travel approval alone fails. The source ID, provider ID and start identify a game. The public list has no individual game links. The ticket tells students which date to select.

[SCU describes watching club games at Bellomy](https://www.scu.edu/recreation/facilities/bellomyfield/). The [facility policies](https://www.scu.edu/recreation/facilities/policies/) explain the ACCESS credential. A ticket in SideQuest does not guarantee entry.

The [Bellomy Field](https://www.scu.edu/recreation/calendars/bellomy/) and [Malley Center Courts](https://www.scu.edu/recreation/calendars/courts/) calendars contained 3,711 and 2,757 components. Require one confirmed matching game with the same opponent, team, date and single advertised start. The booking must contain the game. For Stanford on January 24 the space is booked from 09:30 to 14:00, but the published game runs from 11:00 to 13:30. The league independently confirms 11:00. The app checks SCU's two sources on refresh. The league comparisons below were manual.

| Last day included | Rows | Exactly Approved | Approved home | At SCU with a named campus venue | Same day | One matching game start in venue calendar |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Feb 10, 2027 | 48 | 38 | 13 | 6 | 5 | 5 |
| Mar 27, 2027 | 103 | 89 | 30 | 16 | 14 | 12 |

All 103 records come from 18 distinct club labels. The other statuses are 11 Pending, one Canceled, one Approved T and one Disapproved. The Approved T tooltip refers to travel approval. Only the exact Approved status is counted above. The separate 45-day fetch returned exactly the first 45 days of the 90-day data after sorting. Five rows sharing a start changed order, so list positions are unsuitable as IDs. Of the 30 approved home rows, eight are at Yerba Buena HS, two at S4A Fremont and four omit space. The remaining rows include a Jan 30 rugby entry ending in 2028 and a two-day Ultimate tournament. Reject either row without guessing an end.

| DSE host and opponent | DSE date and interval, Pacific | Independent evidence |
| --- | --- | --- |
| Women's rugby vs UNR | Jan 23, 14:00–16:30 | Bellomy field calendar confirms start. |
| Women's lacrosse vs Stanford | Jan 24, 11:00–13:30 | Bellomy and [WWLL](https://www.wwll.com/game.php?game_id=5934) agree. |
| Women's rugby vs CPH | Jan 30, 10:00–12:30 | Bellomy confirms start. Retain the organizer's abbreviation. |
| Women's lacrosse vs UC Davis | Jan 31, 10:00–12:30 | Bellomy and [WWLL](https://www.wwll.com/game.php?game_id=5945) agree. |
| Men's lacrosse vs Oregon State | Feb 6, 13:00–15:30 | Bellomy and [MCLA](https://mcla.us/games/santa-clara-vs-oregon-state-2027-05b6f2) agree. |
| Women's lacrosse vs San Jose State | Feb 20, 11:00–13:00 | Bellomy and [WWLL](https://www.wwll.com/game.php?game_id=6025) agree. |
| Men's lacrosse vs UCSB | Feb 20, 14:00–16:00 | Bellomy and [MCLA](https://mcla.us/games/santa-clara-vs-uc-santa-barbara-2027-ae639b) agree. |
| Men's lacrosse vs Stanford | Mar 6, 13:00–15:30 | Bellomy and [MCLA](https://mcla.us/games/santa-clara-vs-stanford-2027-f823b8) agree. |
| Women's rugby vs CSUMB | Mar 13, 11:00–14:00 | Bellomy confirms start. |
| Men's lacrosse vs UC Davis | Mar 13, 15:00–17:30 | Bellomy and [MCLA](https://mcla.us/games/santa-clara-vs-uc-davis-2027-9598fe) agree. The tentative team page still disagrees. |
| Men's volleyball vs Fresno | Mar 13, 16:00–18:00 | Malley Center Courts confirms start on Court 1. |
| Men's lacrosse vs UCLA | Mar 20, 13:00–15:30 | Bellomy and [MCLA](https://mcla.us/games/santa-clara-vs-ucla-2027-dce45f) agree after the switch to PDT. |

### Conflicts

- The [older men's lacrosse page](https://www.scu.edu/recreation/clubsports/current/mens-lacrosse/schedule-and-results/) lists Jan 29 vs UC Davis. DSE says Canceled. Keep it out of the catalog. On Mar 13 the older page names Simon Fraser at 15:15. Three other sources now agree on UC Davis at 15:00.
- [Men's rugby](https://craa.rugby/d1a-schedule/) and DSE name UC Santa Cruz on Feb 13. Bellomy still names Cal Poly and gives two starts. The Feb 27 San Diego State entry also has two starts on the field calendar. Both require review.
- DSE lists the Dodge Ackerman Tournament on Feb 27, 12:00–17:00 with no space. The Malley Courts calendar reserves that day. [NCBA](https://ncba.boxrank.app/events/2e5c750c-d4b0-48b5-99e8-813d29b1df71/) shows Feb 14. Do not borrow a location from the facility booking.

## Student programs beyond 45 days

[AI Collaborate](https://www.scu.edu/engineering/beyond-the-classroom/student-organizations/ai-collaborate/) appears on [DISC's calendar](https://www.scu.edu/scdi/diversity-and-inclusion-student-center/). The January 7 welcome names members in its description. The February 4 workshop was already visible. The next four start at 16:30 in SCDI 2306 and end at 18:30. They cover the February 11 hackathon information session, February 18 startup collaboration, February 25 ethics debate and March 11 startup showcase.

Two March study cafés explicitly welcome all students. The March 4 Women in STEM Dinner has an agenda ending at 18:30 and a published interval ending at 19:00. It falls outside the SCDI preview. [AI Kitchen](https://theaikitchen.org/schedule.html) adds February 12 and 26 sessions in Benson. The calendar also contains planning reminders. Only named speaker sessions qualify.

## Remaining gaps

- The [Datta Center](https://law.scu.edu/centers/hightech/current-students/) calendar now runs in the opt-in public iCalendar review. The live reader accounted for 193 entries and found no qualifying upcoming standalone events. Replaying the same data with an October 1 clock yielded 14 review candidates including five ILSO and SIPLA listings. Those are historical checks.
- The same review returned no upcoming eligible standalone events for JSA, Queer & Qualified, NSBE, SHPE or the Society of Physics Students. [JSA's](https://scujsa.carrd.co/) recurring series lacks a room. Its eight exceptions include December 28. A different weekday on an MCC profile cannot fill the gap.
- [SCU's student event digest](https://www.scu.edu/csi/organizations/resources/advertising/) accepts notices from registered organizations. No public issue archive was verified. [SCCAP](https://www.santaclaracommunityactionprogram.org/volunteer-with-sccap) has yet to post its winter times. [Into the Wild](https://www.scuitw.org/calendar) returned 14 historical listings. No inbox was connected.
- [Delta Sigma Pi](https://scudsp.com/recruitment) posted winter dates without rooms and clocks. The weekdays printed under [Theta Tau's](https://www.scuthetatau.com/rush) winter heading fit January 2026 instead of January 2027. Neither supplied a listing.

## Repeat the checks

Run in `app/` with network access for the last three commands. No account, API key or production database is required.

```sh
npm test -- tests/clubSports.test.ts tests/clubPreview.test.ts
SIDEQUEST_LIVE_SOURCE_PROBE=1 npm test -- tests/campusSources.live.test.ts
SIDEQUEST_LIVE_CONTRIBUTION=1 npm test -- tests/sourceContribution.live.test.ts
SIDEQUEST_LIVE_INDEPENDENT_CONTRACTS=1 node --test scripts/campus-intake/independentContracts.live.test.mjs
```

Compare counts only when every source responds. The SCU calendar timed out twice during early local runs. Those totals were discarded. The production build then served 473 unique IDs on the local API. Every club game matched the visible portal row on team, opponent, venue and both clocks. Every detail lookup matched its list record.
