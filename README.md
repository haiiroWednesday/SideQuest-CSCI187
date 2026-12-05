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

CI runs on every push and pull request: unit tests and build, browser tests on Chromium, Firefox and WebKit, SQL tests, a disposable real Supabase stack (sign-in, posting, row-level security) and screenshot checks of every approved screen.

## What students can do

- **Discover:** see upcoming events by day. Events come from student posts, SCU's official calendar, club calendars, Bronco Athletics, SCU Presents, Campus Recreation classes, the Leavey undergraduate newsletter and IEEE meetings on campus. Off-campus, staff-only and alumni events are left out. Filter by kind.
- **Ask SideQuest:** describe what you want in plain words ("something active tonight"). The AI suggests real listed events, and the normal fit rule still decides what fits.
- **Busy time:** drag on the week, type times, say a sentence ("class MWF 10 to 11"), or bring in a week from Google Calendar. You check every block before it is added. Discover then shows only events that fit.
- **My Schedule:** plan an event, see your week with clashes side by side, and open a day. Plans of a signed-in student follow them across devices.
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

- [Demo video](docs/SideQuest-demo-video.mp4) (4 min 54 s): every feature, recorded on the live site with real campus events. Three scenes that need a sign-in to record use the test build and say so on screen.
- [Project proposal (P0)](https://docs.google.com/document/d/1sz24aVNedVlzwqg5Iamuo0IYeSwjN80AHVI0s3glTpg/edit)
- [Interview questions and notes (P1)](https://docs.google.com/document/d/1NRX14JTG78lvDj_AUFRzaricBm-QR4vECJiLfvXGu1M/edit) and the [personas, scenarios and requirements drawn from them](https://docs.google.com/document/d/13OOI6XF8nOiJcPj4t3Jdfxqid2EOuCfh78p7x7cYOGE/edit)
- [Usability study](docs/SideQuest-Usability-Study.pdf): notes from all five sessions and the signed consent sheets

The Google documents open for anyone signed in with an `@scu.edu` account.

## Documents

- [Requirements](REQUIREMENTS.md) and [specifications](SPECIFICATIONS.md)
- [Final diagrams](docs/diagrams/final/FINAL_DIAGRAMS.md): architecture, CRC and ER, with the editable [draw.io file](docs/diagrams/final/Editable-Diagrams.drawio)
- [Design decisions](docs/DESIGN_DECISIONS.md) and [usability testing](docs/SIDEQUEST_USABILITY_TESTING.md)
- [Google Calendar setup](docs/GOOGLE_SETUP.md), [app setup and production start](app/README.md), [team setup](TEAM_SETUP_GUIDE.md)
- Earlier milestones: [M1 requirements](docs/history/M1_HISTORICAL_REQUIREMENTS.md), [M2 diagrams](docs/history/M2_IMPLEMENTATION_DIAGRAMS.md)
