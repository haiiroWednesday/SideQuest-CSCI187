# SideQuest: local Supabase setup

**For contributors configuring a new local development environment.** The final hosted application already has a configured shared catalog. See [release verification](FINAL_RELEASE_VERIFICATION.md) for test and demonstration evidence. The **individual machine's `app/.env.local` must remain untracked**.

## What is already in the code

- `app/vite.config.ts` loads server-only `SUPABASE_` values from `app/.env.local` when `npm run dev` starts in `app/`. The same-origin development API uses them, not the browser bundle.
- `app/server/index.ts` reads `process.env` at production startup. A production host must configure the variables in its Node environment; `npm start` by itself does **not** load `app/.env.local`.
- `app/src/controller/postEvent.ts` fetches `/api/catalog` and connects the browser to the API or the clearly labeled local fallback.
- `app/.env.example` is the committed template. `app/.gitignore` ignores `.env.local`.
- **Current names:** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. **Old names no longer used:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. Do not add a `VITE_` or `SIDEQUEST_PUBLIC_` prefix to database credentials. Do not use service-role or secret keys.

## One-time setup in VS Code on your own computer

From the SideQuest repository root, in the VS Code Terminal:

```bash
cd app
npm ci
cp .env.connected.example .env.local
```

For a new installation, open **`app/.env.local`** in the VS Code Explorer. If it already exists, retain your credentials and update the release switches using the connected template rather than replacing the file. Fill the empty values with the **current authorized team project values**, obtained securely from the database owner:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLISHABLE_KEY
```

These are placeholders, **not a connected configuration**. Use the team's real values locally. Do not paste a real key into a tracked source file, a README, a PR, an issue, a screenshot, or a Camino submission. A publishable key is designed to be public, but this project's explicit architecture keeps even that key on its Node server. Never use a service-role or Supabase secret key here.

Now start or restart:

```bash
npm run dev
```

Open the URL printed by Vite, typically `http://localhost:5173/`. After changing `.env.local`, **stop and restart** the dev server; page refresh alone is insufficient.

**Check server configuration:** visiting `http://localhost:5173/api/catalog` should report `shared: true` and `postingRequiresSignIn: true` after both valid-looking variables are loaded. That response only means the server constructed a shared catalog adapter: **it does not certify database reachability, table creation, RLS or grants**. The browser should load shared events. Use an isolated environment for mutation testing. If the response is `{"shared":false}`, check the filename, both variable names, that the file is in `app/`, and the restart. The old `VITE_` names will not enable shared mode.

## Shared catalog regression checks

The automated browser suites exercise posting, discovery from independent browser contexts, schedule persistence, removal and account isolation. The disposable Supabase acceptance workflow uses a real temporary database with Auth and row-level security. The [final release verification](FINAL_RELEASE_VERIFICATION.md) links the CI, hosted read-only check and demonstration evidence.

For a newly configured local environment, open Discover and check that shared events load. Run the automated tests against isolated services, as described in [Run SideQuest](../app/README.md). Obtain the database owner's permission before creating temporary records in the team database.

## Repository access and live-demo requirements

Authorized repository collaborators can inspect the code, tests, [final diagrams](../docs/04-Architecture/README.md), README, requirements and specifications without configuring the database.

For a live shared-catalog demonstration, provide a working hosted Node app with server-side credentials and reviewed deployment protections. Alternatively, run the Node/Vite development server with authorized project variables supplied through a secure channel. No reviewer should need to create the project's database or use privileged credentials.

Refer to the [root README](../README.md) for code and diagram links. The hosted release and its verification evidence are linked in the [final release verification](FINAL_RELEASE_VERIFICATION.md).
