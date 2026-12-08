# SideQuest — instructions for coding assistants

**Read these before suggesting changes.** This project is a course assignment; a human teammate owns every PR and approves scope. This file provides common context for agents (including Cline); it does **not** launch agents.

## Source of truth

- [README](README.md): what SideQuest does, how to run it, and the deliverables.
- [REQUIREMENTS.md](REQUIREMENTS.md) and [SPECIFICATIONS.md](SPECIFICATIONS.md): the system as built. Features that are built but switched off say so.
- [Final diagrams](docs/04-Architecture/README.md): architecture, CRC, ER and ports/adapters; see the final release scope.
- [supabase/SCHEMA_AS_DEPLOYED.md](supabase/SCHEMA_AS_DEPLOYED.md): the database tables and the order they were applied.
- [DESIGN_DECISIONS.md](engineering/DESIGN_DECISIONS.md): every approved look, newest last.
- Older milestone documents (M1, M2, planning notes) are kept for history and do not describe the current app.

## Scope as built

- Anyone can browse events. Posting needs a verified `@scu.edu` email-code sign-in, and only the poster can edit or delete their event.
- Every Event has `id,title,hostName,description,location,date,start,end`, plus optional `attend` (`'set'` or `'dropin'`, see `model/attend.ts`) and `tags`. `hostName` is display text.
- `date` is YYYY-MM-DD and `start,end` are HH:mm on the same day, with `start < end`.
- A signed-in student's stored-post plans and busy time follow their account (`my_plans`, `busy_times`); imported-listing plans stay in account-specific browser storage. Signed out, plans and busy time stay in the browser. Someday is disabled. Removing a plan never deletes the public Event.
- Free-time matching: a set-time event must fit entirely, inclusive of its ends. A drop-in event fits when it shares at least 20 minutes (`MIN_DROP_IN_MINUTES`) with free time. Walking times are estimates and never decide a fit.
- Campus listings are read live from public sources (SPECIFICATIONS S13) and never stored.
- Switched off, with code kept: Groups (`SIDEQUEST_GROUPS_ENABLED=false`) and the Someday page. Report a post waits on its SQL.

## Boundaries and ownership

- **Cynthia:** design system, UI, discovery and schedule screens.
- **Devonny:** event browsing and details, campus map, accessibility checks.
- **Daven:** event creation, catalog adapter, database schema and permissions.
- **Sembiyan:** full-fit matching, Google Calendar.
- **All:** tests, documentation accuracy, peer review, integration.
- Models hold data, validation and fit rules. Controllers coordinate actions. React components present views. Do not put persistence inside UI components.
- Ask before changing shared `CampusEvent` fields or catalog APIs.
- Posting rules live in the EventCatalog Model as well as the form, so a direct `catalog.create()` call cannot bypass them.

## Consistent implementation across teammates

Follow the [shared coding conventions](TEAM_SETUP_GUIDE.md#shared-coding-conventions). Preserve the Model–Controller–View separation and the EventCatalogPort contract. Use explicit M2 versus legacy event types, named constants, extensionless imports, two-space indentation, and comments about decisions rather than authors. Protect asynchronous reads against stale responses. Keep contributor credit in Git and PR reviews. Do not introduce new domain rules or source formats without tests and team approval.

## Safe development protocol

1. Check `git status` and work on a feature branch from current `master`; never overwrite another teammate's uncommitted work.
2. **Plan first**, list touched files, risks, and tests; do not make unrequested architecture changes.
3. Implement one focused feature change, with real assertions and meaningful negative/edge tests.
4. Inside `app/`, run `npm test` and `npm run build`. Report actual output, not an assumed pass.
5. Review `git diff`; ask before commits, pushes, PR creation, database migrations, deployment, secret access, destructive commands, or merges.
6. Keep secrets off GitHub and out of browser bundles. All Supabase keys, including publishable keys, stay on the Node server. Browser code calls the same-origin HTTP port; never expose database credentials in front-end code or Git.
7. Use the smallest working change; keep existing behavior and tests unless the team intentionally replaces them.

**Default:** If a prompt conflicts with the agreed implementation contract or another teammate's file ownership, stop and explain the conflict. Do not invent features.

Current diagrams are in [docs/04-Architecture](docs/04-Architecture/README.md), editable in `Editable-Diagrams.drawio`. Update them when a change moves a responsibility or a table. Do not reuse a local server when running Playwright: browser tests POST events and a developer server may have real Supabase credentials.

## Approved designs: do not regress them

Cynthia owns the UI design. Every look she has approved is listed in [DESIGN_DECISIONS.md](engineering/DESIGN_DECISIONS.md) and pinned by the screenshot tests in `app/e2e-demo/visual-baselines.spec.ts`.

1. Read DESIGN_DECISIONS.md before any UI change.
2. If a change alters an approved screen or card, show her before and after at 390 px and 1280 px and wait for her yes. Only then run `npx playwright test -c playwright.demo.config.ts e2e-demo/visual-baselines.spec.ts --update-snapshots` and add a dated line to DESIGN_DECISIONS.md.
3. A failing visual baseline is a regression until she says otherwise. Never update baselines to make CI green.
4. Never report a design as done until it is visible in the running app and in the review artifact.

## Keep the flow page and the extra-credit page current

For future UI or feature changes, keep the following supporting records consistent with the final release:

1. **"SideQuest flow and demo"** (Claude artifact `59086d8a-926e-4464-aefd-9b324dcd8db1`, source in `engineering/flow-demo/`). Each flow has one real screenshot per step, the repeats still to decide (C1, C2, …), and the Dec 2 demo order. After a UI change: rebuild the review build, retake the screenshots (`engineering/flow-demo/update.sh` shows the steps), edit the flows and repeats at the bottom of `index.html` if a step was added, moved or cut, then republish. It is the demo script, so a screen missing here is a screen forgotten in the demo. Cynthia's picks, notes and Q&A facts on that page save by themselves into the page's own store: read them with `db_get` at `review/answers` on that artifact before asking her anything it already answers. The keys in `data.js` (C1…, w1…, the open-item keys) are saved with her answers, so never renumber or reuse one.
2. **"SideQuest extra credit: five points, no shortcuts"** (artifact `5fb5c7be-5fed-400a-8c0d-20b3fbeed49d`). Check each item's status and wording (test counts, where Google time shows, what is built, tested or proven live). Never raise a status without the test or live proof behind it.
3. The whole app is meant to be autism and ADHD friendly: one job per screen, little to read, pictures over words. New work is checked against the repeats list before it is added.
