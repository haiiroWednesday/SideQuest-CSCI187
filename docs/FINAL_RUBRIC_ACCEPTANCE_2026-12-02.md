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
