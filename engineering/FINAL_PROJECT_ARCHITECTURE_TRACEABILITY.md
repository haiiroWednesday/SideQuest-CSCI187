# Final architecture traceability

The only current submission diagram source is [Editable-Diagrams.drawio](../docs/04-Architecture/Editable-Diagrams.drawio), alongside [the three PNG previews](../docs/04-Architecture/README.md). The November 20 final CRC/ER drafts and their preview files are superseded; retrieve them from [Git history](https://github.com/haiiroWednesday/SideQuest-CSCI187/tree/061f9bd55a27fbaa97ec8300018ec10c97a67bd4/engineering/diagrams) only if historical evidence is needed.

## Deployment and schema boundaries

- The base events table and tags are in automatic migrations. [PR #173](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/173) records the staged attend column, authenticated posting requirement, anonymous POST rejection, and reviewed insertion permissions. It does not establish a hosted signed-in post or posted_by column.
- Supabase Auth provides identity; the four personal-table definitions are in `supabase/proposals/20261124000000_accounts_personal_tables_REVIEW_ONLY.sql` and exercised in the disposable integration suite. Confirm their presence on the exact staging project with Daven before asserting hosted deployment.
- Groups: built, switched off, not deployed on the recorded staging configuration. Group code and review-only SQL are retained for development and security tests, but group classes and tables are not part of the submitted CRC or ER.
- [Nov 30 as-built architecture](diagrams/FINAL_AS_BUILT_PORTS_ADAPTERS.md) supplies historical ports/adapters and staging evidence; later facts are documented in PR #173 and the [release ledger](FINAL_RUBRIC_ACCEPTANCE_2026-12-02.md).

## Review gate

The current PNGs and editable source are provisional until the requested replacement drawings are supplied and checked against current code and authorized database evidence. Review actual SQL column names, keys, optionality, cardinalities and status labels, and reconcile all three PNGs with the editable source. The automated test checks the canonical editable drawing's page and edge integrity and excludes group schema claims. It is not a visual inspection, hosted database query or independent sign-off.
