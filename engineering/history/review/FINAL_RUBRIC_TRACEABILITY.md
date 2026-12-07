> **Review snapshot from unmerged PR #210.** The proposed scheduling oracle and rubric traceability changes are not claimed to be in master. Point allocations are reproduced from the draft, not independently verified here.

# Final grading evidence: scope and gaps

The final project has 35 core points. The November lecture-based manifest is historical guidance. The final rubric traceability test checks named cases and assertion syntax; the unit, browser and SQL suites execute behavior. Neither provides an automatic grade.

| Final criterion | Points | Evidence | Outstanding review |
| --- | ---: | --- | --- |
| Feature completeness and depth | 7.5 | REQUIREMENTS.md, proposal/interviews, R1–R9 cases | Interview needs, disabled features, cross-device limits |
| Correctness | 5 | Regression, browser and SQL tests | Live operation and failure recovery |
| UX design | 4 | Accessibility/layout tests, usability findings | Mobile, desktop, destructive actions and screen reader |
| Unit tests | 4.5 | Named cases, coverage, scheduling oracle | Every user-facing action and boundary/invalid/failure behavior |
| Usability testing | 2.5 | Study notes, PDF, consent sheets | Original individual notes and signatures |
| Architecture | 2.5 | Final diagrams, architecture boundary tests | Actual responsibility and dependency review |
| Clean code and documentation | 3 | README, specifications, code-quality tests | Independent setup and human review |
| Requirements and specification | 2 | REQUIREMENTS.md, SPECIFICATIONS.md | Agreement with implementation |
| CRC and ER diagrams | 2 | Final diagrams and editable file | Verify against release and deployed schema |
| Git use | 1 | Branches, commits, reviews, CI | Independent review history |
| Demo video, proposal, interview summary | 1 | README links | Inspect submission materials |

This inventory is a partial baseline. It does not establish comprehensive action-level coverage of posting edit/delete and authorization, all filters, signed-in busy-time write failures, route correctness, live AI or every accessibility/install action. R5/R6 are disabled and event reports await SQL. Do not treat fixture coverage as live evidence. Record remaining gaps against the release SHA. An AST scan confirms assertion syntax, not assertion quality, execution or test success.
