# SideQuest

**Find campus events that fit your free time.**

SideQuest is a campus event discovery and planning application built for Santa Clara University students in CSCI 187.

## Try SideQuest

**[Open the live SideQuest application](https://sidequest-csci187-rc121-staging.onrender.com)**

No installation is required. Open the site on a phone or laptop. Guests can browse campus events; posting shared events and accessing private account data require an authorized SCU account. The free staging service may take a moment to wake up.

## What SideQuest does

- **Discover:** Browse events from the SCU calendar and independent campus sources, filter by category and availability, and ask for suggestions in plain language.
- **My Schedule:** Mark busy times, save events, identify scheduling conflicts, and adjust plans.
- **Google Calendar:** Bring in busy times with consent where the connected service is available.
- **Map:** Find campus venues and use walking directions or estimates where supported.
- **Post:** Publish campus events through the shared catalog. Editing or deleting a shared post requires the owning SCU account and the corresponding database configuration.
- **Someday:** Keep undated ideas and link them to real events. Text editing and confirmed deletion are included in the current PR #179 release candidate.

Scheduled events must fit within free time; host-marked drop-in events use a minimum 20-minute overlap. Imported events without a published end may carry an explicitly estimated duration. Event times use America/Los_Angeles.

## Implementation

React and TypeScript with MVC and replaceable ports and adapters; a Node server integrates Supabase, campus calendar feeds, Google Calendar, AI-assisted discovery and WebSocket notifications. Provider credentials stay on the server.

The hosted staging service was documented in [release PR #131](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/131). [PR #173](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/173) records subsequent staging authentication and event ownership changes. Private group planning remains outside the demonstrated release scope pending approval. The deployed revision and enabled services may differ from the current repository head.

## Project documentation

| Deliverable | Link |
| --- | --- |
| User requirements | [Requirements](REQUIREMENTS.md) |
| Technical specifications | [Specifications](SPECIFICATIONS.md) |
| System architecture | [As-built architecture](docs/diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.md) · [Editable diagram](docs/diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.drawio) |
| ER diagram | [ER draft and schema notes](docs/diagrams/FINAL_PROJECT_ER_PREVIEW.md) · [Editable diagram](docs/diagrams/FINAL_PROJECT_ER.drawio) |
| CRC reference | [CRC draft](docs/diagrams/FINAL_PROJECT_CRC_PREVIEW.md) · [Editable diagram](docs/diagrams/FINAL_PROJECT_CRC.drawio) |
| Testing | [Testing and traceability](docs/TESTING_STANDARDS_AND_TRACEABILITY.md) · [GitHub Actions](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions) |
| Usability | [Recorded usability findings](docs/SIDEQUEST_USABILITY_TESTING.md) |
| Final rubric and extra credit | [Release acceptance ledger](docs/FINAL_RUBRIC_ACCEPTANCE_2026-12-02.md) |
| Developer setup | [Application README](app/README.md) · [Supabase setup](docs/SUPABASE_LOCAL_SETUP.md) |

The older milestone diagrams and release plans are retained under [docs/](docs/) for historical reference. Draft diagrams and review-only SQL should not be interpreted as deployed functionality.

## For developers

Local development is optional for trying SideQuest. With Git and Node.js 22.12+ (Node 24 recommended):

```bash
git clone https://github.com/haiiroWednesday/SideQuest-CSCI187.git
cd SideQuest-CSCI187/app
npm ci
npm run dev
```

For configuration, production build and testing, follow the [application README](app/README.md). Use isolated test services, never the live catalog, for automated write tests. Keep all provider keys and tokens out of Git and the browser bundle.
