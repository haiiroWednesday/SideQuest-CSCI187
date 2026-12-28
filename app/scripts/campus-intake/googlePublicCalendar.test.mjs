import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPublicGoogleCalendar, registeredCalendarUrl } from './googlePublicCalendar.mjs'

const source={id:'scu-fixture-calendar',name:'Fixture calendar',adapter:'google-public-calendar',
  calendarId:'c_fixture@group.calendar.google.com',
  calendarUrl:'https://calendar.google.com/calendar/embed?src=c_fixture%40group.calendar.google.com'}
const now=new Date('2026-11-28T18:00:00Z')
const timed={id:'fixture_1',status:'confirmed',summary:'Fixture workshop',location:'Fixture room',
  start:{dateTime:'2026-12-01T10:00:00-08:00'},end:{dateTime:'2026-12-01T11:00:00-08:00'}}
const json=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json'}})
const page=(items,nextPageToken)=>json({accessRole:'reader',items,nextPageToken})
const opts={approvedRead:true,apiKey:'fixture-key',now}

test('allows the verified club Gmail calendar only under its registered source ID', () => {
  const club = { ...source, id: 'scu-queer-qualified-calendar',
    calendarId: 'queerandqualified@gmail.com',
    calendarUrl: 'https://calendar.google.com/calendar/embed?src=queerandqualified%40gmail.com' }
  assert.equal(registeredCalendarUrl(club), club.calendarUrl)
  assert.throws(() => registeredCalendarUrl({ ...club, id: source.id }), /Unknown/)
  assert.throws(() => registeredCalendarUrl({ ...club, calendarId: 'arbitrary@gmail.com' }), /Unknown/)
})

test('documented API pages expand instances, keep explicit ends and source link, exclude private and missing starts',async()=>{
  const calls=[]
  const result=await collectPublicGoogleCalendar(source,{...opts,fetchImpl:async(raw,request)=>{
    const url=new URL(raw)
    calls.push(url)
    assert.equal(url.origin,'https://www.googleapis.com')
    assert.equal(url.searchParams.get('singleEvents'),'true')
    assert.equal(url.searchParams.get('showDeleted'),'true')
    assert.equal(url.searchParams.get('key'),null)
    assert.equal(request.headers['X-Goog-Api-Key'],'fixture-key')
    assert.equal(request.redirect,'error')
    if(calls.length===1)return page([timed,{id:'all_day',status:'confirmed',start:{date:'2026-12-01'}},
      {...timed,id:'private',visibility:'private'},
      {...timed,id:'old',start:{dateTime:'2026-11-28T09:00:00-08:00'}}],'page2')
    assert.equal(url.searchParams.get('pageToken'),'page2')
    return page([{...timed,id:'fixture_2',recurringEventId:'series',endTimeUnspecified:true},
      {id:'cancelled_instance',status:'cancelled'}])
  }})
  assert.equal(result.pages,2)
  assert.equal(result.received,6)
  assert.equal(result.excludedMissingStart,1)
  assert.equal(result.excludedOther,2)
  assert.equal(result.complete,true)
  assert.deepEqual(result.cancellations,['cancelled_instance'])
  assert.deepEqual(result.records.map(r=>[r.providerId,r.start,r.end]),[['fixture_1','10:00','11:00'],['fixture_2','10:00',null]])
  assert.ok(result.records.every(r=>r.reviewState==='held'&&r.sourceUrl===source.calendarUrl))
})
test('unapproved, unregistered and missing-key requests never access network',async()=>{
  const fetchImpl=async()=>assert.fail('unexpected request')
  await assert.rejects(collectPublicGoogleCalendar(source,{now,fetchImpl}),/approval/)
  await assert.rejects(collectPublicGoogleCalendar({...source,calendarId:'primary'},{...opts,fetchImpl}),/Unknown/)
  await assert.rejects(collectPublicGoogleCalendar(source,{approvedRead:true,now,fetchImpl}),/key/)
  await assert.rejects(collectPublicGoogleCalendar({...source,calendarUrl:'https://example.org/'},{...opts,fetchImpl}),/registered/)
})
test('free-busy, provider failures and malformed payloads cannot produce successful empty snapshots',async()=>{
  for(const res of [json({accessRole:'freeBusyReader',items:[]}),json({error:'forbidden'},403),json({accessRole:'reader'})]){
    await assert.rejects(collectPublicGoogleCalendar(source,{...opts,fetchImpl:async()=>res}))
  }
})
test('later-page failure, repeated token and duplicate IDs fail the entire snapshot',async()=>{
  for(const responses of [[page([timed],'next'),json({},503)],[page([timed],'next'),page([],'next')],
    [page([timed],'next'),page([timed])]]){
    await assert.rejects(collectPublicGoogleCalendar(source,{...opts,fetchImpl:async()=>responses.shift()}))
  }
})
test('empty readable calendar is distinct from failure and creates no events',async()=>{
  const result=await collectPublicGoogleCalendar(source,{...opts,fetchImpl:async()=>page([])})
  assert.equal(result.complete,true)
  assert.deepEqual(result.records,[])
  assert.deepEqual(result.cancellations,[])
})

test('ACM calendar uses the same exact organizer identity as the live server',()=>{
  const acm={...source,id:'scu-acm-calendar',calendarId:'santaclara.acm@gmail.com',
    calendarUrl:'https://calendar.google.com/calendar/embed?src=santaclara.acm%40gmail.com&ctz=America%2FLos_Angeles'}
  assert.equal(registeredCalendarUrl(acm),acm.calendarUrl)
  assert.throws(()=>registeredCalendarUrl({...acm,id:'other-calendar'}),/Unknown/)
})
test('registered links reject duplicate parameters, arbitrary tokens and fragments',()=>{
  for(const suffix of ['&src=other','&token=fixture-secret','&ctz=UTC','#fragment']){
    assert.throws(()=>registeredCalendarUrl({...source,calendarUrl:source.calendarUrl+suffix}),/registered/)
  }
})
test('impossible provider dates are counted before normalization',async()=>{
  const result=await collectPublicGoogleCalendar(source,{...opts,fetchImpl:async()=>page([
    timed,
    {...timed,id:'impossible_day',start:{dateTime:'2026-11-31T10:00:00-08:00'}},
    {...timed,id:'invalid_clock',start:{dateTime:'2026-12-01T24:00:00-08:00'}},
  ])})
  assert.equal(result.received,3)
  assert.equal(result.excludedMissingStart,2)
  assert.equal(result.records.length,1)
})
test('private cancellations and unsupported visibility cannot supply public evidence',async()=>{
  const result=await collectPublicGoogleCalendar(source,{...opts,fetchImpl:async()=>page([
    timed,{...timed,id:'private_canceled',status:'cancelled',visibility:'private'},
    {...timed,id:'unknown_visibility',visibility:'unexpected'},
    {id:'public_canceled',status:'cancelled'},
  ])})
  assert.equal(result.excludedOther,2)
  assert.deepEqual(result.cancellations,['public_canceled'])
  assert.equal(result.records.length,1)
})
test('calendar visibility never proves student eligibility',async()=>{
  const result=await collectPublicGoogleCalendar(source,{...opts,fetchImpl:async()=>page([timed])})
  assert.ok(result.records[0].reasons.includes('eligibility-review'))
  assert.ok(result.records[0].reasons.includes('attendance-and-host-review'))
})
test('AI Kitchen API collection matches the public speaker-series scope of ICS collection',async()=>{
  const kitchen={...source,id:'scu-ai-kitchen-calendar'}
  const result=await collectPublicGoogleCalendar(kitchen,{...opts,fetchImpl:async()=>page([
    {...timed,id:'speaker',summary:'Workshop [AI Kitchen feat. Speaker]'},
    {...timed,id:'planning',summary:'Internal planning reminder'},
    {...timed,id:'no_venue',summary:'Workshop [AI Kitchen feat. Speaker]',location:null},
  ])})
  assert.equal(result.excludedOther,2)
  assert.deepEqual(result.records.map(r=>r.providerId),['speaker'])
})

const { comparePublicCalendars, expectedIcsRuntimeId } = await import('./calendarComparison.mjs')
const { normalizeOrganizerExport } = await import('./organizerExport.mjs')
const auditNow = new Date('2026-12-15T20:00:00.000Z')
const auditSource = { ...source, id: 'scu-ai-kitchen-calendar', name: 'AI Kitchen' }
const auditEvent = { occurrenceId: 'fixture@google.com', title: 'Fixture workshop', location: 'Fixture room',
  startsAt: '2027-01-08T21:00:00Z', endsAt: '2027-01-08T23:00:00Z', status: 'scheduled' }
const auditId = 'da2f880c-2a83-8d1a-8c05-c9ee6b76da9e'
const auditCard = { id: auditId, title: auditEvent.title, location: auditEvent.location,
  date: '2027-01-08', start: '13:00', end: '15:00' }
const otherCard = { ...auditCard, id: 'other', title: 'Unrelated event' }
function calendarSnapshot(events = [auditEvent], selected = auditSource, checked = auditNow) {
  const snapshot = normalizeOrganizerExport({ version: 1, provider: selected.id,
    events: events.map(event => ({ ...event, organizer: selected.name, sourceUrl: selected.calendarUrl })) },
    { ...selected, page: selected.calendarUrl }, { approvedExport: true, now: checked })
  return { ...snapshot, transport: 'public-ics',
    feedUrl: 'https://calendar.google.com/calendar/ical/' + encodeURIComponent(selected.calendarId) + '/public/basic.ics',
    omitted: { seriesOrRepeatedUid: 0, unverifiedStart: 0, outsideWindow: 0, other: 0 },
    records: snapshot.records.map(row => ({ ...row, occurrenceKey: selected.id + ':ical:' + row.providerId,
      sourceUrl: selected.calendarUrl, reviewState: 'held', reasons: [...row.reasons, 'attendance-and-host-review', 'source-identity-review'] })) }
}
const receiptFor = (snapshot = calendarSnapshot(), selected = auditSource, checked = auditNow) => ({
  version: 1, published: 0, checkedAt: checked.toISOString(), results: [{ id: selected.id, status: 'received', snapshot }],
})
const calendarReport = (receipt = receiptFor(), catalog = [auditCard], sources = [auditSource], clock = auditNow) =>
  comparePublicCalendars(receipt, catalog, { sources }, clock)
const firstSource = (...args) => calendarReport(...args).sources[0]
const firstRecord = (...args) => firstSource(...args).records[0]

test('ICS lookup matches an existing runtime ID, without allocating a new identity', () => {
  assert.equal(expectedIcsRuntimeId(auditSource.id, auditEvent.occurrenceId, Date.parse(auditEvent.startsAt) / 1000), auditId)
  assert.equal(firstRecord().existingId, auditId)
  assert.equal(firstRecord().match, 'runtime-id-match')
  assert.equal(calendarReport().published, 0)
  assert.notEqual(expectedIcsRuntimeId(auditSource.id, auditEvent.occurrenceId, Date.parse(auditEvent.startsAt) / 1000 + 1), auditId)
  assert.equal(firstRecord(receiptFor(), [otherCard]).existingId, null)
})
test('runtime ID matches retain observed IDs and identify conflicting fields', () => {
  const row = firstRecord(receiptFor(), [{ ...auditCard, title: 'Changed title', location: 'Other room', endAssumed: true }])
  assert.equal(row.existingId, auditId)
  assert.equal(row.match, 'runtime-id-detail-review')
  assert.deepEqual(row.candidates[0].differingFields, ['title', 'location', 'end'])
})
test('title and slot matches are possible duplicates, never proof of identity', () => {
  const other = { ...auditCard, id: 'other-source-id' }
  const match = firstRecord(receiptFor(), [other])
  assert.equal(match.match, 'possible-title-slot-match')
  assert.equal(match.existingId, null)
  assert.equal(firstRecord(receiptFor(), [other, { ...other, id: 'another' }]).match, 'ambiguous-title-slot')
})
test('calendar gaps distinguish the runtime horizon, review-only sources and unconfigured sources', () => {
  assert.equal(firstRecord(receiptFor(), [otherCard]).match, 'unmatched-within-window')
  const later = { ...auditEvent, startsAt: '2027-02-26T21:00:00Z', endsAt: '2027-02-26T23:00:00Z' }
  assert.equal(firstRecord(receiptFor(calendarSnapshot([later])), [otherCard]).match, 'beyond-runtime-window')
  const jsa = { ...auditSource, id: 'scu-jsa-calendar', access: 'verified-public-review-only' }
  assert.equal(firstRecord(receiptFor(calendarSnapshot([auditEvent], jsa), jsa), [otherCard], [jsa]).match, 'review-only-unmatched')
  const mcc = { ...auditSource, id: 'scu-mcc-calendar' }
  assert.equal(firstRecord(receiptFor(calendarSnapshot([auditEvent], mcc), mcc), [otherCard], [mcc]).match, 'not-in-runtime')
})
test('missing or overnight ends, absent places and contact-like text stay held', () => {
  for (const event of [{ ...auditEvent, endsAt: null }, { ...auditEvent, endsAt: '2027-01-09T09:00:00Z' },
    { ...auditEvent, location: null }, { ...auditEvent, title: 'Contact private@example.invalid' }]) {
    const row = firstRecord(receiptFor(calendarSnapshot([event])))
    assert.equal(row.match, 'schedule-review')
    assert.doesNotMatch(JSON.stringify(row), /private@example/)
  }
})
test('malformed provenance, time values and unexpected reasons fail the source receipt', () => {
  for (const changes of [{ sourceUrl: 'https://example.invalid/' }, { provider: 'other' }, { start: '25:00' },
    { date: '2027-02-30' }, { reasons: ['attendance-and-host-review', 'private@example.invalid'] }]) {
    const snapshot = calendarSnapshot()
    Object.assign(snapshot.records[0], changes)
    assert.deepEqual(firstSource(receiptFor(snapshot)), { source: auditSource.id, status: 'invalid-receipt', records: [] })
  }
})
test('omission accounting distinguishes a calendar with no reviewable events from an empty calendar', () => {
  const snapshot = calendarSnapshot([])
  snapshot.received = 98
  snapshot.omitted = { seriesOrRepeatedUid: 23, unverifiedStart: 7, outsideWindow: 68, other: 0 }
  const result = firstSource(receiptFor(snapshot))
  assert.equal(result.received, 98)
  assert.deepEqual(result.omitted, snapshot.omitted)
  assert.deepEqual(result.records, [])
  snapshot.received = 99
  assert.equal(firstSource(receiptFor(snapshot)).status, 'invalid-receipt')
})
test('stale and unavailable calendar receipts cannot imply cancellation', () => {
  const unavailable = receiptFor()
  unavailable.results[0] = { id: auditSource.id, status: 'failed' }
  assert.equal(firstSource(unavailable).status, 'unavailable')
  assert.equal(firstSource(receiptFor(), [auditCard], [auditSource], new Date(+auditNow + 7 * 3600000)).status, 'stale-receipt')
  const room = { ...auditSource, id: 'scu-recreation-mpr' }
  assert.equal(firstSource(receiptFor(calendarSnapshot([], room), room), [auditCard], [room]).status, 'room-bookings-excluded')
})
test('duplicate and impossible catalog rows are rejected before reviewing source gaps', () => {
  for (const catalog of [[], [auditCard, { ...auditCard, id: auditCard.id.toUpperCase() }],
    [{ ...auditCard, date: '2027-02-29' }], [{ ...auditCard, start: '7:00' }], [{ ...auditCard, date: [auditCard.date] }]]) {
    assert.throws(() => calendarReport(receiptFor(), catalog), /Invalid catalog/)
  }
})
test('API occurrence identities are not converted into ICS runtime identities', async () => {
  const selected = { ...auditSource, id: 'scu-acm-calendar' }
  const api = await collectPublicGoogleCalendar(selected, { approvedRead: true, apiKey: 'fixture-key', now: auditNow,
    fetchImpl: async () => page([{ id: 'fixture', summary: auditEvent.title, location: auditEvent.location,
      status: 'confirmed', start: { dateTime: auditEvent.startsAt }, end: { dateTime: auditEvent.endsAt } },
    { id: 'canceled_fixture', status: 'cancelled' }]) })
  const id = expectedIcsRuntimeId(selected.id, 'fixture', Date.parse(auditEvent.startsAt) / 1000)
  const row = firstRecord(receiptFor(api, selected), [{ ...auditCard, id }], [selected])
  assert.equal(row.match, 'possible-title-slot-match')
  assert.equal(row.existingId, null)
  assert.equal(firstSource(receiptFor(api, selected), [auditCard], [selected]).omitted.canceled, 1)
})
test('malformed sources remain isolated from valid independent receipts', () => {
  const broken = calendarSnapshot()
  broken.feedUrl = 'https://example.invalid/private'
  const alternate = { ...auditSource, id: 'scu-forge-garden-calendar' }
  const receipt = receiptFor(broken)
  receipt.results.push(...receiptFor(calendarSnapshot([auditEvent], alternate), alternate).results)
  const report = calendarReport(receipt, [otherCard], [auditSource, alternate])
  assert.deepEqual(report.sources.map(source => source.status), ['invalid-receipt', 'received'])
  assert.equal(report.counts['unmatched-within-window'], 1)
})

const { compareCalendarHistory } = await import('./calendarComparison.mjs')
const laterCheck = new Date(+auditNow + 3600000)
const nextReceipt = (events, selected = auditSource) => receiptFor(calendarSnapshot(events, selected, laterCheck), selected, laterCheck)
const compareHistory = (before, after, catalog = [auditCard], sources = [auditSource]) =>
  compareCalendarHistory(before, after, catalog, { sources }, laterCheck)

test('calendar history detects exact-instant changes even within the same displayed minute', () => {
  const moved = { ...auditEvent, startsAt: '2027-01-08T21:00:01Z', endsAt: '2027-01-08T23:00:01Z' }
  const report = compareHistory(receiptFor(), nextReceipt([moved]))
  const change = report.sources[0].changes[0]
  assert.deepEqual(change.differingFields, ['startEpochSeconds', 'endEpochSeconds'])
  assert.equal(change.occurrenceKey, receiptFor().results[0].snapshot.records[0].occurrenceKey)
  assert.deepEqual(change.catalogEvidence, { previousSlotExistingId: auditId, currentSlotExistingId: null })
  assert.equal(report.published, 0)
})
test('a missing occurrence never becomes a cancellation and a new observation is only evidence', () => {
  const newItem = { ...auditEvent, occurrenceId: 'different@google.com' }
  const changes = compareHistory(receiptFor(), nextReceipt([newItem])).sources[0].changes
  assert.deepEqual(changes.map(row => row.status).sort(), ['newly-observed', 'not-observed'])
  assert.equal(compareHistory(receiptFor(), nextReceipt([auditEvent])).sources[0].unchanged, 1)
})
test('calendar history isolates unavailable sources, invalid baselines and transport changes', async () => {
  const unavailable = nextReceipt([]); unavailable.results[0] = { id: auditSource.id, status: 'failed' }
  assert.equal(compareHistory(receiptFor(), unavailable).sources[0].status, 'source-unavailable')
  const prior = receiptFor(); prior.results[0].snapshot.feedUrl = 'https://example.invalid/'
  assert.equal(compareHistory(prior, nextReceipt([auditEvent])).sources[0].status, 'baseline-unavailable')
  const api = await collectPublicGoogleCalendar(auditSource, { approvedRead: true, apiKey: 'fixture-key', now: laterCheck,
    fetchImpl: async () => page([]) })
  assert.equal(compareHistory(receiptFor(), receiptFor(api, auditSource, laterCheck)).sources[0].status, 'transport-changed')
  assert.throws(() => compareHistory(receiptFor(), receiptFor()), /chronology/)
  assert.throws(() => compareHistory({ ...receiptFor(), published: 1 }, nextReceipt([auditEvent])), /receipt/)
})
test('only explicit matching API cancellation IDs supply cancellation evidence', async () => {
  const selected = { ...auditSource, id: 'scu-acm-calendar' }
  const first = await collectPublicGoogleCalendar(selected, { approvedRead: true, apiKey: 'fixture-key', now: auditNow,
    fetchImpl: async () => page([{ id: 'fixture', summary: auditEvent.title, location: auditEvent.location,
      status: 'confirmed', start: { dateTime: auditEvent.startsAt }, end: { dateTime: auditEvent.endsAt } }]) })
  const previous = receiptFor(first, selected, auditNow)
  for (const [items, status] of [[[], 'not-observed'], [[{ id: 'other', status: 'cancelled' }], 'not-observed'],
    [[{ id: 'fixture', status: 'cancelled' }], 'cancellation-evidence-review']]) {
    const next = await collectPublicGoogleCalendar(selected, { approvedRead: true, apiKey: 'fixture-key', now: laterCheck,
      fetchImpl: async () => page(items) })
    const report = compareHistory(previous, receiptFor(next, selected, laterCheck), [auditCard], [selected])
    assert.equal(report.sources[0].changes[0].status, status)
  }
})

test('registered chapter URLs bind the advertised calendar IDs, including the SHPE exception', async () => {
  const { readFile } = await import('node:fs/promises')
  const { sources } = JSON.parse(await readFile(new URL('../../data/campus-event-sources.json', import.meta.url), 'utf8'))
  const shpe = sources.find(row => row.id === 'scu-shpe-calendar')
  const nsbe = sources.find(row => row.id === 'scu-nsbe-calendar')
  assert.equal(shpe.calendarId, 'scushpe@gmail.com')
  assert.equal(nsbe.calendarId, '429f6787865f4b59616a5e8ef21114db322a19d4ddf193c7dad2039fa119a7af@group.calendar.google.com')
  for (const row of [shpe, nsbe]) {
    assert.equal(row.access, 'verified-public-review-only')
    assert.equal(registeredCalendarUrl(row), row.calendarUrl)
  }
  assert.throws(() => registeredCalendarUrl({ ...shpe, id: nsbe.id }), /Unknown/)
  assert.throws(() => registeredCalendarUrl({ ...shpe, calendarUrl: nsbe.calendarUrl }), /Invalid/)
})
