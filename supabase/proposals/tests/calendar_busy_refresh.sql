-- Scratch database only. Exercise the same authenticated role as the Node adapter.
begin;
insert into auth.users(id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
insert into public.busy_times(busy_date,start_time,end_time,source) values ('2026-11-27','09:47','10:52','calendar');
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
insert into public.busy_times(busy_date,start_time,end_time,source) values
  ('2026-11-27','10:30','11:00','typed'), ('2026-11-27','10:00','10:10','voice'),
  ('2026-11-28','10:00','11:00','calendar');
do $$
declare
  blocks jsonb := '[{"date":"2026-11-27","start":"09:47","end":"10:52"},{"date":"2026-11-27","start":"10:30","end":"11:00"}]';
  before_rows jsonb;
begin
  perform public.sidequest_refresh_calendar_busy('2026-11-27','2026-11-27',blocks);
  if (select count(*) from public.busy_times) <> 5 or not exists
    (select from public.busy_times where source='calendar' and start_time='09:47' and end_time='10:52') then
    raise exception 'Exact or overlapping interval lost';
  end if;
  select jsonb_agg(b order by id) into before_rows from public.busy_times b;
  perform public.sidequest_refresh_calendar_busy('2026-11-27','2026-11-27',blocks);
  if (select jsonb_agg(b order by id) from public.busy_times b) <> before_rows then
    raise exception 'Repeat refresh changed IDs';
  end if;
  begin
    perform public.sidequest_refresh_calendar_busy('2026-11-27','2026-11-27',
      '[{"date":"2026-11-27","start":"07:00","end":"08:00"},{"date":"2026-11-27","start":"08:00","end":"07:00"}]');
    raise exception 'Invalid import accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid calendar interval' then raise; end if;
  end;
  if (select jsonb_agg(b order by id) from public.busy_times b) <> before_rows then
    raise exception 'Failed refresh changed previous rows';
  end if;
  perform public.sidequest_refresh_calendar_busy('2026-11-27','2026-11-27','[]');
  if (select count(*) from public.busy_times) <> 3 or exists
    (select from public.busy_times where source='calendar' and busy_date='2026-11-27') then
    raise exception 'Empty import touched the wrong rows';
  end if;
end $$;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
do $$ begin
  if (select count(*) from public.busy_times) <> 1 then raise exception 'Other account changed'; end if;
  if has_function_privilege('anon','public.sidequest_refresh_calendar_busy(date,date,jsonb)','EXECUTE') then
    raise exception 'Anonymous execution granted';
  end if;
end $$;
rollback;
