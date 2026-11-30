# SideQuest final architecture: as built on master

**Locked for the Dec 2 demo.** Checked against `master` at `bf46510` (Nov 30, 2026) and the running staging service, which deploys `master`. Every box below names a file that exists on that commit. Dashed lines are built but switched off on staging. Nothing proposed is drawn as shipped.

MVC organizes the React app: Views render, Controllers prepare screens and coordinate, and Models own data, validation and the fit rule. Around it, ports and adapters keep the outside systems (Supabase, SCU's calendar, club calendars, Google, the AI provider, WebSockets) replaceable behind one interface each.

**Editable companion:** [FINAL_AS_BUILT_PORTS_ADAPTERS.drawio](FINAL_AS_BUILT_PORTS_ADAPTERS.drawio) (diagrams.net → File → Open From → Device). The Mermaid below is the same diagram.

```mermaid
flowchart TB
  subgraph Browser["Browser · React (MVC)"]
    direction TB
    Views["Views<br/>Discover + Ask SideQuest · Map + Walk there<br/>My Schedule · Post an event · Account"]
    Ctrl["Controllers<br/>findEvents · presentDiscover · presentSchedule<br/>timeAdvice · aiDiscovery · eventPhotos"]
    Model["Models<br/>eventCatalog (EventCatalogPort) · fitAssessment<br/>schedule · eventCategories · walkEstimate"]
    Clients["Client adapters<br/>httpEventCatalog · personalClient · emailAuthClient<br/>googleClient · catalogRealtime"]
    Local[("Device storage<br/>plans, busy times, look")]
    GroupUI["Groups views<br/>(off on staging)"]
    Views --> Ctrl --> Model
    Ctrl --> Clients
    Model --> Local
  end

  subgraph Node["Node server · one service on Render"]
    direction TB
    Handlers["handlers.ts: one ordered list<br/>auth · personal · google · ai · photos · catalog"]
    CatApi["api.ts<br/>validate, then save through the port"]
    Guard["verifiedTokens<br/>checks every signed-in request"]
    Budget["aiProviderBudget<br/>100 paid calls a day"]
    GroupApi["groupApi<br/>(off: 503)"]
  end

  subgraph Ports["Ports"]
    direction LR
    PCat{{"EventCatalogPort / EventTable"}}
    PPub{{"CatalogPublisherPort"}}
    PPhoto{{"EventPhotoSource"}}
    PPersonal{{"PersonalStorePort"}}
  end

  subgraph Adapters["Adapters"]
    direction TB
    Supa["supabaseEventTable"]
    Mem["inMemoryEventTable<br/>(tests, demo)"]
    Scu["withScuCalendar<br/>read-only, SCU LiveWhale feed"]
    Clubs["withCampusCalendars<br/>read-only, club .ics feeds"]
    WS["catalogRealtime<br/>WebSocket publisher"]
    Photo["eventPhotos<br/>proxy, images only, 1.5 MB cap"]
    PSupa["personalSupabase"]
    Otp["supabaseEmailAuth<br/>@scu.edu codes only"]
    GCal["googleCalendar<br/>free/busy in, plans out"]
    GRoute["googleRoutes<br/>(off)"]
    AI["aiProvider<br/>Responses API, server key"]
  end

  subgraph Outside["Outside systems"]
    direction LR
    DB[("Supabase Postgres<br/>public.events · personal tables")]
    Auth[("Supabase Auth")]
    SCU["events.scu.edu"]
    ICS["Club Google calendars"]
    Google["Google Calendar API"]
    LLM["AI provider"]
    Other["Other open browsers"]
  end

  Clients -- "HTTPS, same origin" --> Handlers
  Clients -. "WSS: catalog.changed (ID only)" .- WS
  GroupUI -.-> GroupApi
  Handlers --> CatApi --> PCat
  CatApi --> PPub
  Handlers --> Guard
  Handlers --> Budget --> AI
  Handlers --> PPhoto
  Handlers --> PPersonal
  PCat --> Clubs --> Scu --> Supa
  PCat --> Mem
  PPub --> WS --> Other
  PPhoto --> Photo --> SCU
  PPersonal --> PSupa --> DB
  Supa --> DB
  Scu --> SCU
  Clubs --> ICS
  Guard --> Otp --> Auth
  Handlers --> GCal --> Google
  Handlers -.-> GRoute
  AI --> LLM
```

## What each layer is responsible for

| Layer | Files on master | Responsibility |
| --- | --- | --- |
| Views | `app/src/view/` (DiscoverView, AiDiscoverPanel, ScheduleTrailView, PostEventFields, AccountPanel, map page) | Render and take input. No domain rules, no storage calls. |
| Controllers | `app/src/controller/` (findEvents, presentDiscover, presentSchedule, timeAdvice, aiDiscovery, eventPhotos) | Turn model data into screen models, coordinate user actions, call client adapters. Cannot import React. |
| Models | `app/src/model/` (eventCatalog, fitAssessment, schedule, eventCategories, walkEstimate, attend) | Event contract and validation, the strict full-fit rule, categories, walking estimates. One authoritative copy of each rule. |
| Client adapters | `app/src/model/httpEventCatalog.ts`, `app/src/controller/{personalClient,emailAuthClient,googleClient,catalogRealtime}.ts` | The browser only talks to its own server. No database, AI or Google keys reach the bundle (checked on every build by `scripts/check-browser-bundle.mjs`). |
| Server | `app/server/handlers.ts`, `api.ts`, `verifiedTokens.ts`, `aiProviderBudget.ts` | One ordered handler list shared by the dev and production servers. Validates before saving, checks tokens, caps paid AI calls. |
| Ports | `EventCatalogPort` and `EventTable` (`model/eventCatalog.ts`), `CatalogPublisherPort` (`model/catalogChanged.ts`), `EventPhotoSource` (`server/scuCalendar.ts`), `PersonalStorePort` (`model/personalData.ts`) | The seams. Each has at least two implementations or a test double. |
| Adapters | `supabaseEventTable`, `inMemoryEventTable`, `scuCalendar`, `campusCalendars`, `catalogRealtime`, `eventPhotos`, `personalSupabase`, `supabaseEmailAuth`, `googleCalendar`, `aiProvider` | Talk to one outside system each. |

## Why this goes beyond MVC

MVC alone says where presentation, coordination and data live. It does not say how the app swaps a data source or a delivery channel. Four seams on master do:

1. **Event storage.** `EventCatalogPort` sits over an `EventTable`. Supabase and in-memory tables implement the same contract, and the unit tests and demo build run on the in-memory one.
2. **Read-only sources as decorators.** `withScuCalendar` and `withCampusCalendars` wrap whatever catalog they are given. They add SCU and club events without the controllers knowing where an event came from, and each has its own switch.
3. **Notifications.** `CatalogPublisherPort` decouples "an event changed" from WebSockets. Tests use a spy. A failed notification never undoes a saved event.
4. **Photos.** `EventPhotoSource` lets the photo proxy serve SCU host photos without the browser ever loading an outside image (CSP `img-src 'self'`).

## Status on staging (Nov 30)

| Feature | State | Evidence |
| --- | --- | --- |
| Shared catalog, SCU calendar, club calendars | On | `/api/catalog` shared, 205 events listed |
| Host photos | On | `/api/events/photos`: 140 |
| Live updates (WebSocket) | On | Two-tab update, wrong origin refused |
| Ask SideQuest (AI) | On | `/api/ai/status` available, live queries |
| Email-code sign-in, @scu.edu only | On | `/api/auth/status` enabled |
| Account tables (plans, busy, profile) | On | `/api/me` answers 401 until signed in |
| Google Calendar | On, one real connect outstanding | `/api/google/status` calendar enabled |
| Posting requires sign-in | **Off** | `/api/catalog` does not report `postingRequiresSignIn`. Turning it on waits on Daven's review-only SQL (#124) |
| Edit and delete own event on the shared catalog | Off | Waits on `supabase/proposals/20261130000000_event_owner_edit_delete_REVIEW_ONLY.sql` |
| Groups | Off | `/api/groups` 503. Not part of Dec 2 |
| Google walking routes and places | Off | `/api/google/status` routes and places disabled |

**Do not present as shipped:** group tables, walking routes checked on foot, the owner edit and delete SQL, or verified-only posting. Those are built or proposed, and labelled as such above.
