# Run and test SideQuest

For the complete configured release, open [SideQuest](https://sidequest-csci187-rc121-staging.onrender.com). The hosted service includes live feeds, shared Supabase data, SCU sign-in, Google Calendar import and AI.

## Local development

Install Node 24 (or 22.12+) and Git.

```bash
git clone https://github.com/haiiroWednesday/SideQuest-CSCI187.git
cd SideQuest-CSCI187/app
npm ci
cp .env.example .env.local
```

The template already enables the final visual theme. Then run:

```bash
npm run dev
```

Open the URL printed by Vite, usually http://localhost:5173/. Without a shared database, this uses the browser-only fallback. Vite serves the same API handlers as the production Node server.

## Configuration for the connected experience

Two templates are provided: `.env.example` starts with the final appearance and browser-only storage; `.env.connected.example` selects the release feature switches for an authorized configured environment. For a new connected installation, copy the latter to the ignored `.env.local` and fill the server credentials before starting. Do not overwrite an existing local configuration; update its settings individually.

The connected template is not a copy of the production secrets or a verified export of Render's environment.

| Capability | Configuration |
| --- | --- |
| Final visual theme | `SIDEQUEST_PUBLIC_QUIET=true` |
| Shared catalog | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; see [Supabase setup](../engineering/SUPABASE_LOCAL_SETUP.md) and [schema](../supabase/SCHEMA_AS_DEPLOYED.md) |
| Public campus feeds | `SIDEQUEST_SCU_FEED_ENABLED=true`, `SIDEQUEST_CLUB_CALENDARS_ENABLED=true` |
| SCU accounts and authenticated posting | `SIDEQUEST_AUTH_EMAIL_ENABLED=true`, `SIDEQUEST_ACCOUNTS_ENABLED=true`, `SIDEQUEST_PUBLIC_GROUP_LOGIN=true`, `SIDEQUEST_POST_AUTH_REQUIRED=true`; authorized Auth configuration and exact local `SIDEQUEST_PUBLIC_ORIGIN` |
| Google Calendar | [Calendar configuration](../engineering/GOOGLE_SETUP.md) |
| AI assistance | Authorized server-side provider key and model configuration |

Keep Groups and reporting disabled. The connected template also leaves signup disabled unless explicitly authorized. Restart Vite after changing settings. Do not commit credentials or use a service-role key. Google OAuth and email sign-in also depend on the authorized origin and provider configuration; the live data can differ by environment and time.

The official SCU feed refreshes every five minutes. Successful snapshots remain usable for up to six hours, and unavailable sources are identified in Discover. Imported listings with no published end are marked as estimates.

## Production-style local build

For a production-style local build, update the local origin and OAuth callback to port 3000 (and register them with the providers if used). With the ignored `.env.local` configured, run `npm run real` to build the UI and Node server and load that file at server startup. Alternatively, supply the server settings through the Node environment and run:

```bash
npm run build
npm start
```

The default production port is 3000. The plain `npm start` command does not load `.env.local` automatically. The build scans the browser bundle for credential markers. Never serve `dist-server/` as static files.

## Automated tests

Stop running local app servers before browser tests. Run fixture tests from a clean checkout without a developer `.env.local` or inherited service settings; this keeps the test configuration independent of either profile. The test harness must never reuse a server connected to the team database.

```bash
npm test
npm run test:coverage
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
```

Run `npm run test:regression` for the combined coverage, mutation pilot, rubric, build and browser checks. Coverage is written to `coverage/index.html`, `coverage/lcov.info` and `coverage/coverage-summary.json`. GitHub Actions retains coverage and test artifacts. SQL and disposable Supabase checks run separately in CI.

[Release verification](../engineering/FINAL_RELEASE_VERIFICATION.md) · [Requirements](../REQUIREMENTS.md) · [Specifications](../SPECIFICATIONS.md) · [Architecture](../docs/04-Architecture/README.md) · [Team development guide](../TEAM_SETUP_GUIDE.md)
