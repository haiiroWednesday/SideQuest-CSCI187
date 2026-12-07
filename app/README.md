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

In the ignored `.env.local`, set `SIDEQUEST_PUBLIC_QUIET=true` for the final visual theme. Then run:

```bash
npm run dev
```

Open the URL printed by Vite, usually http://localhost:5173/. Without a shared database, this uses the browser-only fallback. Vite serves the same API handlers as the production Node server.

## Configuration for the connected experience

The environment template has safe development defaults. To reproduce hosted capabilities, use an authorized local or disposable environment with the corresponding settings.

| Capability | Configuration |
| --- | --- |
| Final visual theme | `SIDEQUEST_PUBLIC_QUIET=true` |
| Shared catalog | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; see [Supabase setup](../engineering/SUPABASE_LOCAL_SETUP.md) and [schema](../supabase/SCHEMA_AS_DEPLOYED.md) |
| Public campus feeds | `SIDEQUEST_SCU_FEED_ENABLED=true`, `SIDEQUEST_CLUB_CALENDARS_ENABLED=true` |
| SCU accounts and authenticated posting | `SIDEQUEST_AUTH_EMAIL_ENABLED=true`, `SIDEQUEST_ACCOUNTS_ENABLED=true`, `SIDEQUEST_PUBLIC_GROUP_LOGIN=true`, `SIDEQUEST_POST_AUTH_REQUIRED=true`; authorized Auth configuration and exact local `SIDEQUEST_PUBLIC_ORIGIN` |
| Google Calendar | [Calendar configuration](../engineering/GOOGLE_SETUP.md) |
| AI assistance | Authorized server-side provider key and model configuration |

Keep Groups, signup and reporting disabled to match the release. Restart Vite after changing settings. Do not commit credentials or use a service-role key. Google OAuth and email sign-in also depend on the authorized origin and provider configuration; the live data can differ by environment and time.

The official SCU feed refreshes every five minutes. Successful snapshots remain usable for up to six hours, and unavailable sources are identified in Discover. Imported listings with no published end are marked as estimates.

## Production-style local build

With the ignored `.env.local` configured, run `npm run real` to build the UI and Node server and load that file at server startup. Alternatively, supply the server settings through the Node environment and run:

```bash
npm run build
npm start
```

The default production port is 3000. The plain `npm start` command does not load `.env.local` automatically. The build scans the browser bundle for credential markers. Never serve `dist-server/` as static files.

## Automated tests

Stop running local app servers before browser tests; the test harness uses its own isolated services and must never reuse a server connected to the team database.

```bash
npm test
npm run test:coverage
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
```

Run `npm run test:regression` for the combined coverage, mutation pilot, rubric, build and browser checks. Coverage is written to `coverage/index.html`, `coverage/lcov.info` and `coverage/coverage-summary.json`. GitHub Actions retains coverage and test artifacts. SQL and disposable Supabase checks run separately in CI.

[Release verification](../engineering/FINAL_RELEASE_VERIFICATION.md) · [Requirements](../REQUIREMENTS.md) · [Specifications](../SPECIFICATIONS.md) · [Architecture](../docs/04-Architecture/README.md) · [Team development guide](../TEAM_SETUP_GUIDE.md)
