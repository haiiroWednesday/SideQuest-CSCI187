# Campus event sources, checked by hand — Nov 29, 2026

Checked in a real browser (Cyn's Chrome, signed out of everything), so this file records what a
student's browser sees. Each check can be repeated from a browser console on the source's own site.
Times below are as the sources return them.

| Source | What it is | Machine-readable? | Verdict for ingestion |
|---|---|---|---|
| events.scu.edu (LiveWhale) | The university calendar; every school and office calendar on scu.edu is a LiveWhale group inside it | Yes. `GET /live/json/v2/events/end_date/%2B30%20days/response_fields/location,group_title,status` returns `{meta, links, data}`, 100 per page. On Nov 29: **407 results over 30 days, 5 pages** (`meta.total_pages`, `links.next`). Times are ISO with offset (`date_iso`, `date2_iso`), plus `is_all_day`, `is_canceled`, `is_online`, `repeats`, `location`, `location_latitude/longitude` | **Already used** (`server/scuCalendar.ts`, 45 days, reads every page). Per-group feeds work: `/group/<title>/…`. On Nov 29 these groups had **0** events in 60 days: Campus Recreation, Center for Student Leadership, School of Engineering. Arts & Sciences had 45 (concerts, recitals, talks); Bronco Athletics 13 (home basketball). 80 of the first 100 were timed; 45 of 100 repeat |
| Qlusion ("SCU Events powered by Qlusion", linked from Ciocca Center pages) | The club/RSO event app SCU pages still point to | **No.** `scu.qlusion.com` does not resolve (DNS NXDOMAIN, from Cyn's Mac). `www.qlusion.com` redirects to a GoDaddy parked-domain page. The Ciocca links `scu.edu/cioccacenter/qlusion` and `/contact-us/qlusion` now return scu.edu 404 | **Dead source.** Remove it from the ingestion plan. Club events need another route (SideQuest's own Post form, or CSI's tools if they publish one) |
| santaclarabroncos.com (SIDEARM Sports) | Athletics, all sports | Yes. **`GET /calendar.ashx/calendar.ics?sport_id=0`** returns `text/calendar` (`X-PUBLISHED-TTL:PT120M`). Nov 29: 106 VEVENTs, 47 upcoming, **23 upcoming at home** (`LOCATION` contains "Santa Clara, Calif., Leavey Center"). Fields: UID, DTSTART/DTEND in UTC (`…Z`), LOCATION, SUMMARY, DESCRIPTION, URL. 14 are date-only (TBA times) | **Good second feed.** Keep home games only, skip date-only rows (SideQuest needs a start and an end), convert UTC to America/Los_Angeles. `/services/responsive-calendar.ashx` returned an empty 200; `/api/v2/*` 404. Many home games also appear in LiveWhale "Bronco Athletics", so dedupe by title + start |
| scupresents.scu.edu (vivenu ticketing) | Theatre, dance and music performances (Mayer Theatre, Recital Hall, Mission) | Partly. Next.js page; the home page's `__NEXT_DATA__.props.pageProps.sellerPage.events` holds the season: 45 `start` values (UTC ISO), names, venues. No public JSON API or ICS found without signing in | **Use LiveWhale instead** for most of these (Arts & Sciences group lists concerts and recitals). Scraping `__NEXT_DATA__` would break on any site rebuild and needs the vendor's terms checked first |
| Campus Recreation (scu.edu/recreation) | Malley Center hours, intramurals, fitness classes | Intramurals run on **IMLeagues** (account needed for schedules). Malley hours are a scu.edu calendar page. LiveWhale group "Campus Recreation" had no events | **Not feasible automatically** right now. Hours could come from the map's existing hours data |
| School of Engineering calendar (scu.edu/engineering/news--events/event-calendar) | Engineering talks and student-org events | It is a LiveWhale group view, but the group had 0 events in the next 60 days on Nov 29 | Nothing extra to collect today; the LiveWhale feed already covers it when they post |

## What this means for the ingestion work

- LiveWhale stays the main feed. It already pages correctly; the gap is content, not access: student clubs, recreation and engineering-org events are mostly not in it.
- Add SIDEARM athletics as a second feed (home games, timed only), with dedupe against LiveWhale's Bronco Athletics group.
- Drop Qlusion: the service is gone.
- Club events have no public feed. The honest path for the demo is the SideQuest Post form.
