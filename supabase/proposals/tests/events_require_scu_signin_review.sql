-- Scratch PostgreSQL only. Simulated claims, not JWT signature verification.
-- Run after the private session guard and 20261129010000_events_require_scu_signin_REVIEW_ONLY.sql.
-- Checks: guests read but cannot post; an active SCU session posts under the same rules;
-- non-SCU, unconfirmed, expired, revoked and anonymous-provider sessions cannot post.
begin;
\ir ../../tests/fixture/sqtest.sql

insert into auth.users(id,email,email_confirmed_at) values
 ('11111111-1111-4111-8111-111111111111','poster@scu.edu',now()),
 ('22222222-2222-4222-8222-222222222222','grad@alumni.scu.edu',now()),
 ('33333333-3333-4333-8333-333333333333','outside@example.test',now()),
 ('44444444-4444-4444-8444-444444444444','unconfirmed@scu.edu',null),
 ('55555555-5555-4555-8555-555555555555','revoked@scu.edu',now()),
 ('66666666-6666-4666-8666-666666666666','ended@scu.edu',now());
delete from auth.sessions where user_id='55555555-5555-4555-8555-555555555555';
update auth.sessions set not_after=now()-interval '1 minute' where user_id='66666666-6666-4666-8666-666666666666';

-- An event already in the catalog (owner insert), for the guest read check.
insert into public.events (title,host_name,description,location,event_date,start_time,end_time)
values ('Existing event','Club','Details','Room',(now() at time zone 'America/Los_Angeles')::date + 3,'10:00','11:00');

-- Valid post for a week from today, campus time, with the given title.
create function sqtest.post(t text) returns text language sql as $$
  select format($f$insert into public.events (title,host_name,description,location,event_date,start_time,end_time)
    values (%L,'Club','Details','Room',(now() at time zone 'America/Los_Angeles')::date + 7,'10:00','11:00')$f$, t)
$$;
grant execute on function sqtest.post(text) to anon, authenticated;

-- The permissive policy was altered, not duplicated, and the restrictive one exists.
do $$
begin
  perform sqtest.eq('permissive insert policies',
    (select count(*) from pg_policies where schemaname='public' and tablename='events'
       and cmd='INSERT' and permissive='PERMISSIVE')::int, 1);
  perform sqtest.eq('posting policy roles',
    (select roles::text from pg_policies where schemaname='public' and tablename='events'
       and policyname='Anyone may submit a valid event'), '{authenticated}');
  perform sqtest.eq('restrictive session policy',
    (select permissive || ' ' || cmd || ' ' || roles::text from pg_policies where schemaname='public'
       and tablename='events' and policyname='events_insert_active_scu_session'), 'RESTRICTIVE INSERT {authenticated}');
end $$;

set local role anon;
do $$
declare c text;
begin
  foreach c in array array['title','host_name','description','location','event_date','start_time','end_time','tags','tags_by'] loop
    if has_column_privilege('public.events', c, 'INSERT') then raise exception 'FAIL anon may still insert %', c; end if;
  end loop;
  if has_table_privilege('public.events', 'INSERT') then raise exception 'FAIL anon keeps table INSERT'; end if;
  if not has_table_privilege('public.events', 'SELECT') then raise exception 'FAIL anon lost SELECT'; end if;
  perform sqtest.eq('guest reads events', (select count(*) from public.events where title='Existing event')::int, 1);
  perform sqtest.refused('guest post', sqtest.post('Guest post'), '42501', 'permission denied');
end $$;
reset role;

set local role authenticated;
do $$
begin
  perform sqtest.as_user('11111111-1111-4111-8111-111111111111');
  execute sqtest.post('SCU post');
  insert into public.events (title,host_name,description,location,event_date,start_time,end_time,tags,tags_by)
  values ('Tagged SCU post','Club','Details','Room',(now() at time zone 'America/Los_Angeles')::date + 7,'12:00','13:00',
          array['free-food'],'host');
  perform sqtest.eq('signed-in reads events', (select count(*) from public.events where title='Existing event')::int, 1);

  -- The date and text rules still apply to a signed-in poster.
  perform sqtest.refused('past date', format($f$insert into public.events (title,host_name,description,location,event_date,start_time,end_time)
    values ('Past','Club','Details','Room',(now() at time zone 'America/Los_Angeles')::date - 1,'10:00','11:00')$f$),
    '42501', 'row-level security');
  perform sqtest.refused('81-character title', sqtest.post(repeat('a', 81)), '42501', 'row-level security');

  perform sqtest.as_user('22222222-2222-4222-8222-222222222222');
  execute sqtest.post('Subdomain post');

  perform sqtest.as_user('33333333-3333-4333-8333-333333333333');
  perform sqtest.refused('non-SCU email', sqtest.post('Outside post'), '42501', 'row-level security');
  perform sqtest.as_user('44444444-4444-4444-8444-444444444444');
  perform sqtest.refused('unconfirmed email', sqtest.post('Unconfirmed post'), '42501', 'row-level security');
  perform sqtest.as_user('55555555-5555-4555-8555-555555555555');
  perform sqtest.refused('revoked session', sqtest.post('Revoked post'), '42501', 'row-level security');
  perform sqtest.as_user('66666666-6666-4666-8666-666666666666');
  perform sqtest.refused('ended session', sqtest.post('Ended post'), '42501', 'row-level security');

  perform sqtest.as_user('11111111-1111-4111-8111-111111111111');
  perform set_config('request.jwt.claim.exp', (extract(epoch from now()) - 60)::bigint::text, true);
  perform sqtest.refused('expired token', sqtest.post('Expired post'), '42501', 'row-level security');
  perform set_config('request.jwt.claim.exp', '', true);
  perform set_config('request.jwt.claim.is_anonymous', 'true', true);
  perform sqtest.refused('anonymous provider user', sqtest.post('Anonymous post'), '42501', 'row-level security');
  perform set_config('request.jwt.claim.is_anonymous', '', true);
end $$;
reset role;

do $$
begin
  perform sqtest.eq('stored posts', (select array_agg(title order by title) from public.events where title like '%post')::text,
    '{"SCU post","Subdomain post","Tagged SCU post"}');
end $$;
rollback;
