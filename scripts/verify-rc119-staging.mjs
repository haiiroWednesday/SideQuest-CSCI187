// Read-only supplement to app/scripts/smoke-deployment.mjs. No dependencies.
// node verify-rc119-staging.mjs https://approved-host --feed-off|--feed-on
// node verify-rc119-staging.mjs --self-test
import assert from 'node:assert/strict'
const prefix = 'da2f880c-2a83-8d1a-8c04-'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/
function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(s + 'T00:00:00Z')
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s
}
function official(e) {
  const marker = '\nSource: '
  const i = e.description.lastIndexOf(marker)
  assert(i >= 0, 'SCU listing missing official source')
  const u = new URL(e.description.slice(i + marker.length))
  assert(u.origin === 'https://events.scu.edu' && !u.username && !u.password && !u.search && !u.hash, 'Unexpected official source URL')
  const n = Number(/\/(?:event|events)\/([1-9]\d*)(?:[-/]|$)/.exec(u.pathname)?.[1])
  assert(Number.isSafeInteger(n) && n <= 0xffffffffffff, 'Invalid official occurrence ID')
  assert.equal(e.id.toLowerCase(), prefix + n.toString(16).padStart(12, '0'), 'Official source identity mismatch')
}
async function verify(read, feedOn) {
  assert.equal((await read('/api/catalog')).shared, true, 'Shared catalog unavailable')
  const auth = await read('/api/auth/status')
  assert.equal(auth.enabled, false, 'Auth unexpectedly enabled')
  assert(auth.groups !== true && auth.accounts !== true, 'Private features unexpectedly enabled')
  assert.equal((await read('/api/ai/status')).available, false, 'AI unexpectedly configured')
  const google = await read('/api/google/status')
  for (const name of ['calendar', 'routes', 'places']) assert.equal(google[name]?.enabled, false, 'Google ' + name + ' unexpectedly enabled')
  const events = await read('/api/events')
  assert(Array.isArray(events), 'Expected event array')
  const ids = new Set(), scu = []
  for (const e of events) {
    assert(e && typeof e.id === 'string' && uuid.test(e.id), 'Invalid event ID')
    const id = e.id.toLowerCase()
    assert(!ids.has(id), 'Duplicate event identity'); ids.add(id)
    assert(validDate(e.date) && typeof e.start === 'string' && time.test(e.start) && typeof e.end === 'string' && time.test(e.end) && e.start < e.end, 'Invalid event date/time')
    for (const field of ['title', 'hostName', 'location', 'description']) assert(typeof e[field] === 'string', 'Invalid ' + field)
    if (id.startsWith(prefix)) { official(e); scu.push(e) }
  }
  assert(feedOn ? scu.length > 0 : scu.length === 0, feedOn ? 'No official events visible; feed acceptance blocked' : 'Official events visible in feed-off preview')
  for (const e of scu.slice(0, 3)) {
    const detail = await read('/api/events?id=' + encodeURIComponent(e.id))
    assert(detail && detail.id === e.id, 'Official detail identity mismatch')
    for (const key of ['date', 'start', 'end', 'description']) assert.equal(detail[key], e[key], 'Catalog changed or detail mismatch; repeat check')
  }
  return { total: events.length, official: scu.length, detailSamples: Math.min(scu.length, 3) }
}
async function selfTest() {
  const e = {id: prefix + '00000000002a', title:'Test', hostName:'Club', location:'Library', description:'Details\nSource: https://events.scu.edu/event/42-test', date:'2030-01-01', start:'10:00', end:'11:00'}
  const values = {'/api/catalog':{shared:true}, '/api/auth/status':{enabled:false}, '/api/ai/status':{available:false}, '/api/google/status':{calendar:{enabled:false},routes:{enabled:false},places:{enabled:false}}, '/api/events':[e], ['/api/events?id='+e.id]:e}
  const run = (patch={}, feed=true) => verify(async p => ({...values,...patch})[p], feed)
  assert.deepEqual(await run(), {total:1,official:1,detailSamples:1})
  assert.deepEqual(await run({'/api/events':[]}, false), {total:0,official:0,detailSamples:0})
  for (const [patch, feed] of [
    [{'/api/events':[]},true], [{},false], [{'/api/events':[e,e]},true],
    [{'/api/events':[{...e,end:'10:00'}]},true], [{'/api/events':[{...e,date:'2030-02-30'}]},true],
    [{'/api/events':[{...e,description:'Details\nSource: https://example.com/event/42-test'}]},true],
    [{'/api/events':[{...e,description:'Details\nSource: https://events.scu.edu/event/43-test'}]},true],
    [{['/api/events?id='+e.id]:{...e,end:'12:00'}},true],
    [{'/api/catalog':{shared:false}},true], [{'/api/auth/status':{enabled:true}},true],
    [{'/api/ai/status':{available:true}},true], [{'/api/google/status':{calendar:{enabled:true}}},true]
  ]) await assert.rejects(run(patch,feed))
  console.log('PASS: 14 fixture checks (2 positive, 12 negative)')
}
try {
  const args = process.argv.slice(2)
  if (args.length === 1 && args[0] === '--self-test') await selfTest()
  else {
    assert(args.length === 2 && ['--feed-on','--feed-off'].includes(args[1]), 'Usage: verify-rc119-staging.mjs https://approved-host --feed-on|--feed-off')
    const u = new URL(args[0])
    assert(u.protocol === 'https:' && !u.username && !u.password && u.pathname === '/' && !u.search && !u.hash, 'Use a bare approved HTTPS origin')
    const result = await verify(async path => {
      const r = await fetch(new URL(path,u.origin), {method:'GET', redirect:'error', signal:AbortSignal.timeout(15000), headers:{Accept:'application/json'}})
      assert.equal(r.status, 200, 'HTTP ' + r.status + ' for ' + path.split('?')[0])
      return r.json()
    }, args[1] === '--feed-on')
    console.log('PASS: read-only staging HTTP check', JSON.stringify(result))
    console.log('Does not prove deployed SHA, flags, feed freshness, source time accuracy, WebSocket delivery or enabled-feature behavior. Run existing HTTPS/WSS smoke separately.')
  }
} catch (e) { console.error('FAIL:', e instanceof Error ? e.message : 'Unknown failure'); process.exitCode = 1 }
