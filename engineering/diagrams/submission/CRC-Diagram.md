# CRC: responsibilities and collaborators

CRC describes module roles rather than claiming every box is a TypeScript class. EventCatalogPort collaborates with table adapters; Discover uses fit rules; Schedule resolves event IDs and owns overlap rules; Someday owns separate private ideas. AccountData coordinates persistence and rollback; verified tokens authorize private API operations. Group-specific domain and gateway modules are built but switched off and not deployed on the recorded staging configuration. They are outside this CRC scope.

![CRC: responsibilities and collaborators](../../../docs/04-Architecture/CRC-Diagram.png)

[Editable three-page drawing](../../../docs/04-Architecture/Editable-Diagrams.drawio)

```mermaid
flowchart TB
  event["CampusEvent<br/>Validate date, time, title; stable occurrence ID"]
  catalog["EventCatalogPort<br/>Create, list and resolve events; EventTable"]
  fit["FitAssessment / attend<br/>Evaluate full fit and drop-in overlap"]
  discover["Discover controllers<br/>Prepare filtered cards and fit reasons"]
  schedule["Schedule / accountData<br/>Plan IDs, overlaps, persistence and rollback"]
  personal["PersonalStorePort<br/>Owner-scoped plans, ideas, busy time"]
  idea["Intention / Someday<br/>Validate, link, edit and remove private ideas"]
  auth["Email Auth / verifiedTokens<br/>Verify code, identity, expiry and revocation"]
  catalog -->|"stores / resolves"| event
  discover -->|"reads"| catalog
  discover -->|"assesses"| fit
  schedule -->|"resolves IDs"| catalog
  schedule -->|"persists"| personal
  idea -->|"persists"| personal
  personal -->|"caller identity"| auth
```
