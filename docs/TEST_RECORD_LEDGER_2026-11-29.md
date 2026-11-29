# Test records created in the shared Supabase project (dhqfxkybsbrmxsbifnaq) — Nov 29, 2026

Every record below was created by Claude through the real SideQuest UI on Cyn's localhost
(server on her Mac, same database as production). Title prefix: `[TEST Claude 11-29]`.

| # | Time (PT) | Table | id | What | Created through | Cleanup |
|---|---|---|---|---|---|---|
| 1 | 10:47 | public.events | 0ceb884e-949b-4756-a1dd-69cabab35b0c | "[TEST Claude 11-29] Sketch walk", SideQuest test (Claude), Benson Center, Nov 29 11:15–12:15 | localhost Post form, POST /api/events 201 | deleted 10:55 (SQL by exact id; verified 0 left, Cyn's 3 events untouched) |
| 2 | 10:49 | public.events | cf6cc34b-1860-4cd6-b5c8-a5852937f530 | "[TEST Claude 11-29] Zine table", SideQuest test (Claude), Learning Commons, Nov 29 11:30–12:30 | localhost Post form, POST /api/events 201 | deleted 10:55 (SQL by exact id; verified 0 left, Cyn's 3 events untouched) |

Also on this device only (not in the database): `sidequest.planned-event-ids.v1` in Chrome localStorage for localhost:3000 got the Zine table id and was emptied again through the UI ("Remove … from plans").
Side effects in the Supabase dashboard: two private "Untitled query" SQL snippets in Cyn's SQL editor (read-only reports and the cleanup delete).
