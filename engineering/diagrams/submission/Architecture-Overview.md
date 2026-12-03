# SideQuest architecture

MVC separates React presentation, coordination and domain validation. Ports and adapters isolate event storage, notification delivery, photo retrieval and personal storage from outside providers. SCU and club calendars decorate the public catalog; WebSocket change IDs prompt authoritative HTTP reloads. Optional Google and AI calls stay server-side. [Full historical architectural detail](../FINAL_AS_BUILT_PORTS_ADAPTERS.md).

![SideQuest architecture](../../../docs/04-Architecture/Architecture-Overview.png)

[Editable three-page drawing](../../../docs/04-Architecture/Editable-Diagrams.drawio)

```mermaid
flowchart TB
  view["React Views<br/>Discover / Schedule / Map / Post / Account"]
  ctrl["Controllers<br/>findEvents / presentDiscover / accountData"]
  model["Models and ports<br/>eventCatalog / fitAssessment / schedule"]
  client["Same-origin client adapters<br/>HTTP catalog / personal / auth / Google"]
  node["Node HTTP and security<br/>handlers / API / verifiedTokens"]
  store["Storage and source adapters<br/>Supabase / SCU feed / club feeds"]
  db["External systems<br/>Postgres / Auth / Google / AI"]
  ws["CatalogPublisherPort<br/>WebSocket public ID notification"]
  view -->|"actions"| ctrl
  ctrl -->|"rules"| model
  ctrl -->|"commands"| client
  client -->|"HTTPS"| node
  node -->|"catalog / personal ports"| store
  store -->|"provider APIs"| db
  node -->|"change ID"| ws
  ws -->|"WSS / refetch"| client
```
