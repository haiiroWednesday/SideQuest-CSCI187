-- Phase 2 proposal for review against the hosted busy_times schema.
-- One invoker-scoped transaction. Direct table operations retain their owner RLS.
create function public.sidequest_refresh_calendar_busy(p_from date, p_to date, p_blocks jsonb)
returns void language plpgsql security invoker set search_path = pg_catalog as $$
declare
  owner_id uuid := auth.uid();
  kept uuid[] := '{}';
  block jsonb;
  day date;
  starts time;
  ends time;
  matched uuid;
begin
  if owner_id is null then raise exception 'Sign-in required'; end if;
  if p_from is null or p_to is null or p_to - p_from not between 0 and 13
     or jsonb_typeof(p_blocks) is distinct from 'array' then
    raise exception 'Invalid refresh';
  end if;
  if jsonb_array_length(p_blocks) > 300 then raise exception 'Busy window limit exceeded'; end if;
  -- Serialize overlapping refresh requests for this owner, including an empty initial store.
  perform pg_advisory_xact_lock(hashtextextended('sidequest.calendar:' || owner_id::text, 0));
  for block in select value from jsonb_array_elements(p_blocks) loop
    if (block->>'date') is null or (block->>'date') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or coalesce(block->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(block->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Invalid calendar interval';
    end if;
    day := (block->>'date')::date;
    starts := (block->>'start')::time;
    ends := (block->>'end')::time;
    if day not between p_from and p_to or starts >= ends then raise exception 'Invalid calendar interval'; end if;
    -- FreeBusy supplies no event IDs. Reuse one row per identical input interval.
    select id into matched from public.busy_times
      where user_id = owner_id and source = 'calendar' and busy_date = day
        and start_time = starts and end_time = ends and id <> all(kept)
      order by id limit 1;
    if matched is null then
      insert into public.busy_times(user_id, busy_date, start_time, end_time, source)
        values(owner_id, day, starts, ends, 'calendar') returning id into matched;
    end if;
    kept := array_append(kept, matched);
  end loop;
  delete from public.busy_times where user_id = owner_id and source = 'calendar'
    and busy_date between p_from and p_to and id <> all(kept);
  if (select count(*) from public.busy_times where user_id = owner_id) > 300 then
    raise exception 'Busy window limit exceeded';
  end if;
end $$;
revoke all on function public.sidequest_refresh_calendar_busy(date,date,jsonb) from public, anon;
grant execute on function public.sidequest_refresh_calendar_busy(date,date,jsonb) to authenticated;
