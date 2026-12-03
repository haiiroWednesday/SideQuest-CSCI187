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
- **Post:** Publish campus events through the shared catalog. Shared owner editing and deletion remain gated and are not claimed as shipped.
- **Release scope:** Someday and Groups are hidden or disabled in the current design. The report-post feature in PR #182 remains disabled pending approved SQL and its flag.

Scheduled events must fit within free time; host-marked drop-in events use a minimum 20-minute overlap. Imported events without a published end may carry an explicitly estimated duration. Event times use America/Los_Angeles.

## Implementation

React and TypeScript with MVC and replaceable ports and adapters; a Node server integrates Supabase, campus calendar feeds, Google Calendar, AI-assisted discovery and WebSocket notifications. Provider credentials stay on the server.

The hosted staging service was documented in [release PR #131](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/131). [PR #173](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/173) records subsequent staged posting authorization changes. Private group planning remains outside the demonstrated release scope pending approval. The deployed revision and enabled services may differ from the current repository head.

## Final submission documents

**[View all submission documents](docs/README.md) · [View all three diagrams and editable source](docs/04-Architecture/README.md)**

| Section | Document |
| --- | --- |
| 01 Proposal and interviews | [Proposal and interview summary](docs/01-Proposal-and-Interviews/README.md) |
| 02 User requirements | [Current requirements](docs/02-User-Requirements/README.md) |
| 03 Specifications | [Technical specifications](docs/03-Specifications/README.md) |
| 04 Architecture | [Architecture, CRC and ER](docs/04-Architecture/README.md) |
| 05 Usability testing | [Summary, questions and evidence status](docs/05-Usability-Testing/Summary.md) |
| 06 Demo video | [Video and recording checklist](docs/06-Demo-Video/README.md) |

The [final submission folder](docs/) contains six numbered deliverable folders. All supporting development records and historical documents are in [engineering/](engineering/README.md). The numbered requirements and specifications mirror the root compatibility documents; update both together. Missing evidence is explicitly identified rather than presented as completed.

## Engineering references

| Deliverable | Link |
| --- | --- |
| User requirements | [Requirements](REQUIREMENTS.md) |
| Technical specifications | [Specifications](SPECIFICATIONS.md) |
| System architecture | [Current architecture](docs/04-Architecture/README.md) · [Editable diagrams](docs/04-Architecture/Editable-Diagrams.drawio) |
| ER diagram | [Current ER](docs/04-Architecture/ER-Diagram.png) · [PNG](docs/04-Architecture/ER-Diagram.png) |
| CRC reference | [Current CRC](docs/04-Architecture/CRC-Diagram.png) · [PNG](docs/04-Architecture/CRC-Diagram.png) |
| Testing | [Testing and traceability](engineering/TESTING_STANDARDS_AND_TRACEABILITY.md) · [GitHub Actions](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions) |
| Usability | [Combined three-session findings](docs/05-Usability-Testing/Summary.md) |
| Final rubric and extra credit | [Release acceptance ledger](engineering/FINAL_RUBRIC_ACCEPTANCE_2026-12-02.md) |
| Developer setup | [Application README](app/README.md) · [Supabase setup](engineering/SUPABASE_LOCAL_SETUP.md) |

The canonical editable source is the [three-page submission drawing](docs/04-Architecture/Editable-Diagrams.drawio). Superseded final drawing drafts are available in [Git history](https://github.com/haiiroWednesday/SideQuest-CSCI187/tree/061f9bd55a27fbaa97ec8300018ec10c97a67bd4/engineering/diagrams), not in the current checkout.

The older milestone diagrams and release plans are retained under [engineering/](engineering/README.md) for historical reference. Review-only SQL and historical design records should not be interpreted as deployed functionality.

## For developers

Local development is optional for trying SideQuest. With Git and Node.js 22.12+ (Node 24 recommended):

```bash
git clone https://github.com/haiiroWednesday/SideQuest-CSCI187.git
cd SideQuest-CSCI187/app
npm ci
npm run dev
```

For configuration, production build and testing, follow the [application README](app/README.md). Use isolated test services, never the live catalog, for automated write tests. Keep all provider keys and tokens out of Git and the browser bundle.
