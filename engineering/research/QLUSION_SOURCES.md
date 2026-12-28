# How Qlusion filled its SCU calendar

Reviewed December 28, 2026. **Twenty monthly captures from January 2025 through August 2026 contain the same 47 meeting records.** All 47 lack an occurrence date. Treat the names as leads to organizers. No row qualifies for a SideQuest event.

[Check all 47 labels against independent publishers](CLUB_PUBLISHERS.md) or [review the likely upstream roster and poster sources](#where-the-club-names-came-from).

## From spreadsheet to published page

The [earlier spreadsheet audit](../QLUSION_AND_FLYER_EVIDENCE.md) traces 43 scheduled entries to an April 2024 import. The next question was which records appeared on the site.

| Public evidence | What it establishes |
| --- | --- |
| [May 11 client](https://github.com/qlusion/website/blob/4846795c63357f8b81daea23082eb31fc21b15d7/src/components/Main.jsx#L12-L25), [May 13 client](https://github.com/qlusion/website/blob/9bc1d9386677dbc0ffaf09e7eed8a521e6b0a59f/src/components/Main.jsx#L12-L28), [September 26 server](https://github.com/qlusion/website/blob/7b2a2991544b3e3fe5d1034c6a556f658d2352a5/src/app/page.jsx#L6-L21) | The active request switched from weekday PHP to local JSON. Next.js later requested the site's own JSON server-side. |
| [October 8, 2024](https://web.archive.org/web/20241008204739/https://qlusion.com/) | All 43 rows match the [May JSON](https://github.com/qlusion/website/blob/35cb779d1b7236a6c2274451b663813e1b4f4e23/public/data.json) in order on name, category, weekday, clock, venue and picture filename. Only 38 pass the [literal weekday check](https://github.com/qlusion/website/blob/19e68b2887b78e1507721ceb6be9a6a13554104c/src/components/HomePage.jsx#L11-L17). Three have trailing spaces, one a plural weekday and one a misspelled range. |
| [October 14 database reader](https://github.com/qlusion/website/blob/85030cf3b3611f49ce8f7371f77414642c0cb586/src/app/page.jsx#L5-L13), [November 15](https://web.archive.org/web/20241115025228/https://qlusion.com/) and [December 13](https://web.archive.org/web/20241213205347/https://qlusion.com/) | Both captures contain 45 identical public meeting records. The [setup instructions](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/README.md#L147-L157) point to a separate project Drive file and images. |
| [January 18, 2025](https://web.archive.org/web/20250118062733/https://www.qlusion.com/) | All 45 names retained their weekdays, categories and venues under new IDs. Two clocks acquired semicolons in place of colons. The two additions give no precise start. Commuter Student Union lists varying Friday evenings and Muslim Student Association says TBD. |

The [directory tab](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/components/HomePage.jsx#L103-L120) embeds the same Airtable view as [SCU's February 2024 directory](https://web.archive.org/web/20240228171041/https://www.scu.edu/csi/organizations/directory/). The meeting reader uses a separate table. The public evidence leaves the original spreadsheet contributors and any off-site collection process unknown.

## Evidence of a bulk reload

The [schema](https://github.com/qlusion/website/blob/f60e2c987188ed79f456c405aa7d0ef2f2dabd94/prisma/schema.prisma#L21-L37) uses CUIDs. Reading the [timestamp field](https://docs.rs/cuid1/latest/cuid1/fn.cuid.html) of public meeting and category IDs dates the first 45 meeting IDs to October 14, 2024, between 23:32 and 23:45 UTC. On December 15 UTC, ten category IDs appeared in 1.897 seconds, then 47 meeting IDs in 64.891 seconds, ending at 05:54:11.431. The [account migration commit](https://github.com/qlusion/website/commit/f60e2c987188ed79f456c405aa7d0ef2f2dabd94) followed about six minutes later.

Sorting by ID timestamp preserves the relative order of all 45 shared meetings. In both batches the categories follow their first appearance in that order, as the [seed loop](https://github.com/qlusion/website/blob/f60e2c987188ed79f456c405aa7d0ef2f2dabd94/prisma/seed.js#L9-L53) predicts. It finds the first record by name, preserves its image and [updates or creates](https://github.com/qlusion/website/blob/f60e2c987188ed79f456c405aa7d0ef2f2dabd94/prisma/seed.js#L118-L153) without expiring omitted rows. The pattern supports a reload. ID timestamps cannot establish when a club confirmed its schedule.

## How to check freshness

Read the embedded page data as JSON without executing scripts. Discard contacts and administrator objects. Compare the ordered public meeting fields, including record IDs and image URLs. Every monthly sample matches. All dates, recurrence settings and structured clock fields are null. The [editor's active fields](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/components/EventCRUD/EventForm.jsx#L17-L28) omit those controls. The samples cannot exclude intervening edits. The [live site](https://www.qlusion.com/) returned HTTP 503 during this check.

| Year | Wayback captures by UTC date |
| --- | --- |
| 2025 | [Jan 18](https://web.archive.org/web/20250118062733/https://www.qlusion.com/) · [Feb 7](https://web.archive.org/web/20250207082712/https://www.qlusion.com/) · [Mar 27](https://web.archive.org/web/20250327171702/https://www.qlusion.com/) · [Apr 18](https://web.archive.org/web/20250418070924/https://www.qlusion.com/) · [May 16](https://web.archive.org/web/20250516143353/https://www.qlusion.com/) · [Jun 16](https://web.archive.org/web/20250616130131/https://www.qlusion.com/) |
| 2025 | [Jul 14](https://web.archive.org/web/20250714041308/https://www.qlusion.com/) · [Aug 9](https://web.archive.org/web/20250809025334/https://www.qlusion.com/) · [Sep 14](https://web.archive.org/web/20250914181731/https://www.qlusion.com/) · [Oct 13](https://web.archive.org/web/20251013062505/https://www.qlusion.com/) · [Nov 19](https://web.archive.org/web/20251119074448/https://www.qlusion.com/) · [Dec 12](https://web.archive.org/web/20251212034455/https://www.qlusion.com/) |
| 2026 | [Jan 15](https://web.archive.org/web/20260115150654/https://www.qlusion.com/) · [Feb 12](https://web.archive.org/web/20260212193120/https://www.qlusion.com/) · [Mar 15](https://web.archive.org/web/20260315144557/https://www.qlusion.com/) · [Apr 19](https://web.archive.org/web/20260419083956/https://www.qlusion.com/) · [May 21](https://web.archive.org/web/20260521080356/https://www.qlusion.com/) · [Jun 10](https://web.archive.org/web/20260610184800/https://www.qlusion.com/) · [Jul 20](https://web.archive.org/web/20260720222735/https://www.qlusion.com/) · [Aug 10](https://web.archive.org/web/20260810172247/https://www.qlusion.com/) |

## SideQuest checks

- **First paint.** All 20 snapshots initially say there are no events. The August 10 page carries 12 Monday records. [State starts empty](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/lib/Providers.jsx#L9-L14) until a [client effect filters the data](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/components/HomePage.jsx#L20-L41). A local replay with [archived CSS](https://web.archive.org/web/20250714043935/https://www.qlusion.com/_next/static/css/57e7aea5f8732f8d.css) put the first card 550 pixels down a 390 × 844 screen. Show useful listings early and reserve empty results for a completed request.
- **Campus date.** The [picker](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/components/FiltersMenu.jsx#L103-L109) constructs local midnight. Replaying October 12, 2026 in New York selects Monday while the Pacific label says October 11. Use a campus date throughout filtering and display.
- **Calendar accuracy.** Replaying the [clock conversion](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/lib/calendar.js#L22-L59) on the 47 rows yields 14 assumed ends, three meridiem ambiguities, two nonnumeric starts and two out-of-range hours (550 and 730). Counts overlap. The [download handler](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/app/api/calendar/route.js#L4-L17) serves a stored export. This replay cannot establish what subscribers received. Require a dated organizer source and explicit start and end before offering a calendar action.

## Where the club names came from

The strongest lead is SCU’s own registration roster. The [May 5, 2024 edition](https://web.archive.org/web/20240624205939/https://www.scu.edu/csi/organizations/directory/), captured June 24, contains **151 of the 157 names** in Qlusion’s [April spreadsheet import](https://github.com/qlusion/website/commit/0afb0b10ac2857ccda05945733b5a42d6bb130d0). All 151 match the category and appear in the same relative order. The two even share the spelling “Queer People of Color Associtation.” The May edition postdates the import. This supports a common earlier list, while the original handoff remains unknown.

SCU says clubs select their categories and renew in May. Comparing the [August 23 edition](https://web.archive.org/web/20241105072756/https://www.scu.edu/csi/organizations/directory/), captured November 5, with the later Qlusion records shows the same changes. Clara Craft Club moved from Special Interest to Recreational, Future Child Advocates from Service to Social Justice, and Queer and Qualified became Queer & Qualified in Business.

| Qlusion records | Exact names in SCU May edition (160) | Exact names in SCU August edition (153) |
| --- | ---: | ---: |
| April spreadsheet, 157 named rows | 151 | 75 |
| April spreadsheet, 43 rows with both weekday and clock text | 41 | 21 |
| [April JSON, 43 records](https://github.com/qlusion/website/blob/45b88be7acf3faa0fb70dd45fb593aefc214ccb9/public/data.json) | 39 | 20 |
| [November 15, 45 records](https://web.archive.org/web/20241115025228/https://qlusion.com/) | 25 | 34 |
| [January 18, 2025, 47 records](https://web.archive.org/web/20250118062733/https://www.qlusion.com/) | 27 | 36 |

The April JSON lost two exact May matches through character substitution in Latiné and the ACM Women’s Chapter. The change from 43 to 45 was a substantial revision. Of the 45 November names, 21 appear verbatim in the April JSON and 22 in the original SQL schedule. All 34 exact November matches occur in the same order and category as the August roster. The next import retained all 45 names and added Commuter Student Union and Muslim Student Association. Both already appeared on both SCU rosters. Muslim Student Association had also appeared in April’s schedule.

### Accounting for all 47 meeting labels

Beyond the 36 exact August matches, six names have clear spelling or campus-name variants. All six match the official category.

| Qlusion | SCU August roster |
| --- | --- |
| SCU Pre-Dental Society | Pre-Dental Society |
| SCU Sociology Club | Sociology Club |
| Barkada of SCU | Barkada |
| Ka Mana'o O Hawai'i | Ka Mana&#96;o O Hawai&#96;i |
| Korean Student Association of Santa Clara University | Korean Student Association |
| Santa Clara University Photography Club | Photography Club |

Four more labels refer to Engineers Without Borders, with separate entries for Engineering, Education, PR and the general meeting. One parent organization does not establish a shared schedule. The last label, SCU Scriptless Improv, is absent from the August roster. The May roster lists Santa Clara Scriptless. The April import gives its short name as SCU Improv, and [SCU’s College of Arts and Sciences](https://www.scu.edu/cas/about-the-college/student-ambassadors/) independently names Scriptless Improv. That accounts for **44 likely parent organizations** across the 47 labels. The [organizer check](CLUB_PUBLISHERS.md) tracks later changes in names and meeting times.

### What the evidence supports

The [February 2024 SCU directory](https://web.archive.org/web/20240228171041/https://www.scu.edu/csi/organizations/directory/) links a club update form and embeds Airtable view `shr0cCfcwDyg7lRur`. Qlusion [embedded that same view on April 15](https://github.com/qlusion/website/blob/a1a6a4a27272413beb46bfac6ec6ce333e2d5c3b/src/components/Main.jsx#L78), five days **after** the spreadsheet import. SCU’s [annual renewal instructions](https://web.archive.org/web/20240418230113/https://www.scu.edu/csi/organizations/rso/renew/) document a registration form. The forms’ historical responses are unavailable. Neither published roster gives weekly times or rooms. No public evidence ties the meeting fields to a particular form, scraper or collection team. Use the current roster to locate publishers, then require dated evidence from the organizer.

To reproduce the counts, read the ten RSO category panels in page order, split their line breaks, decode HTML entities and trim whitespace. Compare case-sensitive full names without folding punctuation or expanding aliases. Read the original SQL tuples as text without executing them. Retain only the organization, category and schedule-presence flags. For Qlusion’s later pages, decode the embedded public meeting names and categories and order by the base-36 timestamp in characters 2–9 of the event ID. Compare only the names found verbatim in the corresponding SCU edition. The ordering claim excludes aliases. The directory lists many clubs alphabetically, so order alone would be weak evidence.

### Testing the schedule against the publishers

The [MCC calendar archived June 6, 2024](https://web.archive.org/web/20240606033122/https://www.mccscu.com/calendar-events) has two graphics. Compare the first graphic for general meetings with [the later poster](https://images.squarespace-cdn.com/content/v1/602d60bdf31b0e49a2be2094/97a5989e-9445-41af-9b20-9983d7c5755b/Club+Meeting+Times.png). The [archived general meeting graphic](https://images.squarespace-cdn.com/content/v1/602d60bdf31b0e49a2be2094/75355ba1-9678-4cf8-bf82-bd07e15487cb/Screenshot+2023-11-13+at+6.20.37+PM.png) is undated on its face. Neither general meeting poster establishes a current date. The [MCC profile](https://www.mccscu.com/cultural-clubs/asa) resolves ASA to African Student Association despite Armenian Student Association sharing the abbreviation in the spreadsheet. SQL explicitly labels South Asian Undergrad Student Association as Intandesh.

| Schedule | Poster | Full PM intervals matching | Start only | Matching digits without AM/PM | Different weekday or start |
| --- | --- | ---: | ---: | ---: | ---: |
| April SQL, 14 MCC rows | Archived | 11 | 2 | 1 | 0 |
| April SQL, 14 MCC rows | Later | 4 | 1 | 0 | 9 |
| Last 47, 13 MCC rows | Archived | 9 | 1 | 0 | 3 |
| Last 47, 13 MCC rows | Later | 6 | 1 | 1 | 5 |

The April import gives only the starts for Igwebuike and QPOCA, and omits AM/PM for KSA. USAA and MENA have names but no schedule in April. The later 47 omit QPOCA, VSA and Intandesh.

| Match in the last 47 | Organizations |
| --- | --- |
| Both posters | JSA, Barkada, Hawaiʻi, MENA, Igwebuike (start only) |
| Archived only | ASA, CSA, Hermanas, KSA, TLC |
| Later only | APSU, USAA, LSU (AM/PM missing) |

Across all organizations, 23 names match between April SQL and the final 47. Nine additional likely aliases cover Queer & Qualified, Sociology, Microfinance, APSU, ACM, Young Life, DayBreak, Japanime and Filmmakers. Of the resulting 32 pairs, 13 match full day and interval, eight match explicit start only, and four require interpreting missing AM/PM or malformed clocks. Muslim Student Association has no numeric time in either edition. Six changed weekday or start time, including APSU and LSU. The other four were Queer & Qualified, ACM, Young Life and Broncos for Life. Room changes matter even when the time is identical. Microfinance moved from Kenna 105 to 104 in the listings.

Three independent checks show why dated records matter. Times are in America/Los_Angeles.

- The [Queer & Qualified calendar](https://calendar.google.com/calendar/ical/queerandqualified%40gmail.com/public/basic.ics) has an April 25, 2024 visit to Painting Club, Thursday 18:00–19:00 at Dowd 320. All three details agree with the April Painting Club entry, which disappeared from later listings. On October 2, October 16 and November 13, the calendar places Queer & Qualified events on Wednesdays 18:00–19:00 in Graham 163, agreeing with the later listing.
- The [ACM calendar](https://www.scuacm.com/calendar) records April 9 and 16, 2024 meetings beginning Tuesday at 17:45. The April JSON agrees and the SQL time is 15 minutes early. The April 10 ACM-W workshop ended at 19:00, half an hour after the listed end. The November 19 ACM occurrence moved to Wednesday, November 20 at 17:00.
- [NSBE](https://nsbescu.org/) lists Mondays at 19:15 in Graham 164. Both Qlusion editions give the same start in Heafey 125. The published page lacks an effective term.

The matches show that the publishers can independently corroborate particular dates or fields. The collection method used by Qlusion remains undocumented.
