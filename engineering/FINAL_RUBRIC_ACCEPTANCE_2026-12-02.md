# Final project release acceptance — December 2, 2026

Source: the final-project rubric supplied by the team on December 2. Its heading says 34.5; the listed allocations total 35. Confirm the discrepancy with the instructor. Do not change the listed weights. Extra credit is separate.

This is a review checklist, not a grade estimate or a claim that a gate passes. Use an exact release commit and deployment for all verification. Record reviewer, date, environment, observed result, and evidence link. PASS requires evidence; FAIL means an observed defect; BLOCKED means missing prerequisite; NOT CHECKED means no evidence collected.

| Criterion | Points | Release acceptance | Current review finding |
| --- | ---: | --- | --- |
| Feature completeness/depth | 7.5 | Trace original interviews and proposal to complete discovery, personal planning, social coordination, search/filter and supported CRUD; reload and restart persistence | Group planning and shared event owner editing/deletion documented off on Nov 30; verify current flags and approval |
| Correctness | 5 | Normal, boundary, invalid, outage, retry, privacy and cross-feature scenarios on real release | Impossible busy date reproduced; patch in this PR. End-time policy discrepancy remains |
| UX | 4 | Desktop and phone task flows; loading, empty, error and success states, destructive confirmation, clear timeline and map, explicit usability-framework rationale | Verify current release; screenshots alone are insufficient |
| Unit tests | 4.5 | Map every exposed user feature to unit tests with expected values and meaningful negative cases; run full suite | Existing rubric manifest validates references, not semantic feature coverage |
| Usability testing | 2.5 | Detailed synthesis with examples, neutral questions, all individual and processed notes, names and genuine signatures of both interviewers and participant | PR #175 contains findings; confirm consent and complete evidence separately |
| Architecture | 2.5 | Trace Views, Controllers, Models and ports/adapters; inspect dependency boundaries and justified responsibilities | Nov 30 diagram is historical until verified against release |
| Clean code and docs | 3 | Independent code inspection; clean clone and reproducible README; documented configuration, constraints and troubleshooting | Root README still describes M2 exclusions and Nov 23 candidate |
| Requirements/specifications | 2 | Match all exposed features and constraints to exact release, with deferred items explicitly separated | November 26 documents need reconciliation |
| CRC and ER | 2 | Actual final CRC responsibilities/collaborators and persisted ER keys, attributes and cardinalities; separate proposals | Current architecture review mixes multiple dated statuses; verify final deployed schema |
| Git | 1 | Scoped commits, feature branches, independent PR review and green CI on exact head | Review history, not AI self-approval; no direct master edits |
| Demo/proposal/interview summary | 1 | Confirm files, readable demo and genuine research evidence are included | Not checked |

## Release-critical decisions

- Confirm whether unpublished end times are intentionally estimated (current eventCatalog code carries endAssumed and 120 minutes) or excluded (Nov 27 architecture and Nov 26 requirements). Keep source facts distinct from estimates. Do not change this policy without team agreement; never imply verified end or verified full fit from an estimate.
- Resolve scope and ownership for event edit/delete, group planning, and Google Calendar persistence. Do not activate review-only SQL or optional services merely to claim marks. Daven reviews database/external ingestion; Sembiyan owns personal Google Calendar.
- Verify that signed-in users can save imported event IDs and retrieve them after reload. Read-only catalog providers and foreign-key-backed personal plans require an explicit persistence contract. This is a test target, not a proven live defect.
- Resolve requirements for independent busy-window identity, exact imported minutes and atomic calendar refresh against current implementation and open PRs; no speculative migrations.

## Work order

1. Freeze the candidate SHA; inventory all enabled UI actions and deployment flags. Record unresolved open PRs and independent reviewer.
2. Exercise complete student journeys: find/filter real events; save/remove and reload; create/edit/delete own records if supported; mark and clear busy windows; save/edit/delete Someday ideas; account sign-in and cross-device persistence; map and calendar workflows; group invitation and consent if in release scope.
3. Reproduce defects with tests; make scoped fixes; retain stable IDs, original source information and user data. Do not perform destructive production tests.
4. Use a separate staging/fixture environment for write and failure acceptance. Run the following from app/ after a clean install, with local servers stopped.

```sh
npm ci
npm run test:regression
npm run test:regression:contract
npm run test:regression:journeys
```

5. Reconcile README, REQUIREMENTS.md, SPECIFICATIONS.md, final CRC/ER diagrams and as-built architecture using the same release SHA and independently verified live schema. Retain historical documents. Document actual limitations and the reason for deferred features.
6. Collect genuine usability notes, consent, demo and independent review evidence. Release only when applicable gates pass or remaining shortcomings are explicitly reported.

## This PR

The busy-date Model now uses the same strict calendar-day check as event validation. The old Date.parse check accepted 2026-02-30 as March 2. New tests exercise invalid dates, leap days, exact minutes and reversed/equal time boundaries. Full local Vitest, build and browser suites have not run in this session (no repository checkout/network access in the execution environment). CI and independent review are required. No deployment, schema, feature flag, or master change is made by this PR.

## Extra-credit acceptance: all nine categories (5.00 maximum)

Use the instructor's [extra-credit instructions](https://docs.google.com/document/d/12slKo80yu17NZw5nbrB0U1C_nj7mLq6h6uQoSbkCVQk/edit). The November 23 [plan](FINAL_EXTRA_CREDIT_EXECUTION_PLAN_2026-11-20.md) contains historical implementation and demonstration procedures. This December 2 supplement supersedes its old availability claims only where newer evidence is explicitly cited.

| Category | Max | Newest evidence inspected | Required final proof / blocker |
| --- | ---: | --- | --- |
| Advanced architecture | 1.00 | [Nov 30 as-built MVC + ports/adapters](diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.md): catalog, publisher, media and personal store ports | Demonstrate implementation on exact final SHA; confirm accepted M2 reflection and editable final diagram |
| Realtime WebSockets | 1.00 | Nov 30 staging record reports two-tab update and wrong-origin refusal | Record same-commit two-browser update without refresh, reconnect, origin denial; no private data in frame |
| External systems/hardware | 0.75 | SCU and club feeds and Google Calendar status reported on; real Google connect outstanding in Nov 30 record | Real Calendar read/export with consent, source-backed feed and map/location interaction; document exact supported operations and limitations |
| Automated E2E | 0.50 | Existing Playwright suite; Someday CRUD browser test in this PR; initial PR #179 head React and SQL CI passed | Latest head must pass full automated E2E, build, SQL and relevant integration; demonstrate representative journeys and negative paths |
| AI with application data | 0.50 | Nov 30 staging record reports live AI queries | Record actual provider-backed query and returned catalog IDs, invalid/failed query and fallback; verify exact release and no invented event |
| Modern security | 0.50 | [#173](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/173) reports verified-SCU posting enabled and anonymous POST refused; real signed-in UI post and OTP-email format outstanding | Two distinct authorized accounts and outsider/guest: login, isolation, unauthorized writes, expiry/revocation, account persistence; do not equate personal Auth with unverified group Auth |
| Accessibility | 0.25 | Automated axe, keyboard and responsive tests; [manual worksheet](FINAL_ACCESSIBILITY_ACCEPTANCE_2026-11-23.md) | Real keyboard-only, screen reader, zoom, mobile checks and actual observations; fix blockers and retest |
| Publishing | 0.25 | Nov 30 as-built record reports public staging service; #173 reports Dec 1 redeployment | Record actual accessible HTTPS URL, SHA, functioning core journeys, WSS, and persistence across approved restart |
| Advanced external library | 0.25 | React, ical.js and ws in app/package.json; nontrivial React views and hooks | Explain and demonstrate substantial library use in the working release; installation alone is not evidence |
| **Total potential** | **5.00** | No awarded score inferred | All nine must be separately demonstrated; ranged values remain instructor discretion |

Eligibility: verify individual Week 9 grade >=70%, participation and missing-assignment status, team agreement, all core requirements, and instructor acceptance of the architecture reflection. Keep keys server-only and out of GitHub. Show every extra-credit capability and implementation rationale within the permitted presentation extension.

## December 2 follow-up: actual changes and remaining release blockers

- Someday now has text editing and confirmed permanent deletion on this branch. It preserves identity, status, linked event and independent Schedule records. Existing personal-store PATCH/DELETE operations serve signed-in students; no new SQL is needed for these operations. Local and account persistence, failure rollback and stale-read deletion tests are in app/tests/someday-crud.test.ts; browser CRUD test is in app/e2e/someday.spec.ts. R5 and S6 have been updated. These are unmerged changes pending exact-head CI and independent review.
- PR #175 is merged and documents one usability participant. Its own description says additional findings and consent/signature documentation are outstanding. Collect genuine notes and signatures; never fabricate them or commit personal consent forms to the public repository.
- PR #173 reports Daven-approved staging changes on Dec 1, including attend column, verified-SCU posting flag, anonymous POST 401 and a rolled-back signed-in SQL insert. It does not establish a successful authenticated post through the hosted UI. #124 remains open and its original note about server token forwarding must be reconciled against the deployed implementation. Owner edit/delete still needs exact live evidence.
- The older PR #179 head 023b1bc0 passed React CI, SQL tests and CI; the disposable Auth/group workflow was cancelled, and design review was still running at inspection. These statuses do not transfer to the newer commits.
- No clean clone or live browser run was possible here: git ls-remote failed DNS resolution of github.com. No protected credentials, staging configuration, or migrations were changed. No independent review, human screen-reader run or instructor approval was performed.

## Verified December 2 candidate evidence

Commit `5c7a0a6846a346d487f5393d6b2370c20671d74a` passed all five applicable workflows: [React](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47022748783), [UX](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47022748883), [SQL](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47022748731), [legacy CI](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47022748784), and [real Supabase](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47022748913). The latter completed 29 full and 19 production-design acceptance checkpoints, including first-time mandatory inbox confirmation, wrong-code and reused-code rejection. This is not hosted SMTP acceptance. The numbered submission documents distinguish deployed, implemented-but-gated and missing evidence. Subsequent documentation commits have their own CI status.

## Final submission source reconciliation

The full [team usability guide](https://docs.google.com/document/d/1C-J3AY_VkKulx8Jr3m6lA3LfnVPXrBKy/edit) contains three December 1 laptop sessions; every one of the nine core task outcomes is marked independent, with documented navigation friction. The P00 additional map task involved assistance. The numbered [summary](../docs/05-Usability-Testing/Summary.md) and [individual notes](usability/Interview-Notes.md) supersede the earlier one-session evidence count; signed consent is still unverified. [Demo video](../docs/06-Demo-Video/README.md) links the actual Dec 2 v2 file; professor access and playback remain to be confirmed. Historical engineering documents remain preserved.

## December 3 documentation cleanup

Commit `061f9bd` passed all five applicable workflows. The six numbered sections remain the submission. Superseded final CRC/ER sources and their previews, the earlier single-session report and retired UI backup copies are now Git-history-only. The canonical editable drawing is [Editable-Diagrams.drawio](../docs/04-Architecture/Editable-Diagrams.drawio). The supplied December 3 PNGs and original editable source are now included in the documentation-only branch. PR #179 implementation changes and its CI results remain separate from the master-based documentation update. Groups remain excluded from CRC and ER. Confirm account tables and posted_by on the exact hosted database before treating them as deployed.
