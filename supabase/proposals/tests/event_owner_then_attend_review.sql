-- Scratch PostgreSQL only. Simulated claims, not JWT signature verification.
-- Proves: a column added after the ownership proposal (attend) is readable by everyone and editable
-- by the owner. The ownership proposal replaces table-wide SELECT with column grants, so a new
-- column without its own grant would break every read that names it.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('11111111-1111-4111-8111-111111111111','owner@scu.edu',now());
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
insert into public.events(title,host_name,description,location,event_date,start_time,end_time,attend)
values ('Open studio','Art club','Drop by.','Dowd 104',current_date+3,'15:00','18:00','dropin');
do $check$ begin
  update public.events set attend = null where title = 'Open studio';
  if not found then raise exception 'Owner could not edit attend'; end if;
end $check$;
reset role;
set role anon;
do $check$ begin
  perform id, title, attend from public.events;
  if (select count(*) from public.events where attend is null) <> 1 then raise exception 'anon cannot read attend'; end if;
end $check$;
reset role;
rollback;
