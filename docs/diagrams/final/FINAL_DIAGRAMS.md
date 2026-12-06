# SideQuest final diagrams (December 5, 2026)

These three editable pages describe the released application, with configuration-dependent operations explicitly marked. The reviewed source baseline is [`c6afee5`](https://github.com/haiiroWednesday/SideQuest-CSCI187/commit/c6afee55423db09cb804a03f264320c646425f28). This is a code-based revision, not a new hosted database inspection.

Open the [editable draw.io file](Editable-Diagrams.drawio) in [diagrams.net](https://app.diagrams.net/). The images below can be viewed directly without importing a drawing.

## Architecture

![Architecture overview](Architecture-Overview.png)

The React UI coordinates work through controllers and domain modules. The runtime lanes show the browser clients, Node handlers, adapters and external services. The EventCatalogPort is composed from the stored-event adapter and read-only campus-source wrappers. PersonalStorePort handles account records. CatalogPublisherPort sends change notifications; browsers then re-read the catalog.

Protected catalog operations, personal records and signed-in Google requests use the shared verified-token guard and Supabase identity checks, not the email OTP endpoint. The identity gateway checks Supabase Auth and the active-session SQL function. Database writes use the caller's token and row-level security.

MapView calls the map presenter and sends event markers to the embedded map through origin-checked messages. The map uses its local OpenStreetMap-derived Dijkstra router and directly watches browser geolocation. External walking directions use one-shot device location and open a Google Maps URL. Google Routes and Places are disabled. Schedule walking estimates use a separate precomputed distance table. No device position is persisted.

Profile pictures are stored on the device. Official event images use the same-origin photo API, a bounded in-memory cache and a Greetings fallback.

Google Calendar supports guest and signed-in free/busy import. Its OAuth connection and plan-link stores are in server memory and are lost on restart. Signed-in import uses the calendar busy-store RPC to save intervals to `busy_times`; the `calendar_busy_refresh` proposal is a deployment prerequisite and has not been independently verified in the hosted database. The manual event-draft link is available in the released UI and requires the student to save the draft. Direct OAuth event synchronization is implemented but unreachable from the released UI; it is drawn as conditional and is not counted as a released feature.

Implementation references: [server composition](../../../app/server/handlers.ts), [token guard](../../../app/server/verifiedTokens.ts), [Google API](../../../app/server/googleApi.ts), [calendar service](../../../app/server/googleCalendar.ts), [map view](../../../app/src/view/MapView.tsx), [embedded router](../../../app/public/map/route.js), [device location](../../../app/src/controller/deviceLocation.ts), [photo API](../../../app/server/eventPhotos.ts).

## CRC

![CRC diagram](CRC-Diagram.png)

Cards describe logical responsibilities, including functional TypeScript model modules rather than implying that all are literal classes. Supporting components are separated from the core model. Lines use UML association, dependency, aggregation and composition without relationship verbs or cardinalities. A diamond is on the containing or owning concept. Account composition applies to persisted profile and busy-time records; guest busy time is device-local. Removing a plan does not delete its event.

FitAssessment consumes event timing and a derived FreeWindow, not a persisted BusyTime record. MapView supplies marker data to the map using MapPresenter; the embedded map does not query EventCatalog. The walk estimator and interactive campus router are separate. Image components are represented because they have responsibilities, not because they are SQL entities.

The architecture also has genuine interface realization: HTTP catalog clients and the composed catalog implement EventCatalogPort; the Supabase, memory and browser event-table adapters implement EventTable; personal HTTP, Supabase and memory stores implement PersonalStorePort. These are structural TypeScript contracts, not an invented inheritance hierarchy.

## ER

![ER diagram](ER-Diagram.png)

This Chen-style drawing uses rectangles for entities, ovals for attributes, underlined primary keys, plain relationship lines, and a diamond only for the actual many-to-many plan table. Foreign keys are implied by the connections, following the course examples.

| Entity or relationship | Physical schema |
| --- | --- |
| Account | `auth.users` (application-relevant identity fields) |
| Profile | `public.profiles`; id references auth.users.id |
| Event | `public.events`; nullable posted_by references auth.users.id |
| BusyTime | `public.busy_times`; user_id references auth.users.id |
| Plans | `public.my_plans`; composite key (user_id, event_id), references auth.users and events |

Only student posts enter `events`. Imported public listings are read live and never stored there. Plans of imported listings stay on the device under the account ID; signed-out plans and busy time also remain device-local. Profile pictures, event images, derived free windows, fixed categories and campus geography are outside the SQL model.

The drawings cover enabled workflows rather than inactive schema proposals. For deployment history and the unverified refresh RPC, see [schema as deployed](../../../supabase/SCHEMA_AS_DEPLOYED.md). Do not apply a migration based on a diagram.
