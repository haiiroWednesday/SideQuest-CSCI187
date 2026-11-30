# SideQuest

**Find campus events that fit your free time.** SideQuest helps Santa Clara University students discover upcoming activities, save plans, and post events.

## Quick start

Install [Node.js 22.12+](https://nodejs.org/) (Node 24 recommended) and Git, then run:

```bash
git clone https://github.com/haiiroWednesday/SideQuest-CSCI187.git
cd SideQuest-CSCI187/app
npm ci
npm run dev
```

Open the local URL shown in the terminal (usually `http://localhost:5173/`). You can try the app without database credentials.

## What you can do

- **Discover:** Browse upcoming campus events and filter by date and free time. Set-time events must fit in full; drop-ins can match with at least 20 minutes of overlap.
- **Post an event:** Enter a title, host name, description, location, date, and start/end times.
- **My Schedule:** Save or remove plans, revisit them after refreshing, and see scheduling conflicts.

Event times use **America/Los_Angeles**. Events must start and end on the same day. Set-time events require a full fit; a host-designated drop-in also fits when it overlaps free time by at least 20 minutes. Optional accounts and Calendar features depend on server configuration and reviewed database prerequisites; shared editing is not enabled in the release fallback.

The team approved verified SCU sign-in for shared event posting on November 30. That change is under review and is not yet the behavior of the RC121 fallback; public browsing remains available. See the [release evidence ledger](docs/RC121_RELEASE_EVIDENCE.md) for current deployment and feature status.

## Where events are saved

**By default, posts are saved in your browser only.** Other students cannot see them. My Schedule is also stored on the current device.

To share posts between users, configure the Node server with `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Keep both variables on the **server**, never in the browser or Git. Follow the [Supabase setup guide](docs/SUPABASE_LOCAL_SETUP.md) for the configuration steps.

**Verification note:** The release candidate has real disposable-Supabase and browser acceptance evidence. The public staging site has been reached separately; its final database configuration and enabled feature paths need the checks in the [release evidence ledger](docs/RC121_RELEASE_EVIDENCE.md).

## Test the app

From the `app/` directory:

```bash
npm test
npm run test:coverage
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm run test:coverage` measures Vitest statement, branch, function and line coverage for production code under `app/src/` and `app/server/`. Inspect `app/coverage/index.html` for uncovered paths or download the CI coverage artifact. The report excludes Playwright and SQL execution, and no numerical coverage threshold is enforced.

Stop any running development or production server before the Playwright tests. They start isolated test services and must not connect to the team's live database. For production startup and detailed setup, see the [app README](app/README.md).

## Project documentation

- [Requirements](REQUIREMENTS.md) and [technical specifications](SPECIFICATIONS.md)
- [CRC diagram](docs/diagrams/M2_CRC_PREVIEW.md) ([editable file](docs/diagrams/M2_CRC.drawio)) and [ER diagram](docs/diagrams/M2_ER_PREVIEW.md) ([editable file](docs/diagrams/M2_STORAGE_ER.drawio))
- [Diagram-to-code guide](docs/M2_IMPLEMENTATION_DIAGRAMS.md) and [M2 integration verification](docs/M2_INTEGRATION_VERIFICATION.md)
- **Final-project draft:** [architecture & status ledger](docs/FINAL_PROJECT_ARCHITECTURE_TRACEABILITY.md), [final CRC preview](docs/diagrams/FINAL_PROJECT_CRC_PREVIEW.md) ([editable source](docs/diagrams/FINAL_PROJECT_CRC.drawio)), and [final ER preview](docs/diagrams/FINAL_PROJECT_ER_PREVIEW.md) ([editable source](docs/diagrams/FINAL_PROJECT_ER.drawio)). These describe the November 20 unmerged feature branches and proposed future SQL, **not deployed accounts or collaboration**.
- [Team setup](TEAM_SETUP_GUIDE.md) and [MVP playbook](docs/MVP_TEAM_PLAYBOOK.md)

### Final-project integration candidate (November 30, 2026)

The current **unmerged fallback candidate** is [PR #121](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/121) at `d922e1613eff227af7642287417588f4a67f4f4c`. It includes the production design, accounts and personal data ports, group planning behind its flag, Calendar integration, campus map, public catalog notifications and independently collected campus-source code. Different features require different flags, credentials, reviewed schemas and acceptance checks; see the release ledger for exact status.

**Availability:** Browser-local events and Schedule work without credentials. Real disposable-Supabase tests cover email authentication, private groups and personal data; hosted activation requires the reviewed schema and its own security verification. The staging site responds over HTTPS and a catalog-grounded AI suggestion has been observed against labeled test events, but its deployed SHA and upstream provider still require confirmation. Walking times are estimates, and unverified paths or entrances must not be represented as certified accessible routes.

See the [five-point extra-credit evidence plan](docs/FINAL_EXTRA_CREDIT_EXECUTION_PLAN_2026-11-20.md), [as-built candidate architecture](docs/diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.md) (pending review), [deployment gate](docs/FINAL_RELEASE_DEPLOYMENT_GATE.md), [accessibility acceptance](docs/FINAL_ACCESSIBILITY_ACCEPTANCE_2026-11-23.md) and [security acceptance](docs/FINAL_GROUP_SECURITY_STAGING_READONLY.md). All status claims need to be checked again against the exact final release commit.
