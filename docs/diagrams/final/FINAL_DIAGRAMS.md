# SideQuest final diagrams (December 3, 2026)

Checked against the staging site and its database on December 3. These replace the November drafts in `docs/diagrams/FINAL_PROJECT_*`, which described branches that were not merged yet.

All three pages are in one editable file: [Editable-Diagrams.drawio](Editable-Diagrams.drawio). Open it in [diagrams.net](https://app.diagrams.net/) and switch pages at the bottom. The repository file is canonical. The [Group 3 Drive folder](https://drive.google.com/drive/folders/17dTWERqc3KiuEJ4OYkBSunCA0g1j4X4o) contains earlier shared copies that may differ.

## Architecture

![Architecture overview](Architecture-Overview.png)

The browser talks only to the Node server. The server holds every key and reaches Supabase, Google, the AI provider and the public campus sources. Storage, live notices, sign-in, Google and AI each sit behind one port, so an adapter can be swapped without touching the screens.

## CRC

![CRC diagram](CRC-Diagram.png)

Seven core domain classes. An arrow means the class is part of the one it points to (Event in EventCatalog, BusyTime in Schedule). A plain line means the two work together. Following "plan an event" through the diagram: Schedule adds the Event, asks each planned Event for its start and end, subtracts BusyTimes to find free stretches, and asks Building for the walk between plans that clash.

## ER

![ER diagram](ER-Diagram.png)

| Entity or relationship | Table on staging |
| --- | --- |
| Account | `auth.users.id` (PK); `profiles.id` references it; `profiles.display_name` |
| Event | `public.events.id` (PK) |
| posts | `events.posted_by` references `auth.users.id`; one-to-many, poster optional on legacy rows |
| plans | `my_plans` composite PK (`user_id`, `event_id`), FKs to `auth.users.id` and `public.events.id`; many-to-many |
| BusyTime | `busy_times.id` (PK), `user_id` FK to `auth.users.id`; one-to-many |

The Chen drawing uses conceptual identifiers `account_id`, `event_id` and `busy_id`; the physical entity primary keys are named `id`, and the account FK is `user_id`. The table gives the physical names. Current sign-in uses an emailed code; the older drawing's email-link label is historical. Only plans of stored posts sync between devices. Signed out, plans and busy time stay on the device. Category and Building are fixed lists in the code, not tables.

**Campus listings are outside the ER on purpose.** Most events a student sees (SCU calendar, club calendars, athletics, SCU Presents and the rest) are read live from their sources and never stored, so they have no row in `events`. Because `my_plans.event_id` must name a stored event, the `plans` relationship covers plans of student posts only. A signed-in student's plans of listings stay in that browser under their account ID (SPECIFICATIONS S4). Giving listings a stored row, so those plans could follow the account, needs a schema change that the team has not approved.

**Left out on purpose:** Groups (switched off, its tables empty and closed to the API) and Someday (`someday_ideas` exists, but its page is put away). `event_reports` is a review-only proposal that has not been applied.
