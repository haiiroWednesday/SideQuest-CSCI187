# 04 | Architecture

**Current repository drawings; replacement artwork and independent schema verification outstanding.** These are the existing submission previews. Groups: built, switched off, not deployed on the recorded staging configuration. Groups are excluded from the CRC and ER scope; the architecture overview will use an explicit disabled component when the replacement artwork is supplied.

## Architecture overview

![Architecture overview](Architecture-Overview.png)

MVC separates presentation, coordination and domain rules. Ports and adapters isolate the catalog, event feeds, notifications and personal storage. The server checks authorization; WebSockets announce public changes and clients refetch authoritative data. [Detailed architecture explanation](../../engineering/diagrams/submission/Architecture-Overview.md).

## CRC diagram

![CRC diagram](CRC-Diagram.png)

CRC roles map to TypeScript modules, functions and interfaces. [Responsibilities and collaborators](../../engineering/diagrams/submission/CRC-Diagram.md).

## ER diagram

![ER diagram](ER-Diagram.png)

The public event storage and disposable-tested personal account schema are represented. Master migrations establish the events table and tags; PR #173 records the staged attend column and authenticated posting policies. The presence of the four personal tables on this exact staging project, and any posted_by column, still requires independent database-owner confirmation. Do not describe the current ER as a verified inventory of hosted tables. See [schema evidence and limitations](../../engineering/diagrams/submission/ER-Diagram.md).

## Editable source

[Editable three-page diagrams.net drawing](Editable-Diagrams.drawio) contains the same nodes and relationships as the PNG previews. The original source revision was 5c7a0a6. [Historical architecture](../../engineering/diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.md) and [PR #173](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/173) provide deployment context.
