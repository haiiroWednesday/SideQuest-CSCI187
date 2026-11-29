#!/usr/bin/env bash
# TEST ONLY: invoked by run-all.sh on a dedicated throwaway database.
set -euo pipefail
[[ "${SQ_ATOMIC_FIXTURE_DISPOSABLE:-}" == yes && $# == 1 ]] || { echo "Disposable fixture required" >&2; exit 1; }
db="$1"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
sql=(psql -X -qAt -v ON_ERROR_STOP=1 -d "$db")
# Time limits keep an unexpected lock regression from hanging the runner.
export PGOPTIONS="${PGOPTIONS:-} -c statement_timeout=15000 -c lock_timeout=12000"
draft="jsonb_build_object('title','Concurrent retry fixture','hostName','Club','description','Only a test','location','Library','date',((now() at time zone 'America/Los_Angeles')::date + 3)::text,'start','12:00','end','13:00')"
op="11111111-1111-4111-8111-111111111111"
op2="22222222-2222-4222-8222-222222222222"
# Two independent connections use the same identity, digests and normalized payload.
# The first session holds its transaction open briefly after creating the row.
"${sql[@]}" -c "begin; select sq_post_fixture.submit('$op',repeat('a',64),repeat('b',64),$draft); select pg_sleep(1); commit;" >"$tmp/a" &
a=$!
"${sql[@]}" -c "select sq_post_fixture.submit('$op',repeat('a',64),repeat('b',64),$draft)" >"$tmp/b" &
b=$!
wait "$a"; wait "$b"
first="$(sed '/^$/d' "$tmp/a")"
second="$(sed '/^$/d' "$tmp/b")"
[[ "$first" =~ ^[0-9a-f-]{36}$ && "$first" == "$second" ]]
[[ "$("${sql[@]}" -c "select count(*) from public.events where title='Concurrent retry fixture'")" == 1 ]]
[[ "$("${sql[@]}" -c "select count(*) from sq_post_fixture.operations where operation_id='$op' and event_id='$first'")" == 1 ]]
echo "PASS: independent concurrent matching retries return one event ID and one row"

# The next pair races with incompatible payloads under the same operation.
# No winner is assumed. One succeeds and one fails without a second row.
set +e
"${sql[@]}" -c "begin; select sq_post_fixture.submit('$op2',repeat('c',64),repeat('d',64),$draft || '{\"title\":\"Race choice A\"}'); select pg_sleep(1); commit;" >"$tmp/c" 2>"$tmp/c.err" &
c=$!
"${sql[@]}" -c "select sq_post_fixture.submit('$op2',repeat('c',64),repeat('d',64),$draft || '{\"title\":\"Race choice B\"}')" >"$tmp/d" 2>"$tmp/d.err" &
d=$!
wait "$c"; cs=$?
wait "$d"; ds=$?
set -e
if [[ "$cs" == 0 && "$ds" != 0 ]]; then
  grep -q 'operation cannot be replayed' "$tmp/d.err"
  winner="$(sed '/^$/d' "$tmp/c")"
  expected="Race choice A"
elif [[ "$ds" == 0 && "$cs" != 0 ]]; then
  grep -q 'operation cannot be replayed' "$tmp/c.err"
  winner="$(sed '/^$/d' "$tmp/d")"
  expected="Race choice B"
else
  echo "FAIL: conflicting submissions did not yield exactly one winner" >&2
  cat "$tmp/c.err" "$tmp/d.err" >&2
  exit 1
fi
[[ "$winner" =~ ^[0-9a-f-]{36}$ ]]
[[ "$("${sql[@]}" -c "select count(*) from public.events where title in ('Race choice A','Race choice B')")" == 1 ]]
[[ "$("${sql[@]}" -c "select e.title from public.events e join sq_post_fixture.operations o on o.event_id=e.id where o.operation_id='$op2' and e.id='$winner'")" == "$expected" ]]
echo "PASS: independent conflicting retries leave one winning payload and no duplicate row"
