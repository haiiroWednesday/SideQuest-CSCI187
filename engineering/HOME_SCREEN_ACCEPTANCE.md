# Home screen launch: acceptance evidence

> **Maintenance test procedure.** Browser acceptance evidence is part of [release verification](FINAL_RELEASE_VERIFICATION.md). The physical-device steps below are optional regression procedures for future changes, not additional submission deliverables.

The current production entry point declares a same-origin web app manifest and SideQuest's approved hummingbird icons, with distinct 192/512 px normal and maskable PNGs. The launch starts at Discover. The service worker supports a static offline notice, never an offline event catalog, personal schedule, group plan, or queued mutation.

## Automated checks on the current design

- `app/tests/publishing.manifest.test.ts`: manifest identity, scope, current icon dimensions, production static HTTP MIME types, security headers, ETag, and revalidation of manifest and worker.
- `app/e2e/publishing.spec.ts`: the production server and service worker in a real browser, including the offline notice.

These are acceptance tests, not a claim that they passed on any particular commit. Record the exact-head CI result.

## Optional physical-device regression procedure

| Device | Procedure | Expected |
| --- | --- | --- |
| iPhone Safari | Open the exact approved HTTPS release; Share → Add to Home Screen; launch icon | SideQuest name/icon, Discover opens, correct safe-area layout |
| Android Chrome | Open the release; choose the available install or home-screen action; launch icon | SideQuest name/icon, standalone launch where supported |
| Both | Open map, save and remove a disposable test plan, background and resume | Same behavior as browser; no duplicate plans |
| Both | Lose connectivity and reload, then restore connectivity and press Try again | Only the offline notice; no old catalog or account data, no queued writes; online recovery |
| Both | Sign in using an approved disposable test account, close and reopen | Normal tab-memory session policy; no unexpected persisted tokens |

Record tester, device/browser version, commit, authorized URL, screenshots and actual results. Installation menus depend on browser and OS. Manifest and worker tests alone do not prove installation on a real phone or earn the publishing point. Keep deployment flags and database state unchanged until release approval.
