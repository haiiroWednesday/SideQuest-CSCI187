# 01 | Proposal and interviews

## Project proposal

The [original P0 final proposal](https://docs.google.com/document/d/1sz24aVNedVlzwqg5Iamuo0IYeSwjN80AHVI0s3glTpg/edit) identified students' weekend free time, fragmented discovery, feasibility and spontaneous friend coordination as the central problem. Its broader proposed filters (including weather), saved and rated past activities, and solo or group outings were design goals, not all delivered features. The team narrowed the working implementation to scheduled campus events and personal planning.

SideQuest is a CSCI 187 campus event discovery and planning application for Santa Clara University. It helps students turn a free period into a feasible activity without having to search several services, compare times manually and lose track of the decision. Its core workflow is discover an event, check available time, save the event to My Schedule, and revisit or remove the plan. Students with verified SCU inboxes can contribute events where authenticated posting is enabled.

## Original interview evidence

The original [P1 interview questions and notes](https://docs.google.com/document/d/1NRX14JTG78lvDj_AUFRzaricBm-QR4vECJiLfvXGu1M/edit) and [P1 personas and scenarios](https://docs.google.com/document/d/13OOI6XF8nOiJcPj4t3Jdfxqid2EOuCfh78p7x7cYOGE/edit) are the sources for this summary. Two qualitative interviews informed the design; they are not representative statistics.

| Interview | What the participant reported | Product implication |
| --- | --- | --- |
| P1 interview 1 | Small rotating groups of two or three, usually one destination for two to three hours; Google and AI search followed by messaging; long decisions, forgotten places and friends' conflicting schedules. | Availability-first discovery, short event comparisons, saved plans and a future-idea store. |
| P1 interview 2 | Plans centered on friends; aligning schedules was hardest, including commitments absent from calendars. A desired trip fell through due to competing commitments; a nearby dinner can replace a higher-commitment outing. Flyers, Instagram, Luma and word of mouth supplied ideas. | Personal busy-time entry, multiple event sources, location context and optional group consent; avoid assuming that an informal yes is a commitment. |

The original personas are Jordan Smith (lightweight opportunity planner, primary) and Maya Martinez (relationship-centered coordinator). They are synthesized design personas, not additional interview participants.

## Scope and evolution

The M2 slice deliberately prioritized post, find, full-fit matching and local Schedule. The final candidate adds responsive Discover and Schedule, source-backed event intake, busy-time input, map support, optional AI and calendar adapters, and owner-scoped accounts. Someday and group planning remain distinct from public events. The production-design navigation hides Someday and hosted group deployment is gated. Original ambitions such as cost, weather, registration enforcement and full group availability comparison remain deferred; see the [current requirements](../02-User-Requirements/README.md).

## Evidence and traceability

- [Original P3 requirements](https://docs.google.com/document/d/11Yq8sW1aOphznZHP-zbul2OedCbLJtxczb-ZZDD3oR8/edit)
- [Original P4 architecture](https://docs.google.com/document/d/11MKHb3f40Yl81Rx__Mna2lRFf5ooZZUD22QEUnmpiO4/edit)
- [Original interview research synthesis](../../engineering/DEEP_RESEARCH_PRODUCT_STRATEGY_2026.md)
- [Final usability testing](../05-Usability-Testing/Summary.md)
- [Final requirements](../02-User-Requirements/README.md) and [technical specifications](../03-Specifications/README.md)
