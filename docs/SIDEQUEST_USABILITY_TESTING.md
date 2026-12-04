# SideQuest — Usability Testing

**Test date:** December 1, 2026  
**Session:** P01 - Sara Kinney (one student participant)  
**Moderator/observer:** Devonny  
**Device:** MacBook  
**Status:** Individual session documented.

## Purpose and method

This formative usability session evaluated whether a student could discover campus events, save plans, and locate campus venues using SideQuest. The participant was given realistic scenarios rather than click-by-click instructions and was observed while completing the tasks. Brief neutral follow-up questions gathered feedback about what felt straightforward, what was unexpected, and what could be improved.

**Study limitation:** These findings reflect **one participant**, not all users. An additional building-search task was introduced during the session. The observer clarified the expanded name of a building after the participant searched for its acronym; that step was assisted and should not be counted as fully independent.

## Task prompts

1. **Find a campus event:** “You have some free time this week and want to attend a creative or relaxing activity on campus. Find an event that interests you and tell me when and where it takes place.”
2. **Keep a personal plan:** “You decide you would like to attend the event you just found. You want to remember it and be able to find it again later. Show me what you would do.”
3. **Find the venue:** The participant was asked to identify the location of an event using SideQuest. The working task sheet included more than one version of this prompt; see the original moderator notes for the exact phrasing used in the session.
4. **Additional map task:** “You're planning to attend an event at SCDI on campus, but you've never been there before. Use SideQuest to figure out where it is and how you would get there.”

**Optional tasks not recorded as attempted:** Finding an event within a specified free-time window; preparing an event listing. Do not mark these as completed without additional evidence.

### Post-test prompts

- “Which part felt most straightforward?”
- “When were you unsure what to do next?”
- “What happened that you did not expect?”
- “What would you change?”

## Individual observation notes — P01

| Task | Recorded outcome | Observations |
| --- | --- | --- |
| 1. Find a campus event | Completed independently | Participant scrolled event tickets, considered event categories, noticed that she could select more than one category, and used **Plan It**. She liked the date/day labeling and color coding. Opening event details showed more information than she expected. |
| 2. Keep a personal plan | Completed independently | Participant used **Plan It**, saw confirmation that an event had been added, and located it in **My Schedule**. She described the planning action as straightforward and appreciated the times shown in her schedule. |
| 3. Find a venue from a planned event | Completed independently, but with backtracking | Participant checked **My Schedule** and expanded detail information. She expected an easier way to get directions from her saved event. Instead, she returned to Discover, found another Bucky's Closet listing, and reached the map through that event. |
| Additional map search: SCDI | Partially assisted | Participant searched for **SCDI**, while the map showed the expanded building name. The moderator clarified that the expanded name referred to SCDI. Participant was able to explore the map, view event markers, and examine movement between locations. She found some map popups and event tickets too large. |

### Other feedback recorded

- The participant appreciated schedule conflict information, including the option to keep a plan that overlaps with another.
- She liked seeing available time and felt that the schedule could function as an everyday planner.
- She found **Post an Event** less obvious, though the notes do not establish a completed event-posting task.
- **Direct participant quote:** “This would be really good as an everyday planner.”

## Processed findings

**1. Event discovery and saving were understandable in this session.** The participant found an event, used **Plan It**, and retrieved saved plans without assistance. Category controls, color-coded dates, event details, and schedule feedback appeared helpful.

**2. Moving from a saved event to its map location introduced friction.** The participant expected directions from **My Schedule**, but instead returned to **Discover** to access the map through a different listing. A direct map or directions link from saved-event details is a potential improvement.

**3. Campus wayfinding would benefit from more flexible search and compact overlays.** Searching **SCDI** did not immediately lead the participant to the expanded building name without observer clarification. The participant also reported that some map overlays and event cards occupied too much space. Building-acronym aliases and smaller overlays are candidates for further testing.

## Summary paragraph

In one formative usability test, a student independently discovered campus events, planned attendance, and located saved plans in SideQuest. She described **Plan It** as straightforward and responded positively to categories, color-coded dates, event details, and schedule-conflict information. The clearest friction occurred when she tried to find directions to a saved event: she expected a link from **My Schedule** but returned to **Discover** and accessed the map from another listing. In an additional map task, the student searched using the acronym **SCDI** and needed clarification to recognize the expanded building name. These observations suggest that discovery and personal planning were usable for this participant, while links between saved events and maps, building-name search, and map overlay size warrant refinement. No design changes are claimed as completed based on this test.

## Recommended next steps

1. Consider adding a direct **View on map / Directions** action from a saved event in **My Schedule**.
2. Consider supporting campus-building acronyms (such as **SCDI**) as map search aliases.
3. Evaluate smaller or dismissible map/event overlays with additional students.
4. Compare these observations with the other team session before writing group-level conclusions.

## Changes made after this session

Code changes only. No participant has retried these tasks yet, so they are not usability results.

| Finding | Change | Where |
| --- | --- | --- |
| 2. No direct way from a saved event to its place | Each plan in My Schedule now links to its building on the SideQuest map ("Find it on the SideQuest map"), and the opened ticket's Walk there draws a route. | `app/src/view/ScheduleTrailView.tsx`, `app/src/view/EventDetailContent.tsx`, merged by Dec 2 (#178) |
| 3. Acronym search (SCDI) | The campus place list treats "SCDI" as Sobrato Campus for Discovery and Innovation, so Post's building picker and map links find it by either name. | `app/src/model/campusWalkTable.ts` (generated from `app/public/map/data.json`) |
| 3. Map pop-ups and tickets too large | Not changed yet. | |

**Still to do:** run tasks 3 and 4 again with a new participant to see whether these changes help.

## Team completion checklist — required before final submission

- [ ] Add the other usability session's **individual notes**, with actual participant observations.
- [ ] Write a **combined team summary** using evidence from both sessions, without inventing agreement between participants.


