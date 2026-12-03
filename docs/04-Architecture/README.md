# 04 | Architecture, CRC and ER

**Final submission drawings, December 3, 2026.** The supplied PNGs and editable source are the same design set. The architecture drawing distinguishes active, conditional, device-local and disabled features. The staging/database status annotations in the artwork are the team's supplied December 3 record; the independent evidence available in this repository is narrower (see below).

[Architecture overview](#architecture-overview) · [CRC](#crc-diagram) · [ER](#er-diagram) · [Editable Draw.io source (Google Drive)](https://drive.google.com/file/d/1cQp0wExg7jPvfoA0uNH45LjmmUxzW8j2/view) · [Submission index](../README.md)

## Architecture overview

![SideQuest architecture overview](Architecture-Overview.png)

[Open editable drawing in Google Drive](https://drive.google.com/file/d/1cQp0wExg7jPvfoA0uNH45LjmmUxzW8j2/view). React MVC organizes browser presentation, coordination and shared domain rules. The Node service holds provider credentials, exposes same-origin APIs and implements replaceable catalog/storage and notification adapters. Groups is shown in grey because access is disabled; the report-post feature added in PR #182 is also disabled until approved SQL and its flag are enabled.

## CRC diagram

![SideQuest CRC diagram](CRC-Diagram.png)

[Open editable drawing in Google Drive](https://drive.google.com/file/d/1cQp0wExg7jPvfoA0uNH45LjmmUxzW8j2/view). These are core domain roles, implemented through TypeScript modules, interfaces and functions, rather than seven literal class declarations. Groups and the hidden Someday page are excluded from the active UI scope. Ownership operations and calendar import are subject to release configuration.

## ER diagram

![SideQuest Chen ER diagram](ER-Diagram.png)

[Open editable drawing in Google Drive](https://drive.google.com/file/d/1cQp0wExg7jPvfoA0uNH45LjmmUxzW8j2/view). The drawing is a conceptual model of the active student workflow. Its labels account_id, event_id and busy_id refer to physical primary keys named id in auth.users, public.events and public.busy_times. The plans relationship is public.my_plans with composite key (user_id, event_id); display_name belongs to public.profiles, whose id references auth.users.id. BusyTime uses user_id. Account-to-post is one-to-many with a nullable posted_by reference in the ownership proposal; account-to-busy-time is one-to-many and account-to-event plans is many-to-many. The automatic migrations create events and tags; attend is confirmed in [PR #173](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/173). That record does not independently verify posted_by, the personal tables or the group tables on the exact staging database. Those December 3 artwork annotations should be confirmed by the database owner. Someday and Groups are omitted from this active-feature conceptual ER, not asserted absent from the database.

See [base SQL](../../supabase/migrations/20261103000000_create_events.sql), [personal tables proposal](../../supabase/proposals/20261124000000_accounts_personal_tables_REVIEW_ONLY.sql) and [ownership proposal](../../supabase/proposals/20261130000000_event_owner_edit_delete_REVIEW_ONLY.sql).

## Editable diagrams

[SideQuest-Editable-Diagrams.drawio in Group 3 Google Drive](https://drive.google.com/file/d/1cQp0wExg7jPvfoA0uNH45LjmmUxzW8j2/view) in [diagrams.net](https://app.diagrams.net/). The source contains the Architecture, CRC and ER pages used in the supplied images. For implementation traceability see [engineering notes](../../engineering/FINAL_PROJECT_ARCHITECTURE_TRACEABILITY.md).

[Group 3 shared folder](https://drive.google.com/drive/folders/17dTWERqc3KiuEJ4OYkBSunCA0g1j4X4o) · [Repository copy of editable source](Editable-Diagrams.drawio) · [Back to final submission](../README.md)
