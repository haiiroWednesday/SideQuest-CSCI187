# SideQuest: Usability Testing

[Shared usability notes (Google Drive)](https://docs.google.com/document/d/1C-J3AY_VkKulx8Jr3m6lA3LfnVPXrBKy/edit) · [Daven's notes (Google Drive)](https://docs.google.com/document/d/167pgfsMeVXScGq057QoHNKUhITFW1KIe/edit) · [Final combined study and signed forms](SideQuest-Usability-Study.pdf)

Five SCU students outside the team tested SideQuest in moderated think-aloud sessions of 10 to 15 minutes. Each student was tested alone, with two team members interviewing. We gave goals to reach, never buttons to press, and asked only neutral follow-up questions.

**Required tests and supplementary sessions.** The assignment asks for two usability tests, run in pairs, where every team member interviews at least once and no one leads more than one. Our two required tests are **P01 (Sara)**, led by Devonny Grajeda with Cynthia Jiao, and **P02 (Ian)**, led by Sembiyan Arunkumar with Daven Baloca. Together they meet every interviewer rule. After them we ran three **supplementary sessions** for more evidence: P03 (Andrei), led by Daven Baloca, and P04 (Cathryn) and P05 (Mark), both led by Cynthia Jiao, which tested every task on a phone as well as a laptop. The findings below draw on all five sessions, and each one names the sessions behind it.

## Summary

All five students found an event and saved it to My Schedule on their own, and planning was the clearest part of the app. Ian said the way of adding events "makes sense," Andrei said "Everything was easy to navigate," and Sara called SideQuest "really good as an everyday planner." Cathryn said it took a little while to learn where everything was, and that once she got it, she loved it. Mark found it pretty easy and intuitive. The biggest lesson came from watching how differently they searched. Cathryn scanned the cards by eye and never touched the filters or Ask SideQuest. She skipped the yellow Ask strip because she doesn't like reading, and suggested turning it into a character speaking from a chat bubble. Mark searched only by typing into Ask SideQuest. Sara and Andrei went straight to the categories, while Ian never noticed them or that the card colours matched them. So Discover has to work for a student who never reads a label, one who only types and one who browses by category. Busy time was the weakest feature. Andrei added busy time by accident when he clicked blank space in his schedule. Cathryn and Mark each dragged a busy block and asked, "wait, how do I delete this," and both hesitated before scrolling down to find where to type times. Ian wasn't sure his times had saved. Getting from a saved plan to its building was the other weak spot. Sara went back to Discover to reach the map, Ian opened the wrong building, Andrei had to scan the map before he could pick a starting point for his route, and building names ("SCDI", "Mission" and "Mission Church") confused Sara and Ian. From these sessions we learned that finding and planning events works, and that busy time, the path to a building and Discover's search all need to be simpler.

## Questions we asked

**Sara, Ian and Andrei** got the team's shared tasks:

1. "You have some free time this week and want to attend a creative or relaxing activity on campus. Find an event that interests you and tell me when and where it takes place."
2. "You decide you would like to attend the event you just found. You want to remember it and be able to find it again later. Show me what you would do."
3. "You're planning to attend the event you saved earlier, but you're unfamiliar with where it's being held. Use SideQuest to figure out where you need to go."
4. Sara: "You're planning to attend an event at SCDI on campus, but you've never been there before. Use SideQuest to figure out where it is and how you would get there." Ian and Andrei: "Try to add times you aren't free to the calendar today."

**Cathryn and Mark** got scenarios with exact free times, on both a laptop and a phone:

1. "You have class from 10 to 12 and a lab from 2 to 4, and you'll be hungry in between. Find an event you can go to and eat, and find where it is on the map."
2. "Your roommate texted that they want to watch a game or play something this week. You're free after 5 on Tuesday and Wednesday. Find a sports event that fits, and find it on the map."
3. "You planned the open ceramics studio on Wednesday from 6 to 8 and the women's basketball game from 7 to 9 the same night, so they overlap. Use SideQuest to decide which one to go to."

**After the tasks**, students were asked what felt most straightforward, when they were unsure what to do next, what happened that they did not expect, and what they would change.

## Findings

Sessions are named by ID: P01 and P02 are the required tests, P03 to P05 are supplementary.

1. **Finding and planning an event is easy (all five: P01–P05).** Every student found an event and saved it on their own. Keep the Plan it flow as it is.
2. **Students search in three different ways (all five: P01–P05).** Cathryn looked only by eye, Mark only typed into Ask SideQuest, and Sara and Andrei used the categories. Ian missed the categories and found Discover long with every day listed. Make the categories easier to see, show fewer days at first, and make Ask SideQuest inviting to someone who doesn't read (Cathryn's chat-bubble character).
3. **Busy time is easy to add by mistake and hard to remove (all four who tried it: P02, P03, P04, P05).** Andrei added it with a misclick. Cathryn and Mark couldn't see how to delete a dragged block and hesitated before scrolling down to find typed times. Ian wasn't sure it saved. Put a remove button on each block, bring typed times up without pushing the week down, and confirm when busy time is saved.
4. **Getting from a plan to its building takes too many steps (P01 Sara, P02 Ian, P03 Andrei).** Sara backtracked through Discover, Ian opened the wrong building, and Andrei had to scan the map to choose a starting point. My Schedule now links each plan to its building. Next: offer a starting point instead of making students find one.
5. **Each building needs one name (P01 Sara, P02 Ian).** Sara needed help with "SCDI," and Ian saw "Mission" and "Mission Church" for the same place.
6. **Some labels mislead (P02 Ian; P01 Sara on clashes).** "See what fits" sounded vague as the way back to the main page, the Ask box looked like a form to tab through, and "night" for 12 am to 7 am felt wrong. Ian also expected a clash warning when he chose an event, while Sara liked being allowed to keep a clashing plan. Warn at Plan it, and still let students keep both.
7. **Drop-in matters (P05 Mark, supplementary).** Mark noticed that for a drop-in event like coffee and donuts, a student can come for the food and leave. Keep marking drop-in events clearly, since their fit rule differs from events you must attend in full.
8. **Detail is welcome on cards and too big on the map (P04 Cathryn, P01 Sara).** Cathryn liked how much useful information each card gives. Sara found the map's pop-ups and tickets too large.

## What we changed after testing

Every change below was made after the usability sessions and is on the live site. The pull request numbers are on GitHub.

| Finding | What we changed | Implementation evidence |
| --- | --- | --- |
| 3. Busy time is hard to remove (P03, P04, P05) | Every busy block on the week shows its time and a **×** when you point at it or tap it, and removing it offers **Undo** (Cmd+Z works too). On a phone, **Edit busy times** also opens from the top of the week, so typed times no longer sit below the fold. | [#176](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/176), [#177](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/177) |
| 3. Unsure busy time saved (P02) | Signed out, busy time is now kept in the browser and survives a reload. Before, it lasted only for the visit. | [#201](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/201) |
| 3. Busy time from a calendar | Times brought in from Google Calendar can be moved or removed in SideQuest, for a week when a class is cancelled. Google Calendar itself is never changed. | [#177](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/177) |
| 4. Plan to building takes too many steps (P01, P02, P03) | A plan tapped in My Schedule opens the same card as in Discover, with the place and **Walk there**, which opens the campus map at that building. | [#225](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/225) |
| 2. Some students only type (P05) | Ask SideQuest also searches by plain words, so typing always finds events even when the AI is off or doesn't answer. | [#191](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/191) |
| 6. Keeping clashing plans (P01, P02) | The clash sheet offers each way through an evening: **Keep this one** for an overlap, or **Keep this line** for plans that run back to back. Both plans can still stay. | [#177](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/177), [#187](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/187) |
| 7. Drop-ins (P05) | A drop-in event only counts as a clash when it can't get 20 free minutes, and My Schedule says when to stop by ("Drop in 10–11am"). | [#187](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/187), [#212](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/212) |
| Team observation: no reminder after "Not now" | "When are you busy?" now comes back whenever the week has no busy time, signed in or not. | [#223](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/223), [#225](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/225) |
| 3. Busy time added by mistake (P03) | A tap on empty space no longer adds an hour of busy time. Busy time needs a deliberate drag, and small jitter is ignored. | [#218](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/218) |
| 4 and 5. Finding the building (P01, P02) | Map search puts exact names and short names first, so "Mission" finds Mission Church and "SCDI" finds its building before partial matches. | [#219](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/219) |
| 6. Labels that mislead (P02) | "See what fits" on an empty day is now **Browse events** and keeps the chosen date. The early hours are shown as "midnight to 7am" instead of "night". | [#233](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/233) |
| 6. Clash warning at Plan it (P02) | The overlap warning stays when several events are planned at once, even when the last one fits. | [#234](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/234) |
| 7. Drop-ins (P05) | Large groups of drop-in plans keep the 20-minute rule without slowing the page or showing false clashes. | [#235](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/235) |

**Not changed yet.** Finding 8 is still open: the map's pop-ups are the same size. From finding 5, search now finds the right building, but buildings still appear under more than one name ("SCDI" and its full name). From finding 2, the categories are no more visible than before, Discover still lists every day, and Ask SideQuest has no character.

## Checking the changes

Every change in the table above is merged and deployed. The live deployment was checked at commit `a29c1ab`, which includes those changes. Each affected task also has an automated test that runs on every pull request:

| Task from the sessions | Test |
| --- | --- |
| Remove a busy block and undo it (finding 3) | `e2e-demo/busy-remove.spec.ts` |
| Busy time kept after a reload, signed out (finding 3) | `tests/deviceBusy.test.ts` (unit test) |
| A tap on empty space adds nothing (finding 3) | `e2e-demo/free-time.spec.ts`, `e2e-demo/busy-remove.spec.ts` |
| From a plan in My Schedule to its building on the map (finding 4) | `e2e-demo/schedule-cases.spec.ts`, `e2e-demo/walk-and-day.spec.ts` |
| Search "Mission" and "SCDI" on the map (finding 5) | `e2e-demo/map-place-search.spec.ts` |
| Type plain words into Ask SideQuest with the AI off (finding 2) | `e2e/ask-letter.spec.ts`, `e2e/ai-discovery.spec.ts` |
| Keep one of two clashing plans, or keep a line of them (finding 6) | `e2e-demo/clash.spec.ts`, `e2e-demo/clash-dropin-lines.spec.ts` |
| Drop-in timing (finding 7) | `e2e-demo/drop-in.spec.ts` |

**Follow-up feedback (reported by Cynthia).** Participants revisited the updated site and responded very positively. They especially liked being able to remove busy blocks after dragging them and using the category filters on the side to narrow the event list. This feedback addresses two earlier sources of friction: removing unwanted busy time and finding relevant events. The automated tests also verify the changed behavior. The follow-up feedback is qualitative; we did not record separate task timings or participant-level results for this follow-up in the original session notes.

## Notes from each session

Each moderator's notes, as written during the session, are in [usability-notes](usability-notes/README.md). The notes below combine them.

### Required usability tests

**P01, Sara Kinney.** Interviewers: Devonny (moderator) and Cynthia Jiao. MacBook.

- Browsed the tickets, chose more than one category, liked the day labels and colour coding, and found the opened event gave more detail than she expected.
- Pressed Plan It, saw the confirmation and found the plan in My Schedule. Called planning straightforward and liked seeing her times.
- To find the venue, opened her plan in My Schedule and looked for directions. Found none, went back to Discover, opened another listing for the same place and reached the map that way.
- Searched the map for "SCDI" and needed the moderator to tell her the full building name. Found some map pop-ups and tickets too large.
- Liked the clash information and being able to keep an overlapping plan. Found Post an Event less obvious.
- "This would be really good as an everyday planner."

**P02, Ian T.** Interviewers: Sembiyan Arunkumar (moderator) and Daven Baloca. Laptop.

- Scrolled the list, opened an event and planned it. Did not use the categories or Ask SideQuest, and didn't notice that colours matched categories.
- Found "See what fits" vague, thought the Ask box looked like a form to tab through, and felt "night" for 12 am to 7 am was misleading. Found Discover long with every day listed.
- Found the plan in My Schedule straight away and said adding events "makes sense."
- To find the venue, opened Mission Church on the map assuming the event was there and missed the event's own marker. Noticed "Mission" and "Mission Church" used for one place. Found the map intuitive and liked tapping a building to see its events.
- Added busy time with the typed rows, not by dragging. Wasn't sure it would save, and expected a clash warning when choosing an event.

### Supplementary sessions

Run after the two required tests, for more evidence. P04 and P05 tested every task on a phone as well as a laptop.

**P03, Andrei.** Interviewers: Daven Baloca (moderator) and Sembiyan Arunkumar. Laptop.

- Scrolled a little, chose Arts and Performance, opened the coffee and donuts ticket and read the time and place right away.
- Pressed Plan it, then See my schedule, and saw the event at its time. Clicked blank space in the schedule and added busy time by accident, then found how to remove it.
- Read the venue under the event title, went to the Map, used the search box at the top left, then tried a walking route. Had to scan the map before picking a starting point, then saw the route line.
- Found finding an event easiest, was never unsure ("Everything was easy to navigate"), and would change nothing. The accidental busy time was his one surprise.

**P04, Cathryn Lam.** Interviewers: Cynthia Jiao (moderator) and Devonny. Every task on a laptop and a phone.

- Found events by looking over the cards. Never used the categories or Ask SideQuest, and skipped the yellow Ask strip because she doesn't like reading much.
- Suggested making Ask SideQuest more fun as a character speaking from a chat bubble.
- Liked how much useful information each card gives.
- After dragging a busy block: "wait, how do I delete this." Hesitated before scrolling down to find where to type times.
- Said it took a little while to learn where everything is, and once she got it, she loved it.

**P05, Mark Fridkin.** Interviewers: Cynthia Jiao (moderator) and Devonny. Every task on a laptop and a phone.

- Searched only by typing into Ask SideQuest.
- About the coffee and donuts event, pointed out that a drop-in event lets a student come for the food and leave, without staying the whole time.
- After dragging a busy block: "wait, how do I delete this." Hesitated before scrolling down to find where to type times.
- Found SideQuest pretty easy and intuitive.

## Team observations (Cynthia, from walking through the live site)

These come from a team member, so they are kept apart from the student findings.

- Discover felt like too much on one screen. Ian's comment during usability testing confirmed that concern.
- SideQuest should keep students inside its own screens rather than sending them to outside maps. Sara's detour back through Discover shows why.
- After "Not now," the busy-time pop-up never comes back, so a student who skips it gets no reminder.
- "Connect Google" in the pop-up opened My Schedule without the Google panel, and signing in landed on My Schedule. Both were fixed.
- Nothing stopped a student from posting a made-up event, and the team can't screen posts as SideQuest grows. A report-and-hide workflow was implemented and tested in code, but is disabled on the deployed app until the reviewed SQL is applied and the server flag is enabled.

## Names and signatures

| Session | Type | Participant | Interviewers (lead first) | Signed sheet in the study PDF |
| --- | --- | --- | --- | --- |
| P01 | Required | Sara Kinney | Devonny Grajeda, Cynthia Jiao | [page 15](SideQuest-Usability-Study.pdf#page=15) |
| P02 | Required | Ian T. | Sembiyan Arunkumar, Daven Baloca | [page 16](SideQuest-Usability-Study.pdf#page=16) |
| P03 | Supplementary | Andrei | Daven Baloca, Sembiyan Arunkumar | [page 17](SideQuest-Usability-Study.pdf#page=17) |
| P04 | Supplementary | Cathryn Lam | Cynthia Jiao, Devonny Grajeda | [page 18](SideQuest-Usability-Study.pdf#page=18) |
| P05 | Supplementary | Mark Fridkin | Cynthia Jiao, Devonny Grajeda | [page 19](SideQuest-Usability-Study.pdf#page=19) |