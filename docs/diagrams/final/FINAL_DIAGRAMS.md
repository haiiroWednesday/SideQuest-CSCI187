# SideQuest final diagrams (December 6, 2026)

Checked against the staging site and its database on December 3, against master `baadd75` on December 6, and against a live Google Calendar import on staging on December 6. This draft consolidates the December 6 drawing revision from PR #254. The architecture's token-guard correction was inspected against master `c4134ab`. The other previews retain their December 6 source-baseline labels; this is not a new live database inspection. Earlier drafts are under `docs/history/diagrams/`.

All four pages are in one editable file: [Editable-Diagrams.drawio](Editable-Diagrams.drawio). Open it in [diagrams.net](https://app.diagrams.net/) and switch pages at the bottom.

## Architecture

**Review blocker:** the editable Architecture page has been corrected to show Personal API and Google Calendar API using their verified-token guards. The [December 6 PNG preview](Architecture-Overview.png) predates this correction and must be re-exported from diagrams.net before submission. Do not treat that preview as the final architecture.

Application API requests go through the Node server, which holds every key. Browser device capabilities and external Google links are separate paths. Catalog storage, personal storage and change notifications use explicit typed ports. Personal API and Google Calendar API instantiate `createVerifiedTokenGuard` with `ttlMs: 0` for fresh private-session checks; protected catalog operations also use a verified-token guard. See [personalApi.ts](../../../app/server/personalApi.ts), [googleApi.ts](../../../app/server/googleApi.ts) and [verifiedTokens.ts](../../../app/server/verifiedTokens.ts).

PR #254 reports a successful live Google Calendar import on December 6. OAuth connections and Google event links are kept in server memory and are lost when the server restarts; imported busy windows are saved in `busy_times` through `sidequest_refresh_calendar_busy`. Writing plans to Google Calendar is implemented but not reachable from the release screens, so it is drawn dashed and grey. Walking directions read one device position and open Google Maps with a link; the Google Routes adapter is switched off and not drawn.

## Ports and adapters

![Ports and adapters](Ports-and-Adapters.png)

Each port is a TypeScript interface and each adapter a factory that returns it. This page backs the advanced-architecture extra credit in [EXTRA_CREDIT.md](../../EXTRA_CREDIT.md).

## CRC

![CRC diagram](CRC-Diagram.png)

Domain classes sit in the middle, the Discover presenter on the left, and the map, media and directions components on the right. Lines use UML: a dashed arrow points to the class it uses, a hollow diamond sits on the whole (EventCatalog holds Events, Schedule holds planned Events and BusyTimes), and a filled diamond sits on the owner (Account owns its Profile and BusyTimes). Following "plan an event": Schedule adds the Event, derives free windows from BusyTimes, and asks WalkEstimator for the walk between plans that clash.

## ER

![ER diagram](ER-Diagram.png)

Chen notation: rectangles are tables, the one diamond is the `my_plans` table, ovals are columns and underlined ovals are primary keys. Lines carry no labels; the foreign keys are listed in the legend.

| Entity or relationship | Table on staging |
| --- | --- |
| Account | `auth.users` (Supabase Auth) |
| Profile | `public.profiles`, with `id` referencing `auth.users.id` |
| Event | `events` |
| posts | `events.posted_by` |
| plans | `my_plans` (key: account and event) |
| BusyTime | `busy_times` |

Signed out, plans and busy time stay on the device. Category and Building are fixed lists in the code, not tables.

**Campus listings are outside the ER on purpose.** Most events a student sees (SCU calendar, club calendars, athletics, SCU Presents and the rest) are read live from their sources and never stored, so they have no row in `events`. Because `my_plans.event_id` must name a stored event, the `plans` relationship covers plans of student posts only. A signed-in student's plans of listings stay in that browser under their account ID (SPECIFICATIONS S4). Giving listings a stored row, so those plans could follow the account, needs a schema change that the team has not approved.

**Left out on purpose:** Groups (switched off, its tables empty and closed to the API) and Someday (its table exists, but its page is put away). `event_reports` is a review-only proposal that has not been applied.
