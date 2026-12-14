# Checking selected campus emails against Discover

Use this local audit to find notices worth verifying with a publisher. It neither connects to an inbox nor publishes events. Use Python 3.10 or later with Pacific time zone data.

1. Save a fresh JSON response from the target SideQuest deployment’s GET /api/events endpoint. Check source health and the dates covered by that deployment first.
2. Save selected campus announcements as individual .eml files in a private folder outside the checkout. In Gmail, use Download message. Leave personal invitations out.
3. Run the following from the repository root, replacing the sample paths with local paths. Do not send the messages to CI.

```sh
python3 -B app/scripts/announcement_gaps.py --catalog ~/private/catalog.json ~/private/notice*.eml
```

The input number follows shell argument order, starting at 1. A missing-start means no row in that export started at the indicated Pacific minute. A same-start-review reports the number of rows sharing that minute. Check their titles and rooms yourself. Two different clubs can start at the same time. Repeated notices can refer to the same event. Do not count results as unique events.

The parser looks for a single full month, day and explicit AM or PM time in plain text, such as Monday, January 4 at 7 PM. It uses the message date to resolve December to January and limits the date to 90 days after sending. Select Pacific announcements only. Common conflicting zones, cancellations, quoted replies and deadlines prompt review. These checks cannot establish the sender, the intended audience or whether a clock refers to registration. A late reminder may refer to an event outside the export window.

HTML-only or image-only mail, unsupported layouts, files over 4 MB and ambiguous times need manual inspection. The output omits filenames, message text, recipients and URLs. Keep even the time-only report private. Look for an official source before proposing a new reader. Never use this report as an approval or as direct input to publication.

Run synthetic tests with `python3 -B app/scripts/test_announcement_gaps.py`.

For selected multi-event newsletters, run the same command with `--digest`. This separate mode examines standalone schedule lines like `Wednesday, Jan. 13 | 3:30 p.m.` or `Friday | Dec 4 | 6:15 AM`. Every card needs a weekday, a date and its own explicit AM or PM start. A line such as `Friday, Jan. 8 | 7–9 p.m.` stays out because its start lacks a meridiem.

It also recognizes a standalone line such as `Wednesday, January 20th, 11:45am-12:50pm` with both meridiems explicit, and an explicit-year date line immediately followed by a weekday and clock (for example, `January 22, 2027` followed by `Friday, 7:30 p.m.`). A blank line, unrelated text, absent year on the split date, or ambiguous start clock prevents joining. The report still records only the start and does not verify the end time or event identity.

The partial report groups identical clock results within one message. It can miss unsupported lines and cannot distinguish two events at the same time. Always check the newsletter before following up. Use the default mode for single announcements written as prose.
