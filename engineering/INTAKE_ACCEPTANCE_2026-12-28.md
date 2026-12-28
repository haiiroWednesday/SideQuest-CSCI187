# Public calendar checks, December 28, 2026

**No publication or deployment.** This check ran around 06:45 UTC on December 28, still December 27 in Santa Clara. Event times below are Pacific. The [staging catalog](https://sidequest-csci187-rc121-staging.onrender.com/api/events) served release `2ca0316` with 462 listings. The version and availability checks agreed before and after the read. The public audit counted 406 official listings and 56 independent listings.

## Live catalog and recovery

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
* The February 18 [Mayuko Ono Gray reception](https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/mayuko-ono-gray/) needs a separate identity from the exhibition.
* The February 24 noon [Nnedi Okorafor visit](https://events.scu.edu/live/json/v2/events/id/534797/response_fields/location,group_title,status,description,cost,event_types) shares an all-day parent with the afternoon session. Keep the two sessions separate. The afternoon end remains disputed.

The calendar comparison independently recovered three existing AI Kitchen IDs. Two later meetings fall outside the runtime window. No settings, permissions or stored events changed.
