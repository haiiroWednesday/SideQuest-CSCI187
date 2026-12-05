# SideQuest

**Find campus events that fit your free time.** SideQuest shows Santa Clara University students what is happening on campus, checks which events fit around their classes, and keeps their plans in one week view.

Live site: <https://sidequest-csci187-rc121-staging.onrender.com> (Render, deployed from `master`). `GET /api/version` returns the commit it is running.

## Run it

Install [Node.js 22.12+](https://nodejs.org/) (24 recommended) and Git, then run:

```bash
git clone https://github.com/haiiroWednesday/SideQuest-CSCI187.git
cd SideQuest-CSCI187/app
npm ci
npm run dev
```

Open the address the terminal prints (usually `http://localhost:5173/`). With no settings, the app runs on browser-only storage and says so on screen.

To use the team database, copy `app/.env.example` to `app/.env.local` and fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Keep every key on the server. Never put one in Git or in a `VITE_` variable. See the [Supabase setup guide](docs/SUPABASE_LOCAL_SETUP.md).

## Test it

From `app/`:

```bash
npm test                         # Vitest: models, controllers, views, server
npm run build                    # type-check, build, scan the browser bundle for keys
npx playwright install chromium
npm run test:e2e                 # real-browser tests on isolated test services
npm run test:coverage            # coverage report in app/coverage/index.html
```

Stop any running dev server before `npm run test:e2e`. The browser tests start their own isolated services and never touch the team database. SQL policy tests run in CI against a throwaway PostgreSQL (`supabase/tests/run-all.sh`).

CI runs on every push and pull request: unit tests and build, 57 browser tests on Chromium plus the cross-browser test on Firefox and WebKit, and SQL tests in a throwaway PostgreSQL. Pull requests also run a disposable real Supabase stack (sign-in, posting, row-level security) and screenshot checks of every approved screen.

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

**Switched off on the live site:** Groups (friend groups, invites, shared answers) and Someday (undated ideas). Their code and tests are kept. See [Deferred](REQUIREMENTS.md#deferred-agreed-not-built-yet).

## How it is built

React + TypeScript + Vite in the browser, one Node server for the API and WebSockets, Supabase (PostgreSQL with row-level security) for data. The browser talks only to the Node server, which holds every key.

The code follows MVC: Views (`app/src/view/`) call Controllers (`app/src/controller/`), which use Models (`app/src/model/`). Storage, live notices, sign-in, Google and AI sit behind swappable ports on the server (`app/server/`).

## Deliverables

Every deliverable, in the order the assignment lists them, is linked from [docs/README.md](docs/README.md).

- [Proposal and interview summary](docs/PROPOSAL_AND_INTERVIEW_SUMMARY.md)
- [Project proposal (P0)](https://docs.google.com/document/d/1sz24aVNedVlzwqg5Iamuo0IYeSwjN80AHVI0s3glTpg/edit)
- [Interview questions and notes (P1)](https://docs.google.com/document/d/1NRX14JTG78lvDj_AUFRzaricBm-QR4vECJiLfvXGu1M/edit) and the [personas, scenarios and requirements drawn from them](https://docs.google.com/document/d/13OOI6XF8nOiJcPj4t3Jdfxqid2EOuCfh78p7x7cYOGE/edit)
- [Usability study](docs/SideQuest-Usability-Study.pdf): notes from all five sessions and the signed consent sheets

The Google documents open for anyone signed in with an `@scu.edu` account.

## Extra credit: where to see each one

Times are in the [demo video](docs/SideQuest-demo-video.mp4). Everything marked live was recorded on the hosted site on Dec 4.

| Extra credit | See it working | Code and tests |
| --- | --- | --- |
| Advanced architecture | Ports and adapters: [architecture diagram](docs/diagrams/final/FINAL_DIAGRAMS.md) | `app/server/` ports, `app/src/model/eventCatalog.ts` |
| Realtime WebSockets | 4:42, a post appears in a second browser without a reload | `app/server/catalogRealtime.ts`, `e2e/catalog.realtime.spec.ts` |
| External systems | 2:10 live: Google Calendar connects and real busy times come in. 1:03 live: SCU and club calendars | `app/server/googleCalendar.ts`, `e2e/google-import.spec.ts`, `app/server/scuCalendar.ts` |
| Automated E2E | Playwright in CI on every push and pull request: 57 tests on Chromium, the tagged cross-browser test on Firefox and WebKit, plus the screenshot checks on pull requests | `app/e2e/`, `.github/workflows/` |
| AI integration | 1:25 live: Ask SideQuest suggests two real weekend events; 1:43 live: a sentence becomes busy time | `app/server/aiDiscover.ts`, `app/server/aiAssist.ts`, `e2e/integration.live-ai.spec.ts` (needs the server key, so CI skips it) |
| Security | 0:05 live: a gmail address is refused. 0:15 live: SCU email and a real emailed code. Only the poster can edit or delete (row-level security) | `app/server/emailAuthApi.ts`, `supabase/tests/`, the real-supabase CI job |
| Accessibility | 4:29: keyboard only, visible focus, Escape returns focus | `e2e/accessibility.spec.ts`, `e2e/accessibility-release-gate.spec.ts` |
| Publishing | The live site above | `render.yaml` |
| Advanced libraries | React, `ws` WebSockets, `ical.js`, Supabase client, `perfect-freehand` | `app/package.json` |

### How each one works, and why we chose it

- **Advanced architecture.** Views call Controllers, which use Models, and every outside service (database, live notices, sign-in, Google, AI, campus feeds) sits behind a port on the server. Tests run the same app on in-memory adapters, and the live site swaps in Supabase without touching a screen. We chose it because SideQuest talks to many outside sources, and each had to be testable without the others.
- **Realtime WebSockets.** When an event is posted, edited or deleted, the server sends a short notice over `/api/events/live`, and every open screen re-reads the catalog from the API. The notice carries only an event ID, never its details, so a forged message cannot change what anyone sees. We chose it because a plan made from a stale list is a wrong plan, which the P1 interviews raised (registration closing, details changing while a group decides).
- **External systems.** Google Calendar's free/busy API brings in a student's busy times with read-only access by default. The SCU calendar, club calendars, Bronco Athletics and other public campus feeds are read live and merged into Discover. We chose them because both interviewees found plans across many apps and calendars, and adding busy time by hand was the weakest part of our usability tests.
- **Automated E2E.** Playwright drives real browsers through posting, planning, the schedule, Google import, Ask SideQuest and the map on every push and pull request, and pull requests also compare the approved screens against stored screenshots. We chose it because unit tests could not catch a screen that broke, and with four people merging, a failing check stopped a bad merge before review.
- **AI integration.** Ask SideQuest sends the student's words and the list of upcoming events to the model on the server. The model may only pick event IDs from that list, and the server checks every time window again with the same fit rule, so the AI cannot invent an event or call one a fit. A typed sentence such as "class MWF 10 to 11" becomes busy blocks the student checks before keeping. We chose it because the primary persona already searched with AI, and in usability testing Mark searched only by typing.
- **Security.** Only a verified `@scu.edu` email code can post. The token lives in tab memory only, every key stays on the server, and Supabase row-level security lets only the posting account edit or delete its event and keeps each student's plans and busy time private. We chose it because anyone could post a made-up event before, and the team cannot screen posts as SideQuest grows.
- **Accessibility.** Core screens work by keyboard with visible focus, Escape closes an opened event and returns focus, and an automated axe scan of Discover, an opened event, the Post form and My Schedule fails CI on any serious or critical WCAG A/AA finding. The map keeps a keyboard way in when location is denied. We chose it because a campus app has to work for every student. A fit mark always says in words what the colour shows.
- **Publishing.** The site runs on Render, deployed from `master`, and `/api/version` reports the commit it was built from, so anyone can check that the live site runs the tested code. We chose it so the usability tests and the demo used the real hosted app.
- **Advanced libraries.** `ws` runs the live notices, `ical.js` reads the campus calendar feeds, the Supabase client talks to the database from the server, and `perfect-freehand` draws the hand-inked marks on My Schedule. We chose each to avoid writing a fragile version of a solved problem ourselves.

## Documents

- [Requirements](REQUIREMENTS.md) and [specifications](SPECIFICATIONS.md)
- [Final diagrams](docs/diagrams/final/FINAL_DIAGRAMS.md): architecture, CRC and ER, with the editable [draw.io file](docs/diagrams/final/Editable-Diagrams.drawio)
- [Design decisions](docs/DESIGN_DECISIONS.md) and [usability testing](docs/SIDEQUEST_USABILITY_TESTING.md)
- [Google Calendar setup](docs/GOOGLE_SETUP.md), [app setup and production start](app/README.md), [team setup](TEAM_SETUP_GUIDE.md)
- Earlier milestones: [M1 requirements](docs/history/M1_HISTORICAL_REQUIREMENTS.md), [M2 diagrams](docs/history/M2_IMPLEMENTATION_DIAGRAMS.md)
