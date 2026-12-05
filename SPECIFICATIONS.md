# SideQuest: Technical Specifications

**Updated December 4, 2026.** Implements [REQUIREMENTS.md](REQUIREMENTS.md). Sections S1 to S5 started as the M2 contract and are updated where the final project changed them. Features agreed but not built are listed in [REQUIREMENTS.md, Deferred](REQUIREMENTS.md#deferred-agreed-not-built-yet) and in S12 below. Historic walking-skeleton specifications are retained at [docs/history/M1_HISTORICAL_SPECIFICATIONS.md](docs/history/M1_HISTORICAL_SPECIFICATIONS.md).

## Technology and runtime
- React + TypeScript + Vite UI, Node.js **22.12+** (24 recommended).
- Vitest tests, React Testing Library, and Playwright browser tests.
- GitHub Actions runs on every push and pull request: locked install (`npm ci`), unit tests with coverage, the TypeScript/Vite build with the browser-bundle key scan, browser tests on Chromium, Firefox and WebKit, SQL tests in a throwaway PostgreSQL, a disposable real Supabase stack (email-code sign-in, posting, row-level security) and screenshot checks of every approved screen.
- Start in `app/` with `npm ci && npm run dev`; verify with `npm test`, `npm run build` and `npm run test:e2e` **after stopping any existing development server**. Playwright never reuses a potentially live-connected server.

## S1 — Shared event data and posting (R1)
**Current public M2 event contract**: `CampusEvent` with `id`, `title`, `hostName`, `description`, `location`, `date`, `start`, `end`. IDs are store-generated UUIDs; date is `YYYY-MM-DD` and start/end `HH:mm` Santa Clara wall time. The event must begin before it ends on the same day.

- `app/src/view/PostEventForm.tsx` exposes the posting workflow; View components render the fields, errors, and optional posted-events list. Controllers provide validation results and field limits. Splitting the View into smaller components does not change the posting contract.
- `app/src/controller/postEvent.ts`: mediates posting, handles results, errors, and the choice between configured shared catalog and explicitly labeled local fallback.
- `app/src/model/eventCatalog.ts`: canonical event contract, field checks, campus-time posting restriction, conversions, sorting, lookup and `EventCatalogPort`. **Model-level validation must reject historical new posts even when called without the form.**
- `app/src/model/supabaseEventTable.ts`: remote storage adapter, never imported by Views; `app/src/model/browserEventTable.ts`: browser-only fallback. `app/src/model/inMemoryEventTable.ts` is a test fixture.
- `app/src/main.tsx`: obtains only the connection flag from `/api/catalog`. `server/api.ts` mediates same-origin catalog requests; only the Node server loads `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.

**Validation boundaries (storage ceiling, every read and write):** title <=120; hostName <=120; required description <=2000; location <=200 (`CATALOG_LIMITS`, equal to the table CHECK constraints); nonempty trimmed fields, valid date, strictly increasing times. `isCatalogEvent`, `catalogDraftErrors` and the Schedule's `isScheduleEvent` use this ceiling, so older, longer events still list, open and plan. **Posting text rules (new posts only):** trimmed title <=80, hostName <=60, description <=1000, location <=120 (`POSTING_LIMITS`). The Post form does not cut off input (no `maxLength`): each limited field always has a visually hidden "Up to N characters" hint and a counter in `aria-describedby` (error, then hint, then counter; not a live region), and over-limit text stays visible, turns the counter red and is rejected with the posting error. The counter, its red state and its near-limit threshold use the trimmed length that `catalogPostingErrors()` validates (via `trimDraft`, re-exported by the Controller), while the field keeps the raw text; title, hostName and location must contain a Unicode letter or decimal digit (`/[\p{L}\p{Nd}]/u` in the Model; `[[:alnum:]]` under the ICU `"und-x-icu"` collation in SQL, which is the same character set). The app counts UTF-16 units while SQL counts code points, so the app is never looser. **Posting date:** today through one year ahead, inclusive, in campus time (`America/Los_Angeles`; Feb 29 → Feb 28 next year), via `catalogPostingErrors`/`latestPostingDate`. The EventCatalog Model enforces it on every `create()`, the Node API rejects violations (it calls the Model), and the anonymous INSERT RLS policy enforces the same date range and the posting text rules in the database (`20261111000000_event_text_posting_rules.sql` restates the date window, because `ALTER POLICY` replaces the whole expression). These are posting rules only; the Schedule does not apply them to existing plans. The local legacy M1 event list has a separate historical contract and limits.

## S2 — Public catalog and discovery (R2)
The current `EventCatalogPort` supplies:
```ts
create(draft: EventDraft): Promise<CampusEvent>
listUpcoming(): Promise<CampusEvent[]>
getById(id: string): Promise<CampusEvent | null>
```

`listUpcoming` returns non-ended events ordered by date/start/id. `getById` supports older stored events outside upcoming search, so local plans remain meaningful. Rejected promises represent network/storage failures; a successful `null` lookup means missing record. This distinction must be preserved by every consumer.

`app/src/view/useEventCatalog.ts` exposes catalog loading and refresh while rejecting obsolete responses. `controller/presentScreens.ts` is the stable presenter API for Discover and Schedule; its presentation logic may be organized into smaller modules without changing the View contract. Those presenters prepare screen labels, counts and flags from Model rules. Never describe browser fallback or test fixtures as a live campus-wide feed.

## S3 — Full-fit availability search (R3)
`App.tsx` obtains its Discover screen from `controller/presentScreens.ts`, which calls `findEvents` in `controller/findEvents.ts` to search upcoming catalog events. The reusable full-fit rule in `model/events.ts` accepts exactly:
- `event.date === available.date`
- `available.start <= event.start`
- `event.end <= available.end`
- both event and free-time intervals valid, with `start < end`.

Only full scheduled events match, except host-marked drop-in events (S7). **Free time (final project):** `controller/freeMarks.ts` turns busy marks on one or more days into free stretches (five-minute steps, 8am to 11pm, My Schedule's plans count as busy). Busy blocks can also come from an .ics file (`model/icsBusy.ts`), a sentence (`model/busySentence.ts`, optional server AI in `server/aiAssist.ts`) or Google Calendar; each proposal is shown for the student to keep or drop (`controller/busyHelp.ts`). **Every catalog row is one scheduled showing and is matched on its own; no grouping happens before or after matching.** Search rejects invalid dates and reversed/zero-length windows. Blank inputs browse all upcoming events; incomplete inputs explain that no filter is active. A complete no-match window offers **Show all events**, which clears the filter without changing plans or catalog data. The presentation helper `presentation/formatEvents.ts` displays `M/D/YYYY` and `h:mmam/pm` without changing stored data.

## S4 — Personal Schedule (R4)
- **Where plans live (final project):** without sign-in, `sidequest.planned-event-ids.v1` keeps IDs in this browser and `sidequest.busy-times.v1` keeps busy time (`controller/deviceBusy.ts`), so both survive a reload; a refused write says the busy time will be gone after a reload. Free time marked in Free mode lasts for the visit. A signed-in student's plans, Someday ideas and busy time go through `controller/accountData.ts` and `controller/personalClient.ts` to the same-origin `/api/me`, where the server forwards the student's own token and Supabase RLS decides access (`my_plans.event_id` references `public.events.id`). Campus listings are never stored, so `my_plans` cannot name them: a signed-in student's plans of listings stay in this browser under `sidequest.account-listing-plans.v1:<account ID>` (`listingPlansKey` and `isCampusListingId` in `controller/accountData.ts`) and come back after a reload. Each account has its own key, so a second student on the same browser sees none of them, and the old shared key is deleted unread. Plans of posted events follow the account across devices.
- `model/schedule.ts`: stores **only IDs**. Model checks IDs, sorts resolved event details, calculates overlaps and enforces the provisional 100-plan limit.
- `controller/personalSchedule.ts` preserves synchronous local plan writes. `controller/sharedSchedule.ts` coordinates `getById()` reads, distinguishes missing/failed/timed-out details, and rejects obsolete results without changing saved IDs.
- `view/ScheduleTrailView.tsx` renders controller-prepared plans, conflicts, error/loading/retry states and remove controls. Removal edits only locally stored planned IDs, never the catalog.
- Compact Schedule cards preserve list-text clamping and provide keyboard-accessible disclosures for full upcoming and past event text, including legacy-length records. This uses resolved presenter data without another catalog lookup or changed plan storage.
- Public M2 event details must pass the M2 storage ceiling (including a 2,000-character description), not the stricter posting limits, even though older M1 records used a 500-character limit. Legacy records remain readable where applicable.
- The Schedule presenter also calculates exact start/end minutes and disjoint layout lanes for a proportional daily timeline; the View renders a visual overview above the existing accessible event list. Displayed bar height is 1.2 pixels per minute, so 120 minutes has twice the height of 60 minutes. Collision groups share their lane count; adjacent events may reuse lanes. Historical and unresolved plans keep their existing list/retry behavior.
- Consecutive events with end == next start do not overlap. Overlaps are drawn side by side with a neutral tint, and the My Schedule tab badge counts them. Nothing is blocked.
- **Missing events:** a successful lookup that returns no event means the record is gone from the catalog. My Schedule then says the event may have been cancelled or moved, and keeps the saved ID until the student removes it. A failed or timed-out lookup is reported as a connection problem with retry, never as a missing event.

## S5 — Persistence, permissions, and failures (R1–R5)
- **Schema as deployed.** The database is built from `supabase/migrations/` and then from the reviewed files in `supabase/proposals/`, in the order listed in [supabase/SCHEMA_AS_DEPLOYED.md](supabase/SCHEMA_AS_DEPLOYED.md). On staging (checked Dec 3): `events` (with `posted_by`, `attend` and `tags`), `profiles`, `my_plans`, `busy_times` and `someday`. Everyone can read upcoming events. Posting needs a verified `@scu.edu` sign-in, and row-level security lets only the posting account edit or delete its own event. Each student reads and writes only their own `my_plans`, `busy_times` and `someday` rows.
- `supabase/migrations/20261103000000_create_events.sql` creates `public.events` with `id` UUID PK, `title`, `host_name`, `description`, `location`, `event_date`, `start_time`, `end_time`, `created_at`, and turns on row-level security.
- `supabase/migrations/20261108000000_event_date_sanity_bound.sql` adds a `NOT VALID` CHECK `event_date < 2100-01-01`. It is only a sanity guard against absurd dates, not the posting rule.
- `supabase/migrations/20261110000000_event_date_posting_horizon.sql` replaces the anonymous INSERT policy's `WITH CHECK (true)` with the posting rule: `event_date` from today through today + 1 year in `America/Los_Angeles`, inclusive. A rejected insert fails with an RLS violation. CI tests it as `anon` in `supabase/tests/event_date_posting_horizon.sql`.
- All Supabase keys, including the publishable key, remain server-side. `model/httpEventCatalog.ts` uses same-origin requests with no database credentials. `server/api.ts` calls the Model adapter; the browser bundle is scanned for credential markers during build. No real keys belong in Git.
- The existence of a migration file is not proof of deployment. Verify real permissions and two-browser reads/writes in a configured Supabase project before claiming the public catalog works in production.
- Local storage failures show honest feedback; no success claim after a failed write. Corrupt saved data is not silently replaced. A previously saved plan ID survives a remote lookup error.
- Abuse limits: posting needs a verified SCU account, the server allows 20 posts a minute per address, and a post can be reported once the reporting SQL is applied (S14).

## MVC / CRC responsibility summary

| Component or class | Responsibilities | Collaborators |
| --- | --- | --- |
| **View:** App, posting/browsing/Schedule components, catalog and schedule hooks | Render form inputs and cards, collect interaction, show Controller feedback, manage temporary display state and accessible focus | **Controllers only** for domain data/actions |
| **Controller:** postEvent, findEvents, personalSchedule, sharedSchedule, presentScreens presenter API | Coordinate commands and reads, prepare screen text, map Model errors to user feedback, keep Views insulated from persistence | View and Model |
| **Model:** EventCatalog, Event, Schedule, table adapters | Domain validation, full-fit calculation, data and ID ownership, persistence, ordering and overlap rules | Controllers and repository adapters |
| **Server ports:** catalog, live notices, sign-in, Google Calendar, AI, campus sources | Hold every key, check the caller's session, reach Supabase, Google, the AI provider and the public sources | Model adapters over same-origin HTTP |

**Diagrams of the system as built:** [architecture, CRC and ER](docs/diagrams/final/FINAL_DIAGRAMS.md). The ER shows the deployed tables: Account (`auth.users` and `profiles`), Event, the posts and plans relationships (`events.posted_by`, `my_plans`) and BusyTime (`busy_times`). Signed out, plans and busy time stay in the browser.

## Acceptance and audit procedure
1. Normal user path: post → refresh → browse → free-time search → plan → reload → revisit → remove a plan.
2. Second browser, same Supabase project: an event posted in A appears in B without a reload (WebSocket). Signed in as the same student, B shows A's plans and busy time. Removing a plan never deletes the public event, and only the poster can edit or delete it.
3. Boundary/negative cases: already-past posts, posted descriptions 500/501/1000 accepted and 1001 rejected, stored 2,000-character descriptions still readable and plannable, per-field posting limits N/N+1, symbol-only names rejected and Unicode names accepted, invalid times and dates, duplicate plans, 100/101 plan limit, overlapping and back-to-back events, unknown plan IDs, network timeouts and denied/corrupted storage.
4. Architecture review: Views import only Controller APIs for domain operations; Models never import React or Views; database operations stay in Models.
5. Verify code, current CRC/ER, README and tests against the [M2 Part 1 acceptance requirements](https://docs.google.com/document/d/1_LlAb9mtASfutgVjKdjjt7Esh7g0ab6J4FmCzREJDEU/edit), including actual shared-data behavior. See the [lecture 01–16 audit](docs/history/COURSE_LECTURES_01_TO_16_COMPLIANCE_AUDIT.md).

## Current implementation diagrams and Node API

**Final diagrams (December 3):** [architecture, CRC and ER](docs/diagrams/final/FINAL_DIAGRAMS.md), checked against the staging site and database.


The production Node server serves the built UI, the API and the WebSocket. GET `/api/version` returns the Git commit the server was built from (Render's `RENDER_GIT_COMMIT`), so anyone can check the live site runs the tested release. GET `/api/catalog` returns the shared-storage flag and, when on, `postingRequiresSignIn` and `reporting`. GET `/api/events` lists upcoming records or looks up `?id=...`. POST `/api/events` accepts only EventDraft fields. With `SIDEQUEST_POST_AUTH_REQUIRED=true` (the live setting), POST, PATCH and DELETE need a verified `@scu.edu` session token: a guest gets 401, and the database's row-level security lets only the posting account edit or delete its event. PUT is always rejected. Read deadlines are 10 seconds. The server's upstream fetch aborts at 15 seconds. An uncertain insert is not automatically retried; users are told to check Discover before another submission.

Request bodies are limited to 16 KiB, browser cross-origin writes are rejected, and a per-process guard allows 20 posts and 10 reports a minute per address. The host name stays display text, not a verified organizer identity.

## S6 — Someday personal intentions (built, switched off Nov 28)
**Status:** no tab and no link on the live site. The code below and its tests are kept for later; nothing here is claimed as a working feature.
- `model/someday.ts`: separate personal Intention records have stable local IDs, plain-language title and note, explicit status, and nullable linked Event ID. An Idea may exist without an event date, and linking does not RSVP or invite others.
- `controller/someday.ts`: rejects invalid or corrupt local records and refuses to overwrite unreadable storage without explicit user confirmation. The 100-idea limit prevents new records at capacity.
- `view/SomedayView.tsx`: create an idea, connect it to a real currently listed Event by ID, defer or revisit it, and use the existing Schedule controller to plan the event. The public Event remains untouched.
- State is browser-local only. Shared invitations, group permissions and cross-device synchronization require separate reviewed data models and live authorization tests before release.

## S7 — Explain strict event fit
- `model/fitAssessment.ts` reports confirmed full fit, time overlap without confirmed attendance flexibility, non-overlap or unknown end time. An event cannot become a strict M2 match merely because its interval partly overlaps.
- Drop-in events (Nov 25): when the host marks an event `attend: 'dropin'`, `model/attend.ts` lets it fit a free stretch it shares at least `MIN_DROP_IN_MINUTES` (20) with. Set-time events keep the full-fit rule above. The same rule drives the Discover list, the fit mark, near-miss reasons and Our pick. The column is a review-only proposal (`supabase/proposals/20261126000000_event_attend_REVIEW_ONLY.sql`); without it the adapter reads legacy events as set-time and rejects new drop-in posts rather than changing their meaning. Before every insert the adapter completes a read-only schema probe; failed probes block every write, and unavailable optional columns block posts that supply them. Concurrent probes share one in-flight result. Read projections expire after 60 seconds; new posts recheck immediately, so approved migrations can be detected without a server restart once PostgREST exposes the columns. An insertion is attempted at most once.
- Clashes with drop-ins (Dec 4): overlapping plans are a clash only when they cannot all be kept. `model/dropInPlan.ts` treats this as interval scheduling. Set-time plans must not overlap. Each drop-in needs a 20-minute visit (`MIN_DROP_IN_MINUTES`) inside its own hours and clear of every other plan. The search tries chronological visit orders, placing every chosen visit at its earliest feasible start around fixed plans. Earlier deadlines are tried first, but alternative orders are explored. Failed remaining-plan states are memoized; equal-length visits sharing an earliest start can be exchanged in deadline order. An independent minute-by-minute oracle checks small two- and three-drop-in scenarios. Each visit is then widened into the clear time around it. An overlap group that fits is removed from `scheduleConflicts` and from the clash sheet, and each drop-in in it shows when to stop by ("Drop in 10–11am"). In the clash sheet, `fittingSets` lists the largest groups of plans that fit together (up to 10 plans), and `presentLines` offers "Keep this line" for a host whose plans run back to back across consecutive clashes. Drop-in plans carry a "drop in" tag on the day trail.
- `controller/presentDiscover.ts` keeps the exact existing `findEvents` filtering/count and additionally prepares up to five same-date nonmatching events with reasons. `DiscoverView` displays them separately, with no eligible-plan claim.
- Existing catalog records still require valid start and end times. Unknown-end evaluation is additive groundwork for source import and is not evidence that undated or incomplete official events have been ingested.

## S8 — Category filters
- `model/eventCategories.ts` defines six broad campus-activity groups plus Other. Suggestions use English title and description keywords, organizer context and specialized campus venues from the existing map registry. Clear activity evidence takes precedence; conflicting weak signals, multipurpose venues without other evidence, and unknown events fall into Other. They are **not organizer-approved labels** and are not written to the public Event table.
- `controller/presentDiscover.ts` applies category and strict full-fit filtering to the same catalog snapshot. Results, fit counts and same-date near-miss explanations are all scoped to the selected category. Category counts describe the upcoming catalog before the optional free-window constraint.
- `view/CategoryFilters.tsx` renders accessible pressed-state filter controls, responsive horizontal scrolling and an All activities recovery action. Each category has its own icon and colour, used the same way on tickets, filters and the week.
- Future server-set or organizer-selected categories require a reviewed, backward-compatible Event contract and SQL migration. Do not silently reinterpret these provisional keyword suggestions as verified event metadata.

## S8a — Ask SideQuest and word search (R8)
- `server/aiDiscover.ts` answers Ask SideQuest from the public catalog only, and every suggested ID and fit is checked before it is shown.
- When the AI is off or a request fails, `model/keywordSearch.ts` searches the listed events instead. Filler words are dropped, and each remaining word must match the start of a word in the title, host, place or description ("art" finds "Fine Arts", never "Start-up"). A title match ranks above a match elsewhere, more words rank above fewer, and at most 8 are shown. The card's stub reads ASK, and a failed AI request says the results are a word match. Tests: `tests/keywordSearch.test.ts`, `tests/ask-words.view.test.tsx`.

## S9 — Google Calendar (final project)
**Live:** `server/googleCalendar.ts` runs Google OAuth as a server web flow with state and PKCE. Google tokens stay on the server, sealed with AES-256-GCM. The student's busy times are read from Google and shown in Google blue on the week, where they can be edited or removed like busy time added by hand. It is off unless `SIDEQUEST_GOOGLE_CALENDAR_ENABLED=true` and every credential is present.

**Add one event to Google Calendar (no sign-in):**
- `controller/calendarExport.ts` derives a Google Calendar event-draft link from existing verified CampusEvent title, description, location, date and start/end in `America/Los_Angeles`. It does not require OAuth, read a calendar, issue an API request or mutate attendance.
- California wall clock resolves to UTC only when unique. Spring DST gaps and autumn repeated local times return no link rather than silently creating a draft at the wrong instant.
- Event details and expanded Schedule event text expose a separate `Open Google Calendar draft` link with safe encoded fields. The student must review and manually save the draft in Google Calendar; opening it does not register them for the campus event.
- Reference: [Google Calendar event-draft link guidance](https://developers.google.com/workspace/calendar/api/concepts/inviting-attendees-to-events). This link needs no Google sign-in. Reading busy time uses the OAuth flow above.

## S10 — SCU campus map and route-foundation
**Current:** the in-app map shows upcoming events, the student's plans and posts, and a "Fits my free time" filter that uses Discover's own fit code (`controller/presentMap.ts`). An opened ticket's My day and Walk there rows open SideQuest's own `#day/` and `#walk/` screens, and My Schedule links each plan to its building on the map. Walk there routes along the campus path graph in `public/map/data.json` (OpenStreetMap paths, not checked on foot), with walking metres precomputed in `model/campusWalkTable.ts`; a pair with no path is reported as unknown. Location is asked for only after a tap and is not stored. The external links below remain in the opened ticket as a fallback (see Deferred).

- `model/campusRoutes.ts` implements deterministic shortest pedestrian paths on an explicitly supplied graph. Only edges with positive lengths are routed, accessible-only planning excludes unapproved paths, and unknown sites, disconnected routes and invalid data return unavailable instead of straight-line guesses. No path on campus is claimed as step-free or checked on foot.
- `controller/campusMapLinks.ts` supplies the [official SCU campus map](https://www.scu.edu/map/) and safely encoded, literal venue-search links using [documented Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started). They never imply a verified pin, path or travel time.
- Discover event details and Schedule's expanded full text offer those external map entrypoints, with keyboard access on phone and desktop. Nonphysical/unspecified venues do not receive misleading Google Maps searches.
- Accessible routing still needs a reviewed path graph with entrances, closures and an on-foot check. Until then routes are labelled as estimates and never as step-free.

## S11 — Email-code sign-in (live) and group planning (switched off)
**Status:** sign-in is live: it gates posting (S1, Node API) and keeps a signed-in student's plans and busy time in their own rows (S4). Group planning stays off (`SIDEQUEST_GROUPS_ENABLED=false`); its tables are closed to the API, which answers 503. The group bullets below describe kept code, not a working feature.
- `app/server/emailAuthApi.ts` and `app/server/supabaseEmailAuth.ts` request and verify passwordless email codes server-side. A successful code exchange is checked through Supabase Auth before a token/verified user ID is issued to the current browser tab. The email template must send `{{ .Token }}`; real delivery and signup policy are not configured here.
- `app/src/view/useGroupEmailAuth.ts` retains the access token only in tab memory, discards it at expiry and never stores refresh credentials. The `AuthenticatedApp` wrapper exposes login/navigation only when both a public build flag and server status allow it. All flags default to off.
- `app/src/controller/groupClient.ts`, `app/server/groupApi.ts`, and `app/server/supabaseGroupAccess.ts` implement an opt-in, same-origin Bearer-authenticated group transport with strict payloads, generic errors, caller verification, stale revision rejection and If-note redaction for pending invitees and outsiders; accepted members and the organizer see optional If notes. An arbitrary plan link or submitted account ID grants no authority.
- `app/src/view/GroupPlanningView.tsx` and `GroupPlanPanel.tsx` contain the corresponding list/create/response/revocation/confirmation interface (kept code, switched off).
- `supabase/proposals/` contains **review-only** schema/RPC files, verified under simulated PostgreSQL Auth subjects. They are outside real migrations, deny table access by default, and cannot be called operational for students without reviewed Auth, real session tests, account lifecycle and SQL deployment.
- Groups is switched off, so no shared group plan is claimed as working.

## S12 — Deferred items and their guardrails
- **Showings stay separate records.** `public.events` keeps one row per scheduled showing. No `event_series` table exists. Discover stays grouped by day, and every showing is fit-checked on its own (S3).
- **"Also showing" (being explored):** an opened ticket may list other showings only when both events carry the same production-specific source page. Shared titles, venues and general calendar or listing URLs never link events.
- **Cancelled showings:** `server/scuCalendar.ts` skips rows with `is_canceled`. Keeping them with a status needs a reviewed column on `public.events`.
- **No published end time:** a posted event still needs an end. An imported event with a start and no end gets `endAssumed: true` and a two-hour end (`assumedEnd` in `model/eventCatalog.ts`), so fit and planning can count it; screens say "end not given". An event with no start time is still left out.
- The full list, with dates and reasons, is in [REQUIREMENTS.md](REQUIREMENTS.md#deferred-agreed-not-built-yet).

## S13 — Campus event sources (R2)
- `server/scuCalendar.ts` reads SCU's official LiveWhale calendar. `server/campusCalendars.ts` reads the other public sources every ten minutes and keeps the last good read for six hours: club Google calendars and a Luma calendar (iCalendar), Bronco Athletics (home games only), SCU Presents and Campus Recreation fitness classes (their schedule pages), the Leavey undergraduate newsletter (`server/leaveyNews.ts`) and IEEE vTools (`server/ieeeEvents.ts`). The last two set their own pace of one read an hour.
- Every page or feed is read through one reader: matching content type, a 20-second timeout and a size cap. Nothing read is stored in the database. Each listing carries a link to its source, accepted only by `parseCampusCalendarSource`.
- `model/campusAudience.ts` leaves out events with no place, off campus, for staff, alumni or applicants, and opening hours. A source listing that repeats an event already listed (same title, day and start, or same venue and start with a shared title word) shows once.
- The Leavey reader lists only dated event lines with pipes ("Title | Wednesday, 11/18 | 3 - 4 PM | Lucas Hall Lobby"). It skips weekly, online and timeless lines and any date whose printed weekday disagrees with the school year. The IEEE reader keeps only events whose address names Santa Clara University or 500 El Camino Real, or whose map pin is on campus.
- Tests: `tests/campusCalendars.test.ts`, `tests/scu-calendar.test.ts`, `tests/scuPresents.test.ts`, `tests/leaveyNews.test.ts`, `tests/ieeeEvents.test.ts`, `tests/campusAudience.test.ts`.

## S14 — Reporting a student post (R2, built, waiting on its SQL)
- `supabase/proposals/20261203000000_event_reports_REVIEW_ONLY.sql` adds `event_reports` (one row per post and reporter, reason `not_real` or `wrong_details`) and `sidequest_hidden_event_ids()`. A report from an account confirmed over seven days ago weighs 1, a newer one 0.5. The poster's own reports do not count. A post whose weight reaches 3 is hidden. Official listings cannot be reported.
- `server/eventReports.ts` filters hidden posts out of the catalog, with a 30-second cache that fails open. POST `/api/events/report?id=` needs a verified session, the site's own origin and a valid reason.
- `view/ReportPost.tsx` shows "Report this event" only on student posts to signed-in students. Reports are private: no screen shows who reported or how many reports a post has.
- Off until the SQL is applied and `SIDEQUEST_REPORTS_ENABLED=true`. Tests: `tests/post-trust.test.ts`, `tests/report-post.view.test.tsx`, `supabase/proposals/tests/event_reports_review.sql`.

### Retired posting-policy workflow (November 28, 2026)

The standalone ADA/504 posting fields, mandatory room confirmation, hidden host defaults and policy-specific CI activation are removed. Basic posting, optional tags, attendance, existing stored metadata and application accessibility remain supported. The withdrawn review-only SQL is in `supabase/archive/` and must not be applied. This does not waive university advertising requirements.
