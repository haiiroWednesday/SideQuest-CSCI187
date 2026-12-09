<p align="center">
  <a href="https://sidequest-csci187-rc121-staging.onrender.com"><img src="app/public/icons/bird-192.png" alt="SideQuest app icon" width="88"></a>
</p>

<h1 align="center">SideQuest</h1>
<p align="center">Find campus events that fit your free time.</p>
<p align="center"><strong><a href="https://sidequest-csci187-rc121-staging.onrender.com">Open SideQuest</a></strong><br>Santa Clara University · CSCI 187 · Group 3</p>

SideQuest helps SCU students discover campus events, find activities that fit their free time, and plan their week. It combines live campus calendars and student posts with schedule-aware search, Google Calendar import, AI assistance and a campus walking map.

## Final project deliverables

[Group 3 Google Drive](https://drive.google.com/drive/folders/17dTWERqc3KiuEJ4OYkBSunCA0g1j4X4o) · [Submission index](docs/README.md)

| # | Deliverable | Open |
| --- | --- | --- |
| 1 | Proposal and interviews | [Summary](docs/01-Proposal-and-Interviews/README.md) · [Original proposal](https://docs.google.com/document/d/1sz24aVNedVlzwqg5Iamuo0IYeSwjN80AHVI0s3glTpg/edit) · [Interview notes](https://docs.google.com/document/d/1NRX14JTG78lvDj_AUFRzaricBm-QR4vECJiLfvXGu1M/edit) · [Personas](https://docs.google.com/document/d/13OOI6XF8nOiJcPj4t3Jdfxqid2EOuCfh78p7x7cYOGE/edit) |
| 2 | User requirements | [Final requirements](docs/02-User-Requirements/README.md) · [Original requirements (Drive)](https://drive.google.com/drive/folders/19Vej3wS3hBY36L5OU0xxmWoj62hNpISm) |
| 3 | Specifications | [Specifications](docs/03-Specifications/README.md) |
| 4 | System architecture, CRC and ER | [Final diagrams](docs/04-Architecture/README.md) · [Editable diagrams (repository)](docs/04-Architecture/Editable-Diagrams.drawio) · [Original graded diagrams (Google Drive)](https://drive.google.com/file/d/1H-6tvryv4l8X833slG2vLorbqbRdXEsS/view) |
| 5 | Usability study | [Study and signed consent sheets](docs/05-Usability-Testing/SideQuest-Usability-Study.pdf) · [Findings](docs/05-Usability-Testing/README.md) · [Moderator notes](docs/05-Usability-Testing/usability-notes/README.md) |
| 6 | Demo video | [Watch or download](docs/06-Demo-Video/SideQuest-demo-video.mp4) |

**Extra credit:** [Demonstration timestamps, implementation and rationale](docs/06-Demo-Video/EXTRA_CREDIT.md).

## Implementation and testing

React, TypeScript, Node, WebSockets and Supabase PostgreSQL, with MVC and typed ports and adapters.

[Source code](app/src) · [Server](app/server) · [Database schema](supabase/SCHEMA_AS_DEPLOYED.md) · [Unit tests](app/tests) · [Browser tests](app/e2e) · [Release verification](engineering/FINAL_RELEASE_VERIFICATION.md) · [CI results](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions)

## Developer setup

[Local installation and test commands](app/README.md) · [Team development guide](TEAM_SETUP_GUIDE.md)

Use the hosted application for the complete experience. Local development defaults to the final appearance and browser-only storage. A connected template enables the release feature switches with authorized credentials.
