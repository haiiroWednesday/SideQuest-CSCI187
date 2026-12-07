<p align="center">
  <a href="https://sidequest-csci187-rc121-staging.onrender.com"><img src="app/public/icons/bird-192.png" alt="SideQuest app icon" width="88"></a>
</p>

<h1 align="center">SideQuest</h1>
<p align="center">Find campus events that fit your free time.</p>
<p align="center"><strong><a href="https://sidequest-csci187-rc121-staging.onrender.com">Open SideQuest</a></strong><br>Santa Clara University · CSCI 187 · Group 3</p>

## Final project deliverables

[Group 3 Google Drive](https://drive.google.com/drive/folders/17dTWERqc3KiuEJ4OYkBSunCA0g1j4X4o) · [Submission index](docs/README.md)

| # | Deliverable | Open |
| --- | --- | --- |
| 1 | Proposal and interviews | [Summary](docs/01-Proposal-and-Interviews/README.md) · [Original proposal](https://docs.google.com/document/d/1sz24aVNedVlzwqg5Iamuo0IYeSwjN80AHVI0s3glTpg/edit) · [Interview notes](https://docs.google.com/document/d/1NRX14JTG78lvDj_AUFRzaricBm-QR4vECJiLfvXGu1M/edit) · [Personas](https://docs.google.com/document/d/13OOI6XF8nOiJcPj4t3Jdfxqid2EOuCfh78p7x7cYOGE/edit) |
| 2 | User requirements | [Final requirements](docs/02-User-Requirements/README.md) · [Original requirements (Drive)](https://drive.google.com/drive/folders/19Vej3wS3hBY36L5OU0xxmWoj62hNpISm) |
| 3 | Specifications | [Specifications](docs/03-Specifications/README.md) |
| 4 | System architecture, CRC and ER | [Final diagrams](docs/04-Architecture/README.md) · [Open in draw.io](https://app.diagrams.net/#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fmaster%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio) · [Editable source](docs/04-Architecture/Editable-Diagrams.drawio) · [Shared Drive](https://drive.google.com/drive/folders/17dTWERqc3KiuEJ4OYkBSunCA0g1j4X4o) |
| 5 | Usability study | [Study and signed consent sheets](docs/05-Usability-Testing/SideQuest-Usability-Study.pdf) · [Findings](docs/05-Usability-Testing/README.md) · [Moderator notes](docs/05-Usability-Testing/usability-notes/README.md) |
| 6 | Demo video | [Watch or download](docs/06-Demo-Video/SideQuest-demo-video.mp4) |

**Extra credit:** [Demonstration timestamps, implementation and rationale](docs/06-Demo-Video/EXTRA_CREDIT.md).

## What SideQuest does

Students can browse campus events from public campus sources and student posts, search by interest, check whether an event fits their available time, and organize their week. Ask SideQuest suggests real catalog events. Students can add busy time by marking the week, typing or speaking a sentence, or importing Google Calendar free/busy information for review. The campus map displays event locations and walking routes; route times are estimates based on OpenStreetMap.

A verified SCU email-code session is required to post. Students can edit or delete their own posts. WebSocket notifications refresh the event catalog in open browsers. Signed-in users' stored-post plans and busy time, including Google Calendar imports, follow their accounts across sessions and devices. Imported-listing plans remain in their account-specific browser storage. Unknown event end times are identified as estimates, and flexible attendance is used only when confirmed.

Groups and Someday are disabled in the release. Event reporting awaits its approved database migration and release configuration. Opening a Google Calendar event draft requires the student to save it; direct OAuth event synchronization is not available in the release UI.

## Implementation

React, TypeScript, Vite, Node, WebSockets and Supabase PostgreSQL. Browser views use controllers and domain models. Typed ports separate catalog, personal storage and change notifications from concrete adapters. Server-side credential handling and session checks protect database operations.

[Source code](app/src) · [Server](app/server) · [Database schema](supabase/SCHEMA_AS_DEPLOYED.md) · [Unit tests](app/tests) · [Browser tests](app/e2e) · [CI](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions)

## Run it

Install [Node.js 22.12+](https://nodejs.org/) (24 recommended) and Git, then run:

```bash
git clone https://github.com/haiiroWednesday/SideQuest-CSCI187.git
cd SideQuest-CSCI187/app
npm ci
npm run dev
```

Open the address the terminal prints (usually `http://localhost:5173/`). With no settings, the app runs on browser-only storage and says so on screen.

To use the team database, copy `app/.env.example` to `app/.env.local` and fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Keep every key on the server. Never put one in Git or in a `VITE_` variable. See the [Supabase setup guide](engineering/SUPABASE_LOCAL_SETUP.md).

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

CI runs automated unit, build, browser and SQL checks; pull requests also run real-Supabase and design-review checks. See the current workflow results rather than relying on a static test count.

## Further documentation

[Developer setup](app/README.md) · [Team setup](TEAM_SETUP_GUIDE.md) · [Design decisions](engineering/DESIGN_DECISIONS.md) · [Google Calendar setup](engineering/GOOGLE_SETUP.md) · [All deliverables](docs/README.md) · [Engineering notes](engineering/README.md)

The live deployment is hosted on Render; its `/api/version` endpoint identifies the running commit. Linked Google Docs require SCU access.
