# SideQuest final project: where each deliverable is

Markdown and PNG diagrams open in the browser. The MP4 can also be downloaded if playback is unavailable. The rest of this folder holds working notes, acceptance records and design history.

| Deliverable | File |
| --- | --- |
| Proposal and interview summary | [PROPOSAL_AND_INTERVIEW_SUMMARY.md](PROPOSAL_AND_INTERVIEW_SUMMARY.md) |
| User requirements | [REQUIREMENTS.md](../REQUIREMENTS.md) |
| Specifications | [SPECIFICATIONS.md](../SPECIFICATIONS.md) |
| Architecture and CRC diagrams | [CRC-Diagram.png](diagrams/final/CRC-Diagram.png), [Architecture-Overview.png](diagrams/final/Architecture-Overview.png), notes in [FINAL_DIAGRAMS.md](diagrams/final/FINAL_DIAGRAMS.md) |
| ER diagram | [ER-Diagram.png](diagrams/final/ER-Diagram.png), physical schema details in [FINAL_DIAGRAMS.md](diagrams/final/FINAL_DIAGRAMS.md#er) |
| Usability test: summary, questions, notes from each session | [SIDEQUEST_USABILITY_TESTING.md](SIDEQUEST_USABILITY_TESTING.md) |
| Usability test: everything above plus all five signed sheets, one PDF | [SideQuest-Usability-Study.pdf](SideQuest-Usability-Study.pdf) |
| Demo video (4:59) | [SideQuest-demo-video.mp4](SideQuest-demo-video.mp4) |
| Extra credit: video timestamps, implementation and rationale | [EXTRA_CREDIT.md](EXTRA_CREDIT.md) |
| Implementation code | [app/src](../app/src), server in [app/server](../app/server), database in [supabase](../supabase) |
| Unit tests | [app/tests](../app/tests), browser tests in [app/e2e](../app/e2e) |

## What students can do

- **Discover:** see upcoming events by day. Events come from student posts, SCU's official calendar, club calendars, Bronco Athletics, SCU Presents, Campus Recreation classes, the Leavey undergraduate newsletter and IEEE meetings on campus. Off-campus, staff-only and alumni events are left out. Filter by kind.
- **Ask SideQuest:** describe what you want in plain words ("something active tonight"). The AI suggests real listed events, and the normal fit rule still decides what fits.
- **Busy time:** drag on the week, type times, say a sentence ("class MWF 10 to 11"), or bring in a week from Google Calendar. You check every block before it is added. Discover then shows only events that fit.
- **My Schedule:** plan an event, see your week with clashes side by side, and open a day. Signed in, plans of student posts and your busy time follow your account to any device. Plans of campus listings stay in the browser you made them in, filed under your account, so no one else who signs in there sees them.
- **Map and Walk there:** see events and your plans on the SCU campus map and get a walking route along campus paths. The paths come from OpenStreetMap and are not checked on foot, so times are estimates.
- **Post an event:** sign in with an `@scu.edu` email code, pick a campus building and room, and post. Only the account that posted an event can edit or delete it.
- **Report a post:** a signed-in student can report a student post as not real or wrong. Enough reports hide it with no one approving (off until its SQL is applied).
- **Live updates:** a new post appears in every open browser without a reload (WebSockets).
- **Install:** add it to a phone's home screen.

Event times use `America/Los_Angeles`. An event starts and ends on the same day.

**Switched off on the live site:** Groups (friend groups, invites, shared answers) and Someday (undated ideas). Their code and tests are kept. See [Deferred](../REQUIREMENTS.md#deferred-agreed-not-built-yet).

## How it is built

React + TypeScript + Vite in the browser, one Node server for the API and WebSockets, Supabase (PostgreSQL with row-level security) for data. The browser talks only to the Node server, which holds every key.

The code follows MVC: Views (`app/src/view/`) call Controllers (`app/src/controller/`), which use Models (`app/src/model/`). Storage, live notices, sign-in, Google and AI sit behind swappable ports on the server (`app/server/`).

## Development references

[Design decisions](DESIGN_DECISIONS.md) · [Google Calendar setup](GOOGLE_SETUP.md) · [Supabase setup](SUPABASE_LOCAL_SETUP.md) · [M1 requirements](history/M1_HISTORICAL_REQUIREMENTS.md) · [M2 diagrams](history/M2_IMPLEMENTATION_DIAGRAMS.md)
