# SideQuest final architecture

This is the final version of the SideQuest architecture, CRC, ER and ports-and-adapters diagrams.

**[Final editable diagrams (Google Drive)](https://drive.google.com/file/d/1H-6tvryv4l8X833slG2vLorbqbRdXEsS/view)** · [Group 3 Google Drive](https://drive.google.com/drive/folders/17dTWERqc3KiuEJ4OYkBSunCA0g1j4X4o)

Use the draw.io link under any diagram to open its editable page. A repository-backed link is also available without Google Drive authentication.

## Architecture

![Architecture overview](Architecture-Overview.png)

**[Open architecture in draw.io (Google Drive)](https://app.diagrams.net/?page-id=p0#G1H-6tvryv4l8X833slG2vLorbqbRdXEsS)** · [Open from GitHub](https://app.diagrams.net/?page-id=p0#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fmaster%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio)

The editable source is authoritative for the authentication connectors.

Application API requests go through the Node server, which holds every key. Browser device capabilities and external Google links are separate paths. Catalog storage, personal storage and change notifications use explicit typed ports. Personal API and Google Calendar API instantiate `createVerifiedTokenGuard` with `ttlMs: 0` for fresh private-session checks; protected catalog operations also use a verified-token guard. See [personalApi.ts](../../app/server/personalApi.ts), [googleApi.ts](../../app/server/googleApi.ts) and [verifiedTokens.ts](../../app/server/verifiedTokens.ts).

Google Calendar imports are saved to Supabase (`busy_times`) for signed-in students through `sidequest_refresh_calendar_busy`. A team member verified that imported blocks remained after refreshing and signing in again. Saved busy times persist across sessions and server restarts. Only the OAuth connection and Google event-link metadata are held in server memory; reconnecting Google may be necessary after a restart. Writing plans to Google Calendar is implemented but not reachable from the release screens, so it is drawn dashed and grey. Walking directions read one device position and open Google Maps with a link; the Google Routes adapter is switched off and not drawn.

## Ports and adapters

![Ports and adapters](Ports-and-Adapters.png)

**[Open ports and adapters in draw.io (Google Drive)](https://app.diagrams.net/?page-id=p3#G1H-6tvryv4l8X833slG2vLorbqbRdXEsS)** · [Open from GitHub](https://app.diagrams.net/?page-id=p3#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fmaster%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio)

Each port is a TypeScript interface and each adapter a factory that returns it. This page backs the advanced-architecture extra credit in [EXTRA_CREDIT.md](../06-Demo-Video/EXTRA_CREDIT.md).

## CRC

![CRC diagram](CRC-Diagram.png)

**[Open CRC in draw.io (Google Drive)](https://app.diagrams.net/?page-id=p1#G1H-6tvryv4l8X833slG2vLorbqbRdXEsS)** · [Open from GitHub](https://app.diagrams.net/?page-id=p1#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fmaster%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio)

Domain classes sit in the middle, the Discover presenter on the left, and the map, media and directions components on the right. Lines use UML: a dashed arrow points to the class it uses, a hollow diamond sits on the whole (EventCatalog holds Events, Schedule holds planned Events and BusyTimes), and a filled diamond sits on the owner (Account owns its Profile and BusyTimes). Following "plan an event": Schedule adds the Event, derives free windows from BusyTimes, and asks WalkEstimator for the walk between plans that clash.

## ER

![ER diagram](ER-Diagram.png)

**[Open ER in draw.io (Google Drive)](https://app.diagrams.net/?page-id=p2#G1H-6tvryv4l8X833slG2vLorbqbRdXEsS)** · [Open from GitHub](https://app.diagrams.net/?page-id=p2#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fmaster%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio)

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

**Disabled release scope:** Groups (switched off, its tables empty and closed to the API) and Someday (`someday_ideas` exists, but the page is disabled). `event_reports` is a review-only proposal that has not been applied.
