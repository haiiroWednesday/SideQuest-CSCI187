# SideQuest architecture — post-grading diagram corrections

The CRC and ER pages below address instructor feedback after grading. The original graded release remains unchanged on master until this review is merged.

**[Final editable diagrams (Google Drive)](https://drive.google.com/file/d/1H-6tvryv4l8X833slG2vLorbqbRdXEsS/view)** · [Group 3 Google Drive](https://drive.google.com/drive/folders/17dTWERqc3KiuEJ4OYkBSunCA0g1j4X4o)

Use the draw.io link under any diagram to open its editable page. A repository-backed link is also available without Google Drive authentication.

## Architecture

![Architecture overview](Architecture-Overview.png)

**[Open architecture in draw.io (Google Drive)](https://app.diagrams.net/?page-id=p0#G1H-6tvryv4l8X833slG2vLorbqbRdXEsS)** · [Open from GitHub](https://app.diagrams.net/?page-id=p0#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fmaster%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio)

Application API requests go through the Node server, which holds every key. Browser device capabilities and external Google links are separate paths. Catalog storage, personal storage and change notifications use explicit typed ports. Personal API and Google Calendar API instantiate `createVerifiedTokenGuard` with `ttlMs: 0` for fresh private-session checks; protected catalog operations also use a verified-token guard. See [personalApi.ts](../../app/server/personalApi.ts), [googleApi.ts](../../app/server/googleApi.ts) and [verifiedTokens.ts](../../app/server/verifiedTokens.ts).

Google Calendar imports are saved to Supabase (`busy_times`) for signed-in students through `sidequest_refresh_calendar_busy`. A team member verified that imported blocks remained after refreshing and signing in again. Saved busy times persist across sessions and server restarts. Only the OAuth connection and Google event-link metadata are held in server memory; reconnecting Google may be necessary after a restart. Writing plans to Google Calendar is implemented but not reachable from the release screens, so it is drawn dashed and grey. Walking directions read one device position and open Google Maps with a link; the Google Routes adapter is switched off and not drawn.

## Ports and adapters

![Ports and adapters](Ports-and-Adapters.png)

**[Open ports and adapters in draw.io (Google Drive)](https://app.diagrams.net/?page-id=p3#G1H-6tvryv4l8X833slG2vLorbqbRdXEsS)** · [Open from GitHub](https://app.diagrams.net/?page-id=p3#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fmaster%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio)

Each port is a TypeScript interface and each adapter a factory that returns it. This page backs the advanced-architecture extra credit in [EXTRA_CREDIT.md](../06-Demo-Video/EXTRA_CREDIT.md).

## CRC

![Corrected CRC diagram](CRC-Corrected.svg)

**[Open corrected CRC in draw.io](https://app.diagrams.net/?page-id=p1#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fdocs%2Fpost-grading-diagram-corrections%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio)**

Responsibility cards name their collaborators directly. EventCatalog supplies event records for location filtering; Building retains location and opening-hours data. Ask SideQuest and the feature-gated reporting controller/gateway are included. FreeMarks and clash advice are labeled in the Controller layer, where the current code actually places them. Moving their business rules into Models is a separate code refactor.

## ER

![Corrected ER diagram](ER-Corrected.svg)

**[Open corrected ER in draw.io](https://app.diagrams.net/?page-id=p2#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FhaiiroWednesday%2FSideQuest-CSCI187%2Fdocs%2Fpost-grading-diagram-corrections%2Fdocs%2F04-Architecture%2FEditable-Diagrams.drawio)**

Direct relationship lines carry cardinalities. Associative tables have composite primary keys, and the double oval shows the multivalued tags array. The event_reports table matches its SQL proposal, with a dashed conditional relationship because the deployment record does not confirm activation. Deployed disabled-feature tables are shown separately. No schema or application behavior is changed.

The previous shared Google Drive file and the original PNGs are retained as the graded versions. The corrected editable pages and SVG previews are in this review branch.
