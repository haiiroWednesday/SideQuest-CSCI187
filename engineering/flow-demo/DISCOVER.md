# Discover on a full winter calendar

Draft for [PR #311](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/311), December 28, 2026. These are local Chromium captures of the shared catalog with the designed interface enabled. The club screens use live public feeds with no student posts. The earlier captures replay the adapter output locally. The before and after pair was captured late on December 27 in Santa Clara. The game on December 28 was still tomorrow.

## Winter club events

Search for **club sports** to see the 12 home games in this capture. Type **Stanford lacrosse** and open the first of the two results. The game starts at 11 am, well after the field reservation begins at 9:30. Follow **SCU Club Sports schedule** to check for changes, or choose **Plan it** to add the game to your day. Search **AI Collaborate** to find six events including the Ethics Debate.

| Club sports · 390 px | January 24 at Bellomy | February 25 in SCDI |
| --- | --- | --- |
| ![Rugby and lacrosse games](shots/club-list-p.webp) | ![Stanford game with schedule link](shots/club-game-p.webp) | ![AI Collaborate Ethics Debate](shots/club-debate-p.webp) |

[Club sports at 1280 px](shots/club-list-d.webp) · [Source checks and exclusions](../research/WINTER_CLUBS.md)

The December 28 build returned **473 listings**. I checked search, ticket details and adding and removing a game at 320, 390 and 1280 px. The comparisons below use the earlier **464-listing** capture.

## What fits on a phone

The first ticket used to start just above the navigation bar. Now the whole game, including the time and venue, fits without scrolling. The letter is still available under **Ask SideQuest**. Direct search works locally even if the suggestion service is off.

| Before · 390 px | Proposed · 390 px |
| --- | --- |
| ![The letter occupies most of the first screen](shots/catalog-before-p.webp) | ![The complete game ticket and part of the following day are visible](shots/catalog-search-p.webp) |

## Find the second night of a concert

Open **All dates**. The small numbers count matching events on campus dates. In this capture January 6 has 14. Return to all dates, type **jazz** and open March 4. The two performances have separate IDs. This listing gives a 7 pm start without an end. The card distinguishes the two-hour estimate from a published end.

| Choose a date | Find both nights | Open March 4 |
| --- | --- | --- |
| ![January with event counts](shots/catalog-month-p.webp) | ![Jazz on March 3 and 4](shots/catalog-jazz-p.webp) | ![March 4 with venue, attribution and Plan it](shots/catalog-detail-p.webp) |

## Laptop · 1280 px

![Earlier view with the letter open](shots/catalog-before-d.webp)

![Search above a complete game ticket with the category list at left](shots/catalog-search-d.webp)

[Calendar](shots/catalog-month-d.webp) · [Both performances](shots/catalog-jazz-d.webp) · [Open ticket](shots/catalog-detail-d.webp)

## Why the number changed

At 07:40 UTC the [live contribution check](../../app/tests/sourceContribution.live.test.ts) completed with **388 official listings and 76 additional listings**. Those 76 came from Bronco Athletics (28), the Diversity and Inclusion Student Center (22), Campus Recreation (21), AI Kitchen (3), IEEE (1) and SCU Presents (1). A new read can change any of these figures.

Compared with the [earlier 482](../INTAKE_ACCEPTANCE_2026-12-28.md), the updated reader excluded 17 events tagged private by SCU and one drop-in advising listing. The 464 retained IDs had the same titles, dates, starts, ends and venues. One Google calendar description lost a generated meeting footer.

The count measures listings. [Career Center](https://events.scu.edu/career-center/event/535547-kpmg-boba-networking) and [Accounting](https://events.scu.edu/accounting/event/535653-kpmg-boba-networking) both advertise KPMG Boba & Networking at 11 am on January 21. They supply different host and room information. Both IDs remain available because a saved plan can reference either. Hiding one without carrying its identity through scheduling can make that time appear free.

## Checks and limits

- A 390 px cold view mounted 36 tickets in complete days. Search, categories and date counts covered the entire catalog. Scrolling at 320, 390 and 1280 px reached all 464 IDs once. With every row laid out, no tested title, time, byline or tag exceeded its column.
- At 320, 390, 768, 1024, 1280 and 1440 px the replay exercised date selection, search, opening March 4, planning and removing it, and clearing an empty result. The initial replay used the venue illustrations. A second pass used SCU’s public concert and lecture photos. Square photos now fit between the campus drawings, including at 320 × 568. A failed image read showed the illustration again.
- An earlier turn dropped the Mission illustration when verification finished. The ticket now keeps the same picture and heading through the check. Consecutive frames with a 950 ms delay showed the illustration staying in place. The plan button appears after confirmation. A [render test](../../app/tests/event-provenance.test.tsx) checks that the elements survive.
- At 320 × 568 the pinned action obscured part of a two-line event name. The revised layout showed the full concert name and the 105-character Carmody lecture title above the button. Shorter screens let the action scroll with the details. The full-screen picture now takes keyboard focus and Escape returns to the picture button.
- [Browser checks](../../app/e2e/discover-finder.spec.ts) use the Node API and disposable HTTP fixture with the viewer in Tokyo. They cover keyboard access to a result beyond the initial batch. Automated accessibility scans also covered the list, calendar and open ticket at 390 and 1280 px. A physical iPhone remains unverified.

The [Qlusion archive study](../research/QLUSION_SOURCES.md) explains why undated meeting rows stay outside Discover. The [Up-To and CalEvents study](../research/CAMPUS_PEERS.md) compares published data sources with the count that remains after duplicates are reconciled. No competitor data or inbox is connected to this build.
