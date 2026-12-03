# SideQuest

**Find campus opportunities that fit your free time.** SideQuest helps Santa Clara University students discover activities, manage plans and remember ideas for later.

## Quick start

Install [Node.js 22.12+](https://nodejs.org/) (Node 24 recommended) and Git, then run:

```bash
git clone https://github.com/haiiroWednesday/SideQuest-CSCI187.git
cd SideQuest-CSCI187/app
npm ci
npm run dev
```

Open the local URL shown in the terminal (usually http://localhost:5173/). No external credentials are required for the browser-local mode.

## Student workflows

- **Discover:** Browse upcoming events, filter by category and tags, and compare events with available time. Set-time events require the whole interval to fit; host-marked drop-ins require at least 20 shared minutes.
- **My Schedule:** Save and remove events, mark busy times, and see overlaps in the weekly schedule. Removing a personal plan does not remove a public event.
- **Someday:** Save undated ideas, edit their text, delete them after confirmation, or connect them to a real event without automatically registering or inviting anyone. Editing and deleting are introduced in PR #179 and require release CI before claiming availability on master.
- **Post:** Create a campus listing with title, host, description, location, date and start/end times. Host event editing/deletion depends on the approved database ownership configuration.
- **Map:** Explore campus buildings and event locations. Walking estimates and external directions have different data sources; unavailable routes and accessibility limitations must remain explicit.
- **Optional connected services:** SCU and independent campus calendars, email-code sign-in, account storage, Google Calendar, AI-assisted discovery and public catalog WebSockets depend on server configuration. The public catalog and local workflows remain separate from private account data.

Event times use America/Los_Angeles. Imported listings require a verified start. Current catalog code marks estimated ends separately when a source omits its end; the earlier requirements specify mandatory published ends. This policy needs reconciliation in the final specification. Do not describe an estimate as a verified end.

## Storage and connected services

Without a configured backend, posts, plans and Someday ideas stay in the current browser. With a shared catalog, events are served by a Node API backed by Supabase and optional read-only feed adapters. Where accounts are enabled, the server forwards a verified student token to owner-scoped personal storage. Do not assume every optional workflow is enabled on a given deployment.

Use the [application setup guide](app/README.md), [environment template](app/.env.example), and [Supabase setup guide](docs/SUPABASE_LOCAL_SETUP.md). Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and any optional provider credentials on the **server only**. Never commit .env.local, tokens or keys. Do not activate review-only SQL without the database owner's approval.

## Build and test

From app/:

```bash
npm run build
npm start
```

Stop any running development or production server before running tests.

```bash
npm test
npm run test:coverage
npm run test:rubric
npm run test:mutation:pilot
npx playwright install --with-deps chromium firefox webkit
npm run test:e2e
```

The browser suite uses isolated fixtures and must never touch the team's live database. The production build type-checks and scans the browser bundle for credential markers. Coverage is reported at app/coverage/index.html; a coverage percentage does not prove behavioral correctness.

## Architecture and release evidence

React Views render; Controllers coordinate; Models own domain rules. Replaceable ports and adapters isolate external data, personal storage, media and WebSocket notifications. See the [Nov 30 as-built architecture](docs/diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.md) and its [editable diagram](docs/diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.drawio).

**Deployment evidence, not a guarantee about the latest head:** the Nov 30 architecture records shared catalog, live updates, AI, email sign-in and account tables on staging; groups and Google walking routes were off. [PR #173](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/173) reports Dec 1 verified-SCU posting activation and anonymous-write refusal, with a real signed-in hosted post and OTP template still outstanding. Confirm all current flags and the exact deployed commit before demonstration.

## Project documentation

- [User requirements](REQUIREMENTS.md) and [technical specifications](SPECIFICATIONS.md)
- [Final-project rubric and extra-credit acceptance](docs/FINAL_RUBRIC_ACCEPTANCE_2026-12-02.md)
- [Testing and traceability](docs/TESTING_STANDARDS_AND_TRACEABILITY.md)
- [Architecture and status ledger](docs/FINAL_PROJECT_ARCHITECTURE_TRACEABILITY.md)
- [Final CRC draft](docs/diagrams/FINAL_PROJECT_CRC_PREVIEW.md) ([editable](docs/diagrams/FINAL_PROJECT_CRC.drawio)) and [final ER draft](docs/diagrams/FINAL_PROJECT_ER_PREVIEW.md) ([editable](docs/diagrams/FINAL_PROJECT_ER.drawio)); reconcile against the exact final release and actual database before submission.
- [Accessibility acceptance](docs/FINAL_ACCESSIBILITY_ACCEPTANCE_2026-11-23.md), [deployment gate](docs/FINAL_RELEASE_DEPLOYMENT_GATE.md) and [extra-credit plan](docs/FINAL_EXTRA_CREDIT_EXECUTION_PLAN_2026-11-20.md) (historical procedures; current acceptance status is in the Dec 2 rubric ledger).
- Historical milestone materials: [M2 CRC](docs/diagrams/M2_CRC_PREVIEW.md), [M2 ER](docs/diagrams/M2_ER_PREVIEW.md), [diagram-to-code guide](docs/M2_IMPLEMENTATION_DIAGRAMS.md), [team setup](TEAM_SETUP_GUIDE.md) and [MVP playbook](docs/MVP_TEAM_PLAYBOOK.md).
