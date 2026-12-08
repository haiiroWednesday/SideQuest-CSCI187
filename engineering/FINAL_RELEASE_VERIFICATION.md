# Final release verification

SideQuest's final release is documented in the [submission index](../docs/README.md), [requirements](../REQUIREMENTS.md), [specifications](../SPECIFICATIONS.md) and [architecture](../docs/04-Architecture/README.md). The [hosted application](https://sidequest-csci187-rc121-staging.onrender.com) is available for review without local database setup.

## Recorded verification

| Area | Evidence |
| --- | --- |
| Automated application tests and build | [Passing main-branch checks](https://github.com/haiiroWednesday/SideQuest-CSCI187/commit/6eceb5a042121226707f93ebfe4b896423c7f917/checks), [current CI](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions) |
| Real database and independent browser contexts | [Database-backed acceptance and browser checks](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/287/checks), including authenticated persistence and account isolation in a disposable Supabase environment |
| Scheduling and attendance | [Independent oracle tests](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/288/checks), covering 10,000 scheduling inputs and 2,592 attendance boundary combinations |
| Hosted public catalog and realtime transport | [Successful read-only deployment check](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47831972516): 138 unique event records, valid intervals, public event detail, shared configuration, enabled authentication, AI configuration, same-origin WebSocket upgrade and cross-origin rejection |
| Google Calendar import | [Team-reported live import and readback](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/254); [schema record](../supabase/SCHEMA_AS_DEPLOYED.md) |
| Usability, accessibility and extra credit | [Five usability sessions](../docs/05-Usability-Testing/README.md), [demo video and feature evidence](../docs/06-Demo-Video/EXTRA_CREDIT.md) |

The demo identifies which scenes use the hosted service and which use isolated test data. The hosted diagnostic is read-only; authenticated mutations and database permissions are exercised by the disposable database suite. The hosted server's `/api/version` endpoint reports its deployed commit. No credentials or personal calendar details are needed to review the evidence.

## Release scope

Groups, Someday and reporting are outside the enabled release. Known product limits are recorded in the requirements and specifications. Earlier milestone acceptance worksheets remain historical evidence and are not additional submission tasks.
