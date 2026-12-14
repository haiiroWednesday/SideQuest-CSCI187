# How Qlusion populated its calendar and what SideQuest can verify

Checked December 14, 2026. These are leads for source discovery. No archived club meeting is eligible for publication.

## Where the meetings came from

The [original project](https://github.com/v3ceban/qlusion/blob/fe5f66e35adff5809ee3e14c057371405c4c56aa/README.md) directs developers to the Qlusion organization. In the public website revision examined here,

* The [setup instructions](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/README.md#L147-L157) specify a project Drive JSON file and images. The [seed script](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/prisma/seed.js) imports club meetings with category, weekday, clock text and location through Prisma. The public files do not establish how contributors gathered the original JSON.
* The [new event page](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/app/my_events/new/page.jsx) checks for administrator or club administrator roles. The [form](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/components/EventCRUD/EventForm.jsx) supports subsequent edits.
* The [page](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/app/page.jsx) queries ClubEvent. The [client](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/components/HomePage.jsx) filters by weekday and embeds a separate directory. The [calendar generator](https://github.com/qlusion/website/blob/3446935eabcb12646979ae30c64f8cd90e90e170/src/lib/calendar.js) turns stored meetings into outgoing weekly series through December 31. I found no incoming SCU or Instagram collector in this path. The deployed revision is unknown.

## What survives

The live domain returned 503 during this check. Compare the public homepage captures from [July 2025](https://web.archive.org/web/20250714041308/https://www.qlusion.com/), [October 2025](https://web.archive.org/web/20251013062505/https://www.qlusion.com/), [January 2026](https://web.archive.org/web/20260115150654/https://www.qlusion.com/) and [August 2026](https://web.archive.org/web/20260810172247/https://www.qlusion.com/). Project the embedded meeting objects onto name, location, day and time and compare sorted tuples. All four contained the same 47 rows, eight with blank venues. ACM listed Tuesday at 5:45 without a meridiem or room. Repeating it would fabricate dates.

The [embedded directory](https://airtable.com/embed/appe9g0nayQGaEwk3/shr0cCfcwDyg7lRur?viewControls=on) still worked. It linked [ACM](https://scuacm.com/) and public profiles for [African Student Association](https://instagram.com/asa_scu), [Ballet Folklorico](https://www.instagram.com/balletfolkloricodescu/) and [APSU](https://www.instagram.com/scu.apsu/). Use those links to find dated organizer notices. Keep invite links and personal information out of the catalog. Only 19 meeting names matched the 162 distinct [CSI directory](https://www.scu.edu/csi/organizations/directory/) names exactly after decoding. Aliases and subgroups require manual comparison.

## Finding announcements hidden in images

Ten fall undergraduate digests contained 388 image references with empty alternative text. Restricting the sample to large public newsletter images yielded 108 distinct URLs and 106 OCR text outputs. This was a local investigation. No inbox, OCR or registration access runs in the collector. Duplicate flyers can have different URLs, so compare image hashes before transcribing. Compare Tesseract page segmentation modes 6 and 11 and verify every clock against public text. One morning time was misread as a word.

The [QPR page](https://www.scu.edu/qpr/) directed readers to newsletters. The [November](https://www.scu.edu/email/bewell/fall-2026/november-2026/) and [December](https://www.scu.edu/email/bewell/fall-2026/december-2026/) public issues agree on four 2027 sessions. Neither supplies rooms. Anonymous registration form reads returned 401. No matching start was present in the staging export examined.

| Training | Pacific time in both issues | Flyer discrepancy |
| --- | --- | --- |
| QPR, Jan 12 | 2:30 to 4 pm | Flyer ends at 4:30 pm |
| Mental Health First Aid, Jan 29 | 9 am to 5 pm | OCR could not verify start |
| QPR, Feb 11 | 1 to 3 pm | None observed |
| QPR, Feb 24 | 9 to 10:30 am | Flyer ends at 11 am |

The reader accepts only these two issues. Review the next term before expanding the allowlist. Eight notices produce four held records with both evidence links. The two disputed ends carry an additional warning. A failed issue stays visible in the result. This does not establish completeness.

Run from the repository root with an authorized catalog export in CATALOG.

```sh
SIDEQUEST_INDEPENDENT_FEEDS='{"scu-bewell":{"approved":true}}' node app/scripts/refresh-independent-events.mjs --approved-read --output /tmp/bewell-review.json
node app/scripts/review-club-announcements.mjs --catalog "$CATALOG" --snapshot /tmp/bewell-review.json
SIDEQUEST_LIVE_INDEPENDENT_CONTRACTS=1 node --test --test-name-pattern=BeWell app/scripts/campus-intake/independentContracts.live.test.mjs
```
