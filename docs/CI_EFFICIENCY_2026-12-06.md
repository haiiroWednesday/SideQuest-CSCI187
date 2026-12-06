# CI efficiency change (2026-12-06)

## Baseline
PR #258, commit a154048524f29478f2d8e8b491f0c3bd439b8830: SQL job 23s; React job 245s (unit/integration coverage 55s); disposable Supabase 411s; design-review job still running at inspection. Links: https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47711031265 and https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47711031242 and https://github.com/haiiroWednesday/SideQuest-CSCI187/actions/runs/47711031336.

## Change
- Run the unchanged demo Playwright command with complementary shards 1/2 and 2/2, on separate GitHub-hosted runners with separate Vite servers. Both shards run to completion even when the other fails. Evidence artifacts use distinct names.
- Preserve the original design-review aggregate check name and require matrix success. All existing tests, retry behavior, workflow triggers, timeouts on the actual suites, and branch permissions remain unchanged.
- Cancel superseded same-event/same-ref runs in React, design-review and SQL workflows. Default-branch pushes and manual dispatches use unique groups, preserving their evidence. PR and push jobs are intentionally separate: PRs test the merge ref, whereas branch pushes test the branch commit. No changes to existing Supabase integration concurrency or campus intake.
- Leave production Chromium serialization intact: shared catalog tests reset a process-wide fixture, so parallelizing workers inside that suite risks data races.
- Browser and npm cache changes deferred: installation costs measured only 20–39s and 4s respectively in these runs. Playwright OS dependencies still need installation. Avoid introducing a cache action or extra cache overhead before measuring.

## Acceptance and limitations
Compare the two shard job durations and aggregate result against the baseline using Actions jobs. Inspect both shard evidence artifacts and verify the two shards collectively execute the same Playwright cases as an unsharded run. A shard failure must fail the aggregate check; no merge/deploy or branch-protection edits are authorized by this PR. Actual speedup depends on available runners and spec balance. Branch protection API was inaccessible to the connector; preserving the existing check name reduces compatibility risk, but a maintainer should verify required check settings. No tests have been deleted or skipped.
