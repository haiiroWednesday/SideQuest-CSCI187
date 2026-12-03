# 05 | Usability testing summary

## Method and evidence

The [team's full usability-testing document](https://docs.google.com/document/d/1C-J3AY_VkKulx8Jr3m6lA3LfnVPXrBKy/edit) records three laptop sessions on December 1, 2026: P00, P01 and P02, observed by Devonny Grajeda, Sembiyan Arunkumar and Daven Baloca respectively. The neutral moderated protocol asks students to think aloud and attempts three core tasks, with optional exercises only where safe and supported. The original document's combined findings table was blank; this is a synthesis of its three actual individual records, not invented completion data.

[Task prompts](Interview-Questions.md) · [Individual observations (PDF)](Interview-Notes.pdf) · [Text version](../../engineering/usability/Interview-Notes.md) · [Consent evidence status](Consent-Forms.md)

## Recorded results

| Core task | Independently completed | Qualification |
| --- | ---: | --- |
| Find an event | 3/3 | P01 did not notice category controls; P00 and P02 used categories. |
| Save a plan | 3/3 | The Plan It flow was readily found. P02 accidentally added busy time in Schedule and removed it. |
| Find venue | 3/3 | P00 backtracked through another listing; P01 initially missed the event marker; P02 scanned the map for a route start. |

The additional map task for P00 was assisted (SCDI name clarification; original marked I/P). The additional busy-time tasks for P01 and P02 were marked independent; P01 doubted persistence and wanted earlier conflict feedback. The full-fit and event-posting optional tasks do not have completed marks in the source. No timing measures, mobile sessions or signed consent records have been verified. The three-person sample is formative and cannot establish a general success rate.

## Processed findings and follow-up

| Finding | Recorded evidence | Recommended response / validation |
| --- | --- | --- |
| Event details and personal planning work well for these participants | All three core discovery and save tasks were marked independent; P00 appreciated dates, details, feedback and schedule-conflict information. | Preserve the clear Plan It action and explicit saved-state feedback. |
| Discovery controls and list density need clearer signaling | P01 missed filters/colors and found the list long; P00 requested more compact tickets and a single-day option. | Test more conspicuous filters, shorter day navigation and compact card layouts, without relying on color alone. |
| Map access and terminology introduce friction | P00 returned to Discover from Schedule and needed SCDI clarification; P01 initially missed the marker and noticed inconsistent naming; P02 searched successfully but scanned for the start point. | Test direct map links from saved events, campus acronym aliases, clear marker labels and route-start instructions. |
| Busy-time interaction and feedback need care | P01 wanted clearer persistence and earlier conflict feedback; P02 accidentally added a block by clicking blank space. | Verify explicit confirmation, undo/remove behavior, keyboard access and conflict visibility on the final candidate. |

These are recommendations derived from observed behavior. Their presence does not prove the changes shipped or were retested. The earlier [one-session report in Git history](https://github.com/haiiroWednesday/SideQuest-CSCI187/blob/061f9bd55a27fbaa97ec8300018ec10c97a67bd4/engineering/SIDEQUEST_USABILITY_TESTING.md) is superseded; the full team source uses P00 for that participant, correcting the earlier report's P01 label.

## Submission evidence still required

- Verify original signed consent forms and any individual original notes required by the instructor. The repository copies are anonymized; private records should be submitted via the approved course channel.
- Confirm the tested deployment/build identifiers where available.
- Record follow-up observations only if the team actually performs retesting.
