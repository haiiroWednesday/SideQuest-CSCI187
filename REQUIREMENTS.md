# SideQuest: User Requirements (final project)

**Final version.** This replaces the M2 MVP contract. The M2 version is kept in Git history, and the M1 requirements stay in [engineering/history/M1_HISTORICAL_REQUIREMENTS.md](engineering/history/M1_HISTORICAL_REQUIREMENTS.md). Anything the team agreed on but has not built is listed under **Deferred**, with the reason. Nothing agreed has been dropped without a note there.

## R1: Post a campus event
- A student signs in with an `@scu.edu` email code before posting. SideQuest stores no password.
- A student can post an event with a title, host name, description, location, day, start and end time.
- A student picks a campus building from the map's list and adds a room, or types any other place.
- Only the account that posted an event can edit or delete it.
- A student can say whether people must come for the whole event (set time) or can drop in.
- A student gets clear feedback on each invalid or missing field, and what they typed is kept when a post fails.
- Events can be dated from today through one year ahead in Santa Clara time. An event posted for today must not have started yet.
- Posts are limited to a title of 80 characters, a host name of 60, a location of 120 and a description of 1,000. The title, host and location must each contain a letter or number in any language.
- The host name is display text. It is not a verified organizer identity.

**Acceptance:** A signed-out post is refused. A valid future post succeeds and survives reload. Another account's edit or delete changes nothing. Yesterday, more than a year ahead, a past start today, blank fields, text over the limits, symbol-only names and reversed times are rejected. A failed save says so and never claims success.

## R2: Discover events
- A student can see upcoming events grouped by day, with title, host, place, date and time.
- Two students see the same events when the shared catalog is configured, and a new post appears for the other student without a reload.
- Events from public campus sources appear next to student posts, each with a link to its source: SCU's official calendar, club Google calendars, Bronco Athletics home games, a Luma club calendar, SCU Presents, Campus Recreation fitness classes, the Leavey undergraduate newsletter and IEEE meetings on campus.
- Events off campus, for staff only, for alumni or for applicants are left out.
- An imported event with no published end is listed with an assumed two-hour length and marked "end not given".
- A signed-in student can report a student post as not real or with wrong details. A post that enough students report is hidden, with no team member approving. Reports are private. (Built and tested. It turns on once its review-only SQL is applied and `SIDEQUEST_REPORTS_ENABLED` is set.)
- A student can filter by one or more categories.
- In the shared Discover view, a student can search the full catalog by event, host or place and choose a campus date with matching events. This works without an AI service.
- Loading, empty and failed catalog requests offer appropriate feedback and a retry. External listings depend on their sources being available; an unavailable feed can temporarily reduce the catalog. Discover warns when configured calendar sources have no fresh snapshot.
- Every scheduled showing is its own event with its own ID, even when titles repeat.

## R3: Find events that fit free time
- A student can mark when they are busy on one or more days, by dragging on the day bar or typing times.
- A student can bring in busy time from a typed or spoken sentence and review the proposed blocks before saving. Google Calendar imports the selected week's free/busy information; the student initiates the import and can edit or remove the resulting blocks without changing the original Google calendar.
- My Schedule's plans already count as busy.
- A set-time event fits only when the whole event sits inside a free stretch. Equal boundaries count.
- A drop-in event fits when it is wholly inside a free stretch or shares at least 20 minutes with it. A shorter drop-in must fit in full.
- A listing that gives a start and no end is drawn with an assumed two hours. It can be planned, but a fit that rests on the assumed end is only likely: SideQuest says "Likely fits" or "May run over", never "Fits", and every screen says "end not given".
- Each showing is checked on its own. A production never fits because one of its other showings does.
- Without busy time, Discover shows everything upcoming. Clearing busy time returns to that view without changing plans.

**Acceptance:** A 2:30–3:30pm set-time event fits 2–4pm and 2:30–3:30pm, and does not fit 3–4pm or another day. With showings Fri 8pm, Sat 2–4pm, Sat 7:45pm and Sun 2pm, free time of Sat 1–5pm fits only the Sat 2–4pm showing.

## R4: Plan and revisit My Schedule
- A student can add an event to My Schedule and see plans on a week, with busy time, and open one day to see its plans in time order.
- Adding the same event twice does not duplicate it. Removing a plan never deletes the public event.
- A signed-in student's plans of student posts follow them across devices. Plans of campus listings (SCU calendar, clubs, athletics) are never stored on the server, so they stay in the browser where they were made, under that student's account ID. Another student who signs in on the same browser never sees them. Without signing in, plans stay on this device.
- Overlapping plans are shown side by side without blocking the student.
- Overlapping plans are no clash when there is any order of visits that keeps every set-time plan whole and gives each drop-in at least 20 minutes or its entire duration when shorter. SideQuest finds such an order whenever one exists and says when to drop in.
- A signed-in student's busy time, including saved Google Calendar imports, follows their account across sessions and devices. Signed-out busy time is kept in the browser. Reconnecting Google may be necessary after a server restart, but the saved busy blocks remain.
- A failed busy-time save must report the failure. SideQuest attempts to undo partial changes and re-read the saved data; if recovery cannot be confirmed, it warns that some changes may remain and asks the student to reload to check their busy time.
- When a lookup confirms that a saved event cannot be found, the student is told that it may have been cancelled or moved. A failed lookup or expired feed snapshot offers a retry without removing the saved plan.

## R5: Keep Someday ideas (switched off)
Built and tested, then disabled for release. See [switched off](#built-then-switched-off-for-the-final-release).

## R6: Plan with friends (switched off)
Built and tested, off on the live site. Sign-in itself is live and covered by R1. See [switched off](#built-then-switched-off-for-the-final-release).

## R7: See events on the campus map
- A student can see upcoming events, their plans and their posts on an SCU campus map, narrow it to what fits their free time, and open an event's building from its ticket or from My Schedule.
- Walk there draws a route along the map's campus paths (OpenStreetMap, not checked on foot). With no path, SideQuest says so and never invents a time. Location is asked for only after a tap and is never stored.

## R8: Get optional AI help
- A student can ask for events in plain words (Ask SideQuest on Discover) and get real listed events.
- A student can describe busy time in plain words and get blocks to check before anything is saved.
- AI suggestions only point to real catalog events, and the normal fit rules still decide what fits.
- When the AI service is off or fails, Ask SideQuest still finds events by the words in their name, host or place.

## R9: Dependable, secure and usable
- The app works with a keyboard and a screen reader, stays readable on phones, and can be installed as a home-screen app.
- Views talk to Controllers. Controllers coordinate. Models own rules and data.
- Core business logic is tested for expected behavior, boundary conditions, invalid inputs and failure states. CI builds the app and runs unit, browser and SQL tests on every push.
- All database, AI and Google keys stay on the Node server. The browser bundle is scanned for credentials on every build.

## From the interviews to these requirements

The P1 interviews produced two personas and the user requirements in the [personas, scenarios and requirements doc](https://docs.google.com/document/d/13OOI6XF8nOiJcPj4t3Jdfxqid2EOuCfh78p7x7cYOGE/edit). Jordan, the primary persona, has a short free window and wants one activity that fits it. Maya, the secondary persona, mostly needs her friends' real availability. The final release serves Jordan's individual flow on campus. Group coordination was built (R6) and then switched off, so the needs that depend on it are not met on the live site.

| P1 requirement area | What the final release does | Status |
| --- | --- | --- |
| Find activities that fit a free period | Busy time, fit marks and the Fits filter (R3) | Met |
| Search by interest | Kinds of event (R2), Ask SideQuest and word search (R8) | Met |
| See location, time and duration; tell whether it is on when I can go | Tickets and the fit mark (R2, R3), assumed ends flagged | Met |
| Know whether I can get there | Campus map and walking estimate (R7). The walk never decides a fit. | Partly: campus on foot only |
| Understand why an activity does not fit | "35 min over", "30 min early", "Only 15 min" on the fit mark (R3) | Met |
| Say when I am available, and change it | Busy time by dragging, typing, a sentence or Google Calendar (R3) | Met. Tentative availability is not modelled. |
| Find alternatives when a plan stops working | The clash sheet and drop-in order (R4) | Partly: for one student's own plans |
| Shared availability, coordinating with friends, sharing and agreeing on a plan | Groups (R6) | Built, switched off |
| Save an activity for later, including one found elsewhere | Someday ideas (R5) | Built, switched off |
| Budget, transport, weather filters; past activities and ratings | None | Not built: campus events are mostly free and reached on foot, and P1 left ratings as an open question |

## Built, then switched off for the final release

These were built and tested, then put away by team decision. Their code and tests stay in the repository. They are not shown on the live site and are not claimed as working features.

| Feature | Decision | What is kept |
| --- | --- | --- |
| **Someday ideas** (save an undated idea, later link it to a real event) | Disabled: no tab or link. | `model/someday.ts`, `controller/someday.ts`, `view/SomedayView.tsx` and their tests. |
| **Groups** (sign in, join several groups, propose an event, answer Works, If or Cannot, see friends going) | Off on the live site (`SIDEQUEST_GROUPS_ENABLED=false`). The group tables exist in the database but are closed to the API, which answers 503. | Group API, views, review-only SQL and its tests. |

## Deferred: agreed, not built yet

These were agreed or decided earlier. They stay requirements for later work.

| Requirement | Where it stands | Why it waits |
| --- | --- | --- |
| One production card with a showtime picker, instead of one ticket per showing | Each showing is its own event and ticket. Day-based Discover and per-showing fit are unchanged. An "Also showing" line in the opened ticket is being explored, linked only through a production's own source page. | A full EventSeries table needs a database change and touches Discover, My Schedule and groups. Integration, security and CI come first. Showings must never be grouped by shared title, venue or a general calendar link. |
| Count fitting showings separately from production cards | Not needed while each showing is its own card. | Comes with the production card above. |
| Time TBA listings: events with a date but no start time, held for review | Left out. Events with a start but no end are listed with an assumed two hours (R2). | Needs a review queue and a result type that never counts as a fit. |
| Keep a cancelled or rescheduled showing so saved plans can say "Cancelled" | The SCU import skips cancelled rows. A saved plan then shows the missing-event message from R4. | Needs a status column on events (database change). |
| Post-event photo postcards to hosts | Removed from the user workflow at the owner's direction. Past event history remains. | Outside current scope. |
| Stay inside SideQuest instead of linking out | My day and Walk there open SideQuest screens. The opened ticket still offers the official SCU map and a Google Maps search. | The campus paths come from OpenStreetMap and are not checked on foot, so the outside maps stay as a check. |

**Excluded on purpose:** partial attendance beyond the drop-in rule, travel time deciding a fit, cost, and registration enforcement.

## Supporting documents

See the [technical specifications](SPECIFICATIONS.md), the [README](README.md) and the [final diagrams](docs/04-Architecture/README.md).
