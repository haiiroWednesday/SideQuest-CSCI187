# ER: public and personal persisted schema

The public event table is defined in [base migration](../../../supabase/migrations/20261103000000_create_events.sql), supplemented by [tags migration](../../../supabase/migrations/20261125020000_event_tags.sql) and the attend change reported in PR #173. The personal schema comes from [accounts review SQL](../../../supabase/proposals/20261124000000_accounts_personal_tables_REVIEW_ONLY.sql), exercised in disposable tests. The Nov 30 status record reports account support, but its anonymous 401 check does not independently establish that the four tables exist in the exact staging database. PR #173 verifies attend and authenticated posting policies, not posted_by. Treat posted_by as review-only until the database owner supplies evidence. Profile ID references auth.users; plans have composite user/event primary key; busy and Someday rows belong to one user; Someday's event reference is nullable. Source-only imported records may be supplied by read-only catalog decorators; foreign-key persistence for every imported ID remains an acceptance target. Group tables and Google connections are review-only for hosted deployment and excluded from this core ER.

![ER: public and personal persisted schema](../../../docs/04-Architecture/ER-Diagram.png)

[Editable three-page drawing](../../../docs/04-Architecture/Editable-Diagrams.drawio)

```mermaid
flowchart TB
  user["auth.users<br/>PK id (UUID); provider-managed identity"]
  events["public.events<br/>PK id; title, host_name, description, location; date, start, end; created_at; tags; attend*"]
  profile["profiles<br/>PK/FK id; display_name; created_at"]
  plans["my_plans<br/>PK/FK user_id + event_id; created_at"]
  busy["busy_times<br/>PK id; FK user_id; date, start, end; source; created_at"]
  ideas["someday_ideas<br/>PK id; FK user_id; nullable FK event_id; title, note, status, source, created_at"]
  user -->|"1 : 0..1"| profile
  user -->|"1 : 0..N"| plans
  events -->|"1 : 0..N"| plans
  user -->|"1 : 0..N"| busy
  user -->|"1 : 0..N"| ideas
  events -->|"0..1 : 0..N"| ideas
```
