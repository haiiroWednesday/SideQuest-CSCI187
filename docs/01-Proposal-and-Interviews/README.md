# SideQuest: proposal and interview summary

[Group 3 Google Drive](https://drive.google.com/drive/folders/17dTWERqc3KiuEJ4OYkBSunCA0g1j4X4o)

**Proposal:** [SideQuest proposal (Google Doc)](https://docs.google.com/document/d/1sz24aVNedVlzwqg5Iamuo0IYeSwjN80AHVI0s3glTpg/edit)

**Interviews (P1):** [questions and both interviewers' notes (Google Doc)](https://docs.google.com/document/d/1NRX14JTG78lvDj_AUFRzaricBm-QR4vECJiLfvXGu1M/edit). What we drew from them: [personas, scenarios and user requirements (Google Doc)](https://docs.google.com/document/d/13OOI6XF8nOiJcPj4t3Jdfxqid2EOuCfh78p7x7cYOGE/edit).

| Interview | Interviewee | Primary interviewer | Secondary interviewer |
| --- | --- | --- | --- |
| 1 | Kaayva Jewthwa | Devonny Grajeda | Cynthia Jiao |
| 2 | Shreyas Sivapuram | Sembiyan Arunkumar | Daven Baloca |

## What we learned

- **Friends' time was the hardest part for both.** Interview 1 named working around friends' schedules as the biggest obstacle. Interview 2 said lining up schedules is the hardest part, and that plans often fall through because friends have work or club commitments that are not on any calendar.
- **Outings are short and local.** Interview 1 goes out with two or three people, a different group each time, for two to three hours, and travels 30 minutes to an hour at most. Interview 2 rules out places that public transport or a 15 to 20 minute drive cannot reach.
- **Finding and agreeing are split across apps.** Interview 1 searches with Google and its AI answers, then sends the place and time over Instagram, Discord or Snapchat, and called deciding "a long process". Interview 2 hears about events by word of mouth, local Instagram accounts, flyers and Luma, and shares screenshots.
- **Ideas get lost.** Neither keeps a list. Interview 1 forgets places until after the plans are made. Interview 2's group remembers an idea only when someone brings it up again.
- **When a plan breaks, they move it or shrink it.** Interview 1 finds another place or reschedules when a place is closed. Interview 2's group pushes a plan back a week or swaps in something smaller, such as dinner a five-minute walk from campus. Registration closing and clashes with her own schedule make her miss events.

## How this shaped SideQuest

Interview 1 became our primary persona, Jordan: a short free window and one bounded activity. Interview 2 became Maya, who needs her friends' real availability. The final release answers Jordan's question on campus: which events fit the time I have, and how do I get there. Group planning for Maya was built and then switched off for the final release. [REQUIREMENTS.md](../../REQUIREMENTS.md#from-the-interviews-to-these-requirements) maps each P1 requirement area to what shipped.

## Evolution of project scope

Our original P0 proposal described a weekend activity finder for college students, including suggestions based on time and weather, coordination with friends, and saving or rating activities. The interviews identified short free periods, fragmented event information and conflicting schedules as practical barriers. We narrowed the geographical scope to SCU and expanded the implementation of the individual student's workflow.

| Original proposal | Final release |
| --- | --- |
| Find available weekend activities | Campus event discovery throughout the week, with automated intake from official and independent campus sources and student posts (R1–R2). |
| Recommend activities that suit a student's available time | Schedule-aware filtering, distinct set-time and drop-in rules, Google Calendar busy-time import and plain-language AI assistance (R3, R8). Weather filtering was not built. |
| Coordinate activities with friends | Group planning was built and tested, then disabled for release; shared availability and group commitments are outside the live scope (R6). |
| Save and rate activities | My Schedule supports persistent future plans, busy time and conflict handling (R4). Undated Someday ideas were built and disabled; past-activity ratings were not built (R5). |

The final release also introduces campus walking routes (R7), verified SCU email sign-in, owner-only event editing and deletion, real-time catalog updates, and automated browser and database tests (R1, R2, R9). This increases the technical ambition of the individual planning workflow, while leaving some original social and discovery goals unmet. The [final requirements](../../REQUIREMENTS.md) distinguish enabled features, disabled implementations and deferred work; the [technical specifications](../../SPECIFICATIONS.md) describe the resulting system. The [demo video](../06-Demo-Video/SideQuest-demo-video.mp4) and [architecture documentation](../04-Architecture/README.md) provide implementation evidence.
