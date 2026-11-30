-- REVIEW TEST ONLY. Run as owner on a disposable database after the intake
-- writer and review-only personal/group schemas have been applied.
-- Every row in this test is rolled back. No source records are published live.
begin;
do $$
declare
  actor uuid := gen_random_uuid();
  first_id uuid;
  second_id uuid;
  repeated_id uuid;
  group_id uuid;
  day date := (now() at time zone 'America/Los_Angeles')::date + 7;
begin
  insert into auth.users(id, email, email_confirmed_at)
    values (actor, 'sq-intake-reference-' || actor::text || '@scu.edu', now());
  first_id := sidequest_intake.publish_reviewed_occurrence(
    'fixture-campus', 'reference-occurrence', 'https://example.invalid/events/one', now(),
    'Same fixture title', 'Test club', 'Evidence', 'Library', day, '14:00', '15:00');
  insert into public.my_plans(user_id, event_id) values(actor, first_id);
  insert into public.group_plans(event_id, organizer_id) values(first_id, actor) returning id into group_id;
  repeated_id := sidequest_intake.publish_reviewed_occurrence(
    'fixture-campus', 'reference-occurrence', 'https://example.invalid/events/one', now(),
    'Same fixture title', 'Test club', 'Evidence', 'Library', day, '14:00', '15:00');
  if repeated_id is distinct from first_id then raise exception 'Repeated publication changed ID'; end if;

  -- A reschedule is held for review rather than silently rewriting consent.
  begin
    perform sidequest_intake.publish_reviewed_occurrence(
      'fixture-campus', 'reference-occurrence', 'https://example.invalid/events/one', now(),
      'Same fixture title', 'Test club', 'Evidence', 'Library', day, '15:30', '16:30');
    raise exception 'Reschedule was unexpectedly applied';
  exception when invalid_parameter_value then null; end;
  if not exists (select 1 from public.events where id = first_id and start_time = '14:00' and end_time = '15:00')
    or not exists (select 1 from public.my_plans where user_id = actor and event_id = first_id)
    or not exists (select 1 from public.group_plans where id = group_id and event_id = first_id and revision = 0)
  then raise exception 'Rejected reschedule changed event or references'; end if;

  -- A second source reporting the same possible occurrence is held, not guessed.
  begin
    perform sidequest_intake.publish_reviewed_occurrence(
      'fixture-other', 'source-two', 'https://example.invalid/events/two', now(),
      'Same fixture title', 'Test club', 'Evidence', 'Library', day, '14:00', '15:00');
    raise exception 'Possible cross-source duplicate was unexpectedly published';
  exception when invalid_parameter_value then null; end;
  if exists (select 1 from sidequest_intake.source_occurrences where provider = 'fixture-other' and occurrence_id = 'source-two')
  then raise exception 'Rejected source left a mapping'; end if;

  -- A distinct time is a separate occurrence despite the same title and venue.
  second_id := sidequest_intake.publish_reviewed_occurrence(
    'fixture-campus', 'separate-occurrence', 'https://example.invalid/events/three', now(),
    'Same fixture title', 'Test club', 'Evidence', 'Library', day, '16:00', '17:00');
  if second_id = first_id then raise exception 'Separate occurrence reused an ID'; end if;
  if (select count(*) from public.events where id in (first_id, second_id)) <> 2
  then raise exception 'Unexpected event count'; end if;
end $$;
rollback;
