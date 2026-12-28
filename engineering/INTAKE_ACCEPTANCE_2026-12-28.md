# Public calendar checks, December 28, 2026

**No publication or deployment.** This check ran around 06:45 UTC on December 28, still December 27 in Santa Clara. Event times below are Pacific. The [staging catalog](https://sidequest-csci187-rc121-staging.onrender.com/api/events) served release `2ca0316` with 462 listings. The version and availability checks agreed before and after the read. The public audit counted 406 official listings and 56 independent listings.

## Live catalog and recovery

### Missing records between cached pages at 08:19 UTC

A fresh read returned 462 listings. Page 8 of the official feed reported 1,163 rows and ended at midnight on February 20. Page 9 reported 1,160 and started on February 22. The next two pages overlapped. The [date query for February 20 and 21](https://events.scu.edu/live/json/v2/events/start_date/2027-02-20/end_date/2027-02-22/response_fields/location,group_title,status,thumbnail,summary,description,cost,has_registration,event_types,tags?page=1) still contained four eligible originals.

| Campus date and time | Missing listing | Effect before the repair |
| --- | --- | --- |
| Feb 20, 1 pm | Women's basketball vs Pepperdine, 525232 | Athletics supplied another ID |
| Feb 20, 5 pm | Men's basketball vs LMU, 525192 | Athletics supplied another ID |
| Feb 21, 10 am | 10AM Mass, 323655 | Missing from Discover |
| Feb 21, 7:30 pm | Sacrament of Reconciliation, 511597 | Missing from Discover |

The [reader](../app/server/scuCalendar.ts) checks the first forward date gap of at most seven days between central pages with different totals. It spends at most one extra request within the existing timeout. The window must fit a single page. Only direct occurrences strictly between the two timestamps enter the usual checks. If the request fails or the page is incomplete, the existing snapshot expiry rules apply. There is no guarantee for same-day gaps, multiple gaps or a publisher changing the rows without changing the total.

At 08:24 UTC I replayed the twelve original responses with the date response, then read the live feeds again. Both runs returned 388 official listings plus 76 independent additions. All 464 IDs matched the earlier capture on title, host, date, start, end, venue and description. The [tests](../app/tests/scu-calendar.test.ts) cover campus dates across UTC midnight, cancellation, private tags, conflicting IDs, empty results and incomplete reads.

### Audience check at 07:40 UTC

The later [Discover review](flow-demo/DISCOVER.md) supersedes the 482 total below. Requesting publisher tags removed 17 listings explicitly marked private. A drop-in advising listing used a space in place of the hyphen and now follows the existing opening-hours rule. The remaining **464** kept their IDs and schedules. One public club description lost an automatically generated meeting footer.

### Athletics follow-up at 07:11 UTC

The local combined build returned **482 distinct listings**. It kept the 462 staging listings below, added the January 10 fitness class and showed 19 additional home games. The [athletics subscription](https://santaclarabroncos.com/calendar.ashx/calendar.ics?sport_id=0) supplied 24 eligible games in 45 days and 55 in 90 days. SCU already listed 12 of the 31 later games. The remaining 19 matched the public [women's tennis](https://santaclarabroncos.com/sports/womens-tennis/schedule), [men's tennis](https://santaclarabroncos.com/sports/mens-tennis/schedule) and [women's water polo](https://santaclarabroncos.com/sports/womens-water-polo/schedule/2027) schedules by game ID, home designation, local date, start and venue. The subscription supplied the ends. The team pages served as a one-time cross-check.

The reader uses the existing subscription on every refresh. Its longer window requires one unique game with explicit UTC times and a matching game URL. The other iCalendars retain 45 days. A 90-day experiment also returned 15 DISC entries including internal team meetings, plus two AI Kitchen sessions with unresolved room differences. They do not count toward the 19 additions.

With a local in-memory catalog, all 482 HTTP detail responses matched Discover during a healthy read, a stalled refresh, a failed refresh and recovery. With feeds offline after the six-hour limit, all 482 lookups returned 503. Staging still served 462 listings at release `2ca0316`.

### Earlier baseline at 06:45 UTC

An isolated checkout combined the PR changes with `master` at `d95db93` (#315). The HTTP catalog used live public calendars and an empty in-memory table for posts. Two reads agreed on 463 unique listings. All 462 staging IDs retained their title, date, start, end and location. The extra listing was [Campus Recreation](https://www.scu.edu/recreation/fitness/fitnessclassschedule/) Pump Strength on January 10 at 16:00. The older release's 14-day window still excluded that Sunday. The preview returned all 21 opening-week classes. A conflicting year in the start sentence or formatted term heading now excludes the schedule.

Two earlier source checks encountered a transient HTTP 503 from fitness and then SCU Presents. A subsequent read returned all configured feeds. In a separate outage simulation after that read, both calendar adapters served known IDs from the cache. Unknown IDs returned 503 instead of a successful null response. Replaying the captured successful responses restored normal missing-ID results. The six-hour expiry and the public availability warning still depend on whether a usable snapshot exists.

## Review of organizer announcements

The local collection used the [December 14 sources](INTAKE_ACCEPTANCE_2026-12-14.md), the [four December 15 additions](INTAKE_ACCEPTANCE_2026-12-15.md), Engineering and both SCU Presents readers. Fifteen of 16 readers returned without a source failure. MCC returned a partial result. The collector exited 1 and the comparison of the retained evidence succeeded. No scheduled run was verified.

| Observation | Review decision |
| --- | --- |
| The [Hawaii](https://www.mccscu.com/cultural-clubs/hawaii) and [QPOCA](https://www.mccscu.com/cultural-clubs/qpoca) profiles exceeded 2.4 MB after decompression. | A 3 MB MCC limit recovered Hawaii. QPOCA still prints an invalid clock. Retain 15 profiles and hold the remaining one. The gallery limit stays unchanged. |
| The [Music department](https://scupresents.org/university-music-concerts/) page exceeded 3.5 MB. | The two department pages now allow 4 MB apiece. Discovery followed 15 routes to 38 showtime pages, excluded 20 outside the review window and held 18 with unverified ends. Two free series remain unexpanded. |
| Four [Images](https://events.scu.edu/arts-and-sciences/event/507182-images-2027) showtimes appeared unmatched because the box office shortens the theatre name. | The official cards have IDs 507182 through 507185. All four now appear in detail review. Seven Coherence showtimes also have candidates under a series title. A same-time discussion is separate. No ticket ID replaces an official ID. |
| Three previously verified Luma pages added an anonymous script attribute. | Historical replay still distinguishes the moved registration from the replacement and the other workshop. No upcoming events resulted. |

All 32 announcement rows stayed held. The comparison flagged 15 for detail checks, six for schedule checks, five possible duplicates and three corrections. Three had no candidate in this catalog.

* The [January 31 workshop](https://www.scu.edu/email/recreation/club-sports---emails/december-club-sports-news/) runs from 11:30 to 14:00 at Malley courts. [Shotokan](https://www.scu.edu/recreation/clubsports/current/shotokan-karate/) describes free student-only workshops and a separate signup. The [club hub](https://linktr.ee/scukarate) links a [public calendar](https://calendar.google.com/calendar/ical/scukarateclub%40gmail.com/public/basic.ics) with 105 event components. The winter practices do not identify this Sunday workshop. Its signup and occurrence ID remain unverified.
* The February 18 [Mayuko Ono Gray reception](https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/mayuko-ono-gray/) needs a separate identity from the exhibition. The overview, detail and exhibition description agree on 17:00–18:00. The reader now compares all three and keeps the exhibition ID out of reception matching.
* The February 24 noon [Nnedi Okorafor visit](https://events.scu.edu/live/json/v2/events/id/534797/response_fields/location,group_title,status,description,cost,event_types) shares an all-day parent with the afternoon session. The [organizer's registration form](https://forms.gle/NRDcinpWtFjRM7ao8) confirms the 12:00–12:45 meet and greet. Its link identifies a form, and the session still needs a separate calendar identity. The afternoon end remains disputed.

Two later gallery receptions are outside the review window. The reader carries both published intervals forward for correction review. The [April 8 detail](https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/looking-closely-observation--practice/) starts at 17:00 and [the calendar description](https://events.scu.edu/live/json/v2/events/id/506163/response_fields/location,group_title,status,description,cost,event_types) starts at 17:30. The [May 14 detail](https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/senior-art-exhibition/) ends at 18:30 and [the calendar description](https://events.scu.edu/live/json/v2/events/id/506164/response_fields/location,group_title,status,description,cost,event_types) ends at 18:00.

The calendar comparison independently recovered three existing AI Kitchen IDs. Two later meetings fall outside the runtime window. No settings, permissions or stored events changed.
