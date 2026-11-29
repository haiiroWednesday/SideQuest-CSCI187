# RC121 release evidence and approval gate

Recorded November 29, 2026. Tested application commit: `d922e1613eff227af7642287417588f4a67f4f4c`. [Combined PR #121](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/121). This is a review candidate, not an approved deployment. Do not replace the separate RC119 pin automatically.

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

- Actual production Post form creates one PostgreSQL row; two independent already-connected observers receive the event without navigation, including production-design build. Reconnect recovers missed events and concurrent independent posts remain distinct.
- Real issued email OTPs; independent account ownership for plans, profiles, Someday and busy times; group invite/accept/If/confirm/leave, outsider denial, concurrent revision conflict, organizer deletion and revoked/expired JWT denial.
- Actual calendar busy refresh SQL preserves minute boundaries, stable identities and atomic rollback. This is NOT a live Google OAuth test.
- Shared event editing remains held: no edit capability in shared POST result, no edit affordance on shared cards, Node and direct PostgREST updates denied, row unchanged. Local/demo editing remains available.
- Reviewed intake publication works in a disposable database; no external source was collected in this CI run, no automatic publication or update/cancellation is authorized.
- AI budget, matching and worker failure tests are automated; actual paid provider response and real-device installation are not established.

## Approved deployment procedure (not executed)

1. Obtain team authorization, Daven's exact isolated Supabase project confirmation, reviewed catalog schema/grants and public posting abuse/rollback plan. No student data. Independent PR review remains required.
2. Use the separate `render.rc121.staging.yaml` in this tooling PR, only after approval. The service branch points at PR #121; manually choose and verify the exact tested SHA above. Branch selection alone is not a pin. Keep auto-deploy and Blueprint Auto Sync off; verify no existing service will be modified. Use protected Render settings for the staging URL/publishable key and approved HTTPS origin.
3. Initial preview: one Node process, production design on, email/auth/accounts/groups/Google/feed off, no paid provider key, AI limit zero. Do not apply review-only SQL to hosted data.
4. From exact app SHA run `node app/scripts/smoke-deployment.mjs https://APPROVED-HOST --expect-shared` after installing its dependencies. From this tooling branch run `node scripts/verify-rc119-staging.mjs https://APPROVED-HOST --feed-off`. These are read-only checks, not proof of deployed revision or full feature operation.
5. Record Render deploy SHA, actual HTTPS origin, verified target DB identity, approved flags, reviewer names and observed results. Wake free service before demonstration.
6. Only after explicit authorization, test two-browser posting/broadcast, authorized live SCU feed, real Google consent/import, AI provider response, three-account groups/security and phone install/keyboard/screen-reader checks. Keep disabled features disabled until their own gates pass. Never submit test writes to an unapproved catalog.

## Remaining release decisions

- Daven: review SQL, exact staging DB, group/session/busy-refresh grants and independent-source reuse/cross-source identity.
- Sembiyan: review integrated Calendar changes and actual Google consent on authorized test account; token persistence remains a separate decision.
- Team: approve staging, public posting risk, final release and independent review. No review approval was recorded on #121 at the time of this evidence check.
- #117: atomic posting/retry and shared edit ownership remain review-only design. A lost response may still duplicate a public post; no guarantee is claimed.
- #120: hosting tooling only; no service has been provisioned. No publishing or extra-credit award is claimed.

If any enabled feature fails, return to the previously approved configuration or stop the service. Do not replace the earlier RC119 pin without explicit release authorization.
