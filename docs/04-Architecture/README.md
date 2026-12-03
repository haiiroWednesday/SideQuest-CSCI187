# 04 | Architecture

The diagrams describe the release candidate code and evidenced database contracts. Hosted activation and disposable-stack testing are distinguished; review-only group and Google connection tables are excluded from the deployed schema claim.

## Architecture overview

![Architecture overview](Architecture-Overview.png)

MVC separates presentation, coordination and domain rules. Ports and adapters isolate the catalog, event feeds, notifications and personal storage. The server checks authorization; WebSockets announce public changes and clients refetch authoritative data. [Detailed architecture explanation](../../engineering/diagrams/submission/Architecture-Overview.md).

## CRC diagram

![CRC diagram](CRC-Diagram.png)

CRC roles map to TypeScript modules, functions and interfaces. [Responsibilities and collaborators](../../engineering/diagrams/submission/CRC-Diagram.md).

## ER diagram

![ER diagram](ER-Diagram.png)

Public event storage and the tested personal account schema are represented; see [schema evidence and limitations](../../engineering/diagrams/submission/ER-Diagram.md).

## Editable source

[Editable three-page diagrams.net drawing](Editable-Diagrams.drawio) contains the same nodes and relationships as the PNG previews. The original source revision was 5c7a0a6. [Historical architecture](../../engineering/diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.md) and [PR #173](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/173) provide deployment context.
