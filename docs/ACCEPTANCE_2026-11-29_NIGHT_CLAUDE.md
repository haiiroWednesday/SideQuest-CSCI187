# Night acceptance, Nov 29 (Claude)

Candidate under review: `integration/release-coordinator-20261129` @ `7e7e7072463387ca37dcc486ab75ebb7f58325f0`. Not approved, not deployed.

## Heads

| Branch | Head | Relation to the candidate |
|---|---|---|
| PR #118 `design/schedule-trail-tickets` | see the PR | 14 commits not in the candidate, the candidate has 111 not in #118 |
| `review/post-edit-on-release-candidate` (no PR) | see the branch | candidate + 20 commits, 0 behind |
| Staging `sidequest-csci187-rc121-staging.onrender.com` | blueprint says `d922e16` (PR #121) | contains the candidate and all of #118 up to `a9edf00` |

## What was checked, and how

- **Staging, real browser (Claude's browser pane on Cyn's Mac), 390×844, 21:21 PT.** Page loads over HTTPS and serves `assets/index-BXYYX_Ar.js`. `GET /api/events` answered **503** five times in a row ("Could not load events right now"). That message comes from the catalog read timing out or failing, not from a missing configuration, so the staging server cannot reach its Supabase project. Render logs were not reachable from here.
- **The exact staging commit, built locally** (`d922e16`, `npm ci && npm run build`, production server, catalog answers stubbed) at 390×844 in Chromium, compared with Cyn's iPhone screenshots from staging.
- Safari itself could not be run here (the WebKit download is blocked). The Safari findings below are worked out from the CSS and her screenshots, and the fixes are written so they hold in both engines.

## Defects found, with fixes

| # | Defect | Cause | Fix (commit on #118, cherry-picked to the review branch) |
|---|---|---|---|
| 1 | Phone bar: Post an event right of centre | Groups off leaves 4 places in a flex row, Post third | Five equal slots, Post in the third, My Schedule takes the right half when Groups is off. Test `e2e-demo/phone-bar-balance.spec.ts` |
| 2 | Card pictures tiny with no perforated frame on iPhone | The narrowest-card rule (`@container max-width: 340px`) used `zoom: .6`. Safari measures the card after the phone page zoom (307px), so it caught a 390px iPhone, and Safari drops the masked paper frame under `zoom` | 300px line, explicit smaller sizes, no zoom anywhere on the stamp. Same test file |
| 3 | Post an event button under the bar at the end of the list | Bottom space 96px, the bar is 68px plus the 34px home strip | `calc(96px + env(safe-area-inset-bottom))` |
| 4 | Walks went round the Library (team testing) | The SCDI–Library walkway is drawn (`l.f[61]`) but was not in the walking graph | Three nodes on the drawn path. Bergin to Solar House 343 m → 191 m, Heafey to Malley 292 m → 236 m. Walk table regenerated, tests added |
| 5 | SCDI not highlighted for Food and student life (team testing) | `th` was `["class"]` | `["class", "life"]`, alias `fresh bytes`. A bare `cafe` alias was tried and dropped: it made any "… cafe" location resolve to SCDI |
| 6 | Staging events 503 | Staging catalog unreachable | Needs the Render dashboard or the staging Supabase project. Not changed |

Not fixed, needs a decision or a device:

- **Birds not animating on Cyn's iPhone.** The animated WebP files and the timing code are the same as in the review build. Waiting on whether Low Power Mode or Reduce Motion is on.
- **No Connect Google Calendar button on staging.** By configuration: the button needs a signed-in account, and the staging blueprint sets accounts, email sign-in and Google all to false. See below.

## Connect Google Calendar on a staging service (needs approval, nothing changed)

The server reads: `SIDEQUEST_ACCOUNTS_ENABLED`, `SIDEQUEST_AUTH_EMAIL_ENABLED`, `SIDEQUEST_AUTH_ALLOW_SIGNUP`, `SIDEQUEST_GOOGLE_CALENDAR_ENABLED`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, `SIDEQUEST_TOKEN_KEY`, `SIDEQUEST_PUBLIC_ORIGIN`, plus the Supabase pair.

1. Daven approves accounts and email sign-in on the staging catalog. The personal tables must exist there; on the shared project they already do.
2. Cyn creates a Google OAuth web client (Google Cloud first asks her to turn on 2-step verification). Authorized redirect URI: `https://<staging host>/api/google/calendar/callback`. Scopes the code asks for: `calendar.freebusy`, `calendar.events`. Add teammates as test users.
3. In Render, on the staging service only: set the flags above to `true`, paste the client ID and secret, set the redirect URI, and set `SIDEQUEST_TOKEN_KEY` to base64 of 32 random bytes (`openssl rand -base64 32`).
4. Google tokens live in server memory until the reviewed `google_connections` table is approved, so a free-plan restart or sleep disconnects everyone. That is acceptable for a demo, not for release.

## Test runs

See the PR #118 comment for the counts at this head.
