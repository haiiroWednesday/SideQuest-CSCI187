# RC121 release evidence and approval gate

Updated November 30, 2026. This is the authoritative working release ledger; earlier audit snapshots are historical. The application fallback remains `d922e1613eff227af7642287417588f4a67f4f4c`, [combined PR #121](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/121). The initial evidence and staging plan are retained from PR #120. A staging service now exists, but its running commit and environment must be confirmed in Render before equating it to this SHA. No automatic upgrade or production schema change is authorized by this document.

## Current integration and review

| PR | Exact head observed | Status and release decision |
| --- | --- | --- |
| [#121](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/121) | `d922e1613eff227af7642287417588f4a67f4f4c` | Seven successful workflows; Sembiyan approved Calendar changes at this head. Preserve as fallback; other independent review remains necessary. |
| [#124](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/124) | `c3e0b8183b568baf86a646fc3fc9b965b35b0e54` | Five workflows green; Daven's review-only SCU posting SQL. The user confirmed team approval of verified-SCU posting on Nov 30; applying SQL still needs Daven's structural-migration approval and a compatible app rollout. |
| [#126](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/126) | `a9b9492d8bf247a876fbeaddf5c8acfc593f5ec6` | Five workflows green; opt-in per-request verified posting, default off; no submitted review. |
| [#127](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/127) | `07ab2698cbc6d390908194392ad1e0f87e25dc49` | Six workflows green, including [real disposable Auth/PostgREST browser acceptance](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46369566629); combines #124 and #126. Draft and unreviewed. Not proof of hosted rollout. |
| [#123](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/123) | `663d6fefffa25b39a957b8a685d7eaadeb7e46a5` | Draft, no review; [design CI failed](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46369092668). Independent UI investigator reproduced legend intercepting the location-consent control; [owner notified](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/123#issuecomment-7273014531). |
| [#125](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/125) | `ca7f5e0cf3320d32e1bc9b2a275ed996c232ab84` | Four workflows green; draft, unreviewed and based on master. Needs real-event categorization evidence and combined-candidate verification. |
| [#128](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/128) | `b31e6bc109d166ebc87aa3ef577feb89fcf94623` | Five workflows green; draft and unreviewed. Independent investigator reproduced a later walking-ranked event incorrectly described as “Starts first”; [owner notified](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/128#issuecomment-7273053967). Walking estimates must not decide time-fit eligibility. |
| [#117](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/117) | `62972d3c57f4212cb46c8fa9bb32aa9c66e97987` | Database investigator owns retry idempotency. SQL and general CI green; React and design CI running at inspection. The earlier `a2f77bb` design run failed. This remains review-only and unwired; lost successful responses can still cause duplicates. |
| [#120](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/120) | `a8182d34e5a430516d2d930889ffb8aad1f802e6` | Three workflows green; staging blueprint and earlier evidence, draft and unreviewed. Compare against actual Render service; do not assume a branch pins a commit. |

Review and workflow statuses are an exact-head snapshot; refresh before merge. Drafts and green CI do not replace independent teammate approvals.

## Hosted staging observations

On November 30, read-only requests to [the actual staging host](https://sidequest-csci187-rc121-staging.onrender.com/) returned `200` and `{"shared":true}` from `/api/catalog`; `/api/events` returned `200` with two explicitly labeled test events. These are not evidence of live campus ingestion. Two independent TLS WebSocket handshakes to `/api/events/live` opened successfully with same-origin headers; no event was posted for this check, so public WSS update delivery is not yet proved. An independent test of `/api/events` previously reported a read failure after a staging database change; today's response shows the endpoint is currently readable but does not establish the cause or correct dataset.

An independent staging browser displayed the two labeled test events and the sign-in screen. Public status endpoints returned Auth enabled, accounts enabled, Groups disabled, Calendar enabled but disconnected, Routes/Places disabled, and AI available. A real browser query, “Find a watercolor art event,” returned the matching watercolor event from the current shared catalog. This is a hosted catalog-grounded suggestion, not proof of the exact deployed SHA or which upstream AI provider produced it; the catalog consists of test records. No credential or provider configuration was exposed or changed. Actual sign-in, Google OAuth and provider identity remain to be verified.

The Render dashboard was open and another agent was actively using the shared browser. Prior team discussion identifies the service branch as `integration/rc119-campus-intake-review-20261129` and reported `d922e16`, but that is secondhand and must be verified against the current deployment and actual database. Confirm permitted staging DB identity, exact deploy SHA, server-side variable presence without revealing values, active flags, Auth redirect and email limits, then run controlled account isolation and provider checks. Independent ingestion, live Google OAuth, a real AI response and production WSS delivery remain unproved. Claude is coordinating hosted UI work; avoid simultaneous edits to its browser/session.

## Architecture and mandatory release gates

The November 27 architecture v5.2.1 PDF in SideQuest project Sources distinguishes shipped tables from review-only proposals. Preserve stable occurrence UUIDs, published same-day end times, explicit drop-in rules, the server-only key boundary, and separate invitation, membership and consent. Its diagrams and current M2 requirements describe anonymous posting; on November 30 the user confirmed that the team approved verified SCU sign-in for posting. Update requirements and architecture after the reviewed implementation is selected; this scope approval does not itself approve applying SQL. Account ownership/editing and retry identity are separate decisions and must not be inferred from authentication. Google busy refresh must preserve exact minutes and rollback; Sembiyan approved #121's Calendar changes, while actual Google authorization remains pending. CRC/ER and README must describe the final agreed release rather than proposals as shipped.

Independent #127 disposable testing confirmed verified-SCU posting succeeds, but a deliberately lost successful response followed by a retry with the same real OTP-issued session still created two different event rows. The proposed policy also allows eligible users to insert directly through PostgREST, so a future retry/ownership design must enforce its contract at that boundary or explicitly replace it. The database investigator is coordinating this with Daven; no hosted schema change is authorized by this observation.

Mandatory release blockers: approved and reviewed final scope; no silent data loss on schema mismatch; reproducible posting and persistent catalog; requested privacy/security for enabled accounts; successful combined-candidate CI and acceptance; authorized, correctly configured deployment with rollback; and actual presentation/individual coursework requirements. The #123 control obstruction blocks that feature; #125/#128 may be deferred if they cannot be reviewed and verified in time. Any disabled extra-credit feature must be reported honestly rather than enabled without its prerequisites.

## Nine-category extra-credit ledger

The [instructor rubric](https://docs.google.com/document/d/12slKo80yu17NZw5nbrB0U1C_nj7mLq6h6uQoSbkCVQk/edit) caps total extra credit at five points; completion, grade, participation, team agreement and presentation requirements remain individual gates. These are estimates, not awards.

| Category (maximum) | Evidence and remaining work | Estimated eligibility |
| --- | --- | --- |
| Advanced architecture (1.00) | MVC plus replaceable catalog, personal storage and notification ports; v5.2.1 and code must be reconciled and the M2-reflection justification accepted. | 0.75–1.00 conditional |
| WebSockets (1.00) | Real disposable two-browser delivery/reconnect; hosted WSS handshake confirmed. Hosted delivery after a real write still needs evidence. | 1.00 local-demo candidate, hosted claim pending |
| External systems/devices (0.25–0.75) | Live upstream SCU feed previously observed; Maps/Calendar handoffs and device UI exist. Verify current live source, Google API and physical-device behavior. | 0.25 plausible; higher conditional |
| Automated E2E (0.25–0.50) | #121 CI includes 55 release-browser tests and disposable database/Auth/browser paths; independent current candidate must be verified after integration. | 0.50 plausible at approved final SHA |
| AI with app data (0.25–0.50) | Grounding tests exist; actual provider response against current catalog not established. | 0 until live demonstration |
| Security (0.25–0.50) | Real disposable OTP, RLS, revocation and isolation tests; #127 adds authenticated posting. Hosted enabled-path security and approvals remain. | 0.25 branch evidence; 0.50 conditional |
| Accessibility (0.25) | Automated axe/keyboard/responsive checks and separately reported phone testing; collect exact-release manual screen-reader and contrast evidence. | 0.25 conditional |
| Publishing (0.25) | Public staging HTTPS responds and accepts WSS handshakes; deployed SHA, correct data and working released behavior require confirmation. | 0–0.25 conditional |
| Advanced libraries (0.25) | Substantive React, Playwright, Supabase and related libraries. | 0.25 plausible, instructor decision |

## Exact-head automated evidence

| Workflow | Observed result |
| --- | --- |
| [React CI](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46315473251) | 1,361 tests passed, 1 skipped; 7 additional tests passed; production build and credential audit passed; 55 browser smoke tests passed; selected mutation pilot 8/8 killed |
| [Design browser review](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46315473307) | 439 passed, 8 skipped |
| [Disposable Supabase](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46315473239) | Actual local Auth, Mailpit, PostgREST, PostgreSQL, Node, Chromium and WebSockets passed; plain and production-design builds |
| [Campus intake](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46315473270) | 30 + 19 + 20 offline tests passed; isolated publication fixture → catalog → strict Discover → AI selection guard passed; live collection jobs skipped |
| [SQL migrations](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46315473339) | Passed |
| [Review-only group SQL](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46315473275) | Passed on isolated fixture |
| [General CI](https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/46315473378) | Passed |

Coverage: statements 83.65%, branches 77.64%, functions 83.49%, lines 88.30%. The mutation result is a selected eight-mutant pilot, not a repository-wide mutation score. Do not combine test counts across runs without checking duplicate scenarios.

## What real local acceptance established

- On November 30 an independent UI investigator reports **21/21** production-design browser checkpoints passed on exact `d922e1613eff227af7642287417588f4a67f4f4c`, using their own isolated real Supabase and test-only account/Groups flags plus attendance review SQL solely in that disposable project. Coverage included mobile posting and drop-in persistence, full-fit filtering, two-browser WebSocket frames, three real OTP accounts, account plans, exact Someday link, the Groups consent lifecycle, outsider isolation, private busy editing and sign-out revocation. The temporary harness is not committed CI evidence and does not establish hosted Auth or Google OAuth.
- Actual production Post form creates one PostgreSQL row; two independent already-connected observers receive the event without navigation, including production-design build. Reconnect recovers missed events and concurrent independent posts remain distinct.
- Real issued email OTPs; independent account ownership for plans, profiles, Someday and busy times; group invite/accept/If/confirm/leave, outsider denial, concurrent revision conflict, organizer deletion and revoked/expired JWT denial.
- Actual calendar busy refresh SQL preserves minute boundaries, stable identities and atomic rollback. This is NOT a live Google OAuth test.
- Shared event editing remains held: no edit capability in shared POST result, no edit affordance on shared cards, Node and direct PostgREST updates denied, row unchanged. Local/demo editing remains available.
- Reviewed intake publication works in a disposable database; no external source was collected in this CI run, no automatic publication or update/cancellation is authorized.
- AI budget, matching and worker failure tests are automated; actual paid provider response and real-device installation are not established.

## Historical staging procedure and remaining checks

1. Obtain team authorization, Daven's exact isolated Supabase project confirmation, reviewed catalog schema/grants and public posting abuse/rollback plan. No student data. Independent PR review remains required.
2. Use the separate `render.rc121.staging.yaml` in this tooling PR, only after approval. The service branch points at PR #121; manually choose and verify the exact tested SHA above. Branch selection alone is not a pin. Keep auto-deploy and Blueprint Auto Sync off; verify no existing service will be modified. Use protected Render settings for the staging URL/publishable key and approved HTTPS origin.
3. Initial preview: one Node process, production design on, email/auth/accounts/groups/Google/feed off, no paid provider key, AI limit zero. Do not apply review-only SQL to hosted data.
4. From exact app SHA run `node app/scripts/smoke-deployment.mjs https://APPROVED-HOST --expect-shared` after installing its dependencies. From this tooling branch run `node scripts/verify-rc119-staging.mjs https://APPROVED-HOST --feed-off`. These are read-only checks, not proof of deployed revision or full feature operation.
5. Record Render deploy SHA, actual HTTPS origin, verified target DB identity, approved flags, reviewer names and observed results. Wake free service before demonstration.
6. Only after explicit authorization, test two-browser posting/broadcast, authorized live SCU feed, real Google consent/import, AI provider response, three-account groups/security and phone install/keyboard/screen-reader checks. Keep disabled features disabled until their own gates pass. Never submit test writes to an unapproved catalog.

## Remaining release decisions

- Daven: review SQL, exact staging DB, group/session/busy-refresh grants and independent-source reuse/cross-source identity.
- Sembiyan: review integrated Calendar changes and actual Google consent on authorized test account; token persistence remains a separate decision.
- Team: approve final release scope, public posting risk and independent review. Sembiyan has since approved the Calendar changes at #121 head; do not treat that scoped approval as blanket release approval.
- #117: atomic posting/retry and shared edit ownership remain review-only design. A lost response may still duplicate a public post; no guarantee is claimed.
- #120: hosting tooling only. A staging service now responds, as documented above; its current deployment configuration and precise SHA still require direct inspection. No extra-credit award is claimed.

If any enabled feature fails, return to the previously approved configuration or stop the service. Do not replace the earlier RC119 pin without explicit release authorization.
