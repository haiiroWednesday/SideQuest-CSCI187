import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseProfile, parseReception, changedProfiles, collectSchedules, compareProfileReceipts } from './publisherSchedules.mjs'
import { normalizeOrganizerExport } from './organizerExport.mjs'
import { compareAnnouncements } from './announcementComparison.mjs'

const profile = (field, extra = '') => `<html><p>Contact: private@example.org</p>
  <p>Meeting Day(s) &amp; Time(s): ${field}</p>${extra}<p>Meeting Location: Shapell Lounge</p></html>`
const ksa = profile('Wednesday, 7:20-8:20 pm')
const after = '<p>(After Week 6): Fridays, 5:15-6:15 pm</p>'
const now = new Date('2026-12-15T12:00:00Z')

test('profile claims preserve conflicting days, conditional changes and missing ends', () => {
  const row = parseProfile(ksa, 'ksa')
  assert.deepEqual(row.claims, [{ weekday:'Wednesday', start:'19:20', end:'20:20' }])
  assert.ok(row.reasons.includes('publisher-conflict'))
  assert.doesNotMatch(JSON.stringify(row), /private|@/)
  const vsa = parseProfile(profile('Tuesdays, 8:30-9:30 pm', after), 'vsa')
  assert.deepEqual(vsa.claims[1], { weekday:'Friday', start:'17:15', end:'18:15', afterWeek:6 })
  const tlc = parseProfile(profile('Thursdays @5pm'), 'togetherladiesincolor')
  assert.equal(tlc.claims[0].end, null)
  assert.ok(tlc.reasons.includes('end-unavailable'))
})

for (const [reason, html] of Object.entries({
  ambiguous:profile('Friday, 8-7pm'), malformed:profile('Tuesdays, 5;00-6:00 pm'), reversed:profile('Monday, 8 pm-7 pm'),
  unknown:profile('Monday, 5pm', after.replace('6','7')), moved:ksa.replace('Shapell','Other'),
  duplicate:ksa + ksa, exception:ksa + '<p>No meetings this week</p>',
})) test('hold changed profile layout or clock: ' + reason, () => assert.throws(() => parseProfile(html, 'ksa')))

test('compare only successful overlapping reads, including changes to conditions', () => {
  const row = parseProfile(ksa, 'ksa')
  assert.deepEqual(changedProfiles([row], []), [])
  assert.deepEqual(changedProfiles([], [row]), [])
  assert.deepEqual(changedProfiles([row], [structuredClone(row)]), [])
  for (const html of [ksa.replace('7:20','7:15'), ksa.replace('Wednesday','Friday'),
    profile('Wednesday, 7:20-8:20 pm', after)]) {
    assert.deepEqual(changedProfiles([row], [parseProfile(html, 'ksa')]), ['ksa'])
  }
  assert.throws(() => changedProfiles([row, row], []))
  assert.throws(() => changedProfiles([], [{...row, sourceUrl:'https://example.org'}]))
  assert.throws(() => changedProfiles([], [{...row, claims:[{...row.claims[0], end:'25:00'}]}]))
})

test('partial fetch separates unreadable pages and invalid fields without leaking raw input', async () => {
  await assert.rejects(collectSchedules('scu-mcc-profiles'))
  const result = await collectSchedules('scu-mcc-profiles', { approvedRead:true, now,
    fetchImpl:async url => {
      if (url.endsWith('/asa')) throw Error('private')
      return new Response(url.endsWith('/qpoca') ? '<html></html>' : ksa, {headers:{'content-type':'text/html'}})
    } })
  assert.deepEqual(result.failures, ['asa','qpoca'])
  assert.deepEqual(result.malformed, ['qpoca'])
  assert.equal(result.profiles.length, 14)
  assert.equal(result.complete, false)
  assert.deepEqual(result.records, [])
  assert.doesNotMatch(JSON.stringify(result), /private/)
})

const slug = 'mayuko-ono-gray'
const exhibition = `<a href="https://events.scu.edu/arts-and-sciences/event/458168-exhibit">Details</a>
<p>Exhibition Dates: Jan. 4 to Feb. 19, 2027</p>
<p>Reception Date: Feb. 18, 2027, 5-6 p.m., Dowd Lobby</p>`
const annual = '<h2><a href="/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/' + slug +
  '/#reference">Mayuko</a></h2>' + exhibition
const read = (html, overview = annual) => parseReception(html, slug, overview, '2026-12-15')
test('reception has independent timing and provenance, without copying the parent key', () => {
  const row = read(exhibition)
  assert.deepEqual([row.date,row.start,row.end], ['2027-02-18','17:00','18:00'])
  assert.equal(row.exhibitionId, 458168)
  assert.equal(row.occurrenceKey, undefined)
  const report = compareAnnouncements([row,row], [{...row,id:'candidate'}], now)
  assert.equal(report.records.length, 1)
  assert.deepEqual(report.records[0].candidates.map(row => row.id), ['candidate'])
})
for (const [from,to] of [['458168','123'],['2027','2028'],['Feb. 18','Jan. 4'],['5-6','5-4'],
  ['Dowd Lobby','Other'],['Details','Details</a><p>Postponed</p>'],['Details',exhibition]]) {
  test('reject reception drift: ' + from + ' to ' + to.slice(0,10),
    () => assert.throws(() => read(exhibition.replace(from,to))))
}

const source = {id:'test-club', page:'https://example.org'}
const series = {id:'workshops', firstDay:'2027-01-04', lastDay:'2027-03-19',
  exceptionsVerified:true, sourceUrl:'https://example.org/term'}
const event = {occurrenceId:'instance1', title:'Workshop', organizer:'Test club', sourceUrl:'https://example.org/one',
  startsAt:'2027-01-04T18:00:00-08:00', endsAt:'2027-01-04T19:00:00-08:00',
  location:'Room A', status:'scheduled', audience:'scu-students'}
const review = (events, overrides = {}) => normalizeOrganizerExport({
  version:1, provider:source.id, events, series:{...series,...overrides},
}, source, {approvedExport:true, now}).records

test('only listed instances, retaining identifiers across a reschedule and DST', () => {
  const [first] = review([event])
  const [moved, canceled] = review([{...event, startsAt:'2027-03-20T01:00:00Z', endsAt:'2027-03-20T02:00:00Z'},
    {...event, occurrenceId:'instance2', status:'canceled'}])
  assert.equal(moved.occurrenceKey, first.occurrenceKey)
  assert.equal(moved.seriesKey, first.seriesKey)
  assert.equal(moved.date, series.lastDay)
  assert.equal(moved.start, '18:00')
  assert.equal(moved.reviewState, 'awaiting-review')
  assert.ok(canceled.reasons.includes('canceled'))
  assert.deepEqual(review([]), [])
})

test('term evidence cannot supply missing timing, attendance or identity', () => {
  for (const overrides of [{exceptionsVerified:false},{lastDay:'2027-02-29'},{lastDay:'2027-12-31'},
    {sourceUrl:'https://other.example.org'}, {id:event.occurrenceId}]) assert.throws(() => review([event], overrides))
  assert.throws(() => review([event,event]))
  for (const changes of [{endsAt:null},{startsAt:null},{audience:null},{endsAt:'2027-01-05T02:00:00-08:00'}]) {
    assert.equal(review([{...event,...changes}])[0].reviewState,'held')
  }
  assert.ok(review([event], {firstDay:'2027-01-05'})[0].reasons.includes('outside-verified-term'))
})

test('the undated poster can flag disagreements but never complete missing fields', async () => {
  const matching = parseProfile(profile('Tuesday, 5:00-6:00 pm'), 'qpoca')
  assert.ok(!matching.reasons.includes('poster-conflict'))
  assert.ok(parseProfile(ksa,'ksa').reasons.includes('poster-conflict'))
  assert.ok(parseProfile(profile('Tuesday, 6:30-7:30 pm'),'vsa').reasons.includes('poster-conflict'))
  const offline = await collectSchedules('scu-mcc-profiles', {approvedRead:true, now,
    fetchImpl:async () => new Response('', {status:404})})
  assert.equal(offline.failures.length,16)
  assert.deepEqual(offline.historicalPoster.claims.qpoca, ['Tuesday','17:00','18:00'])
  assert.deepEqual(offline.profiles, [])
  assert.deepEqual(offline.records, [])
})

test('overview cannot supply the detail end or silently override it', () => {
  assert.equal(read(exhibition.replace('5-6','5')).end, null)
  const row = read(exhibition, annual.replace('5-6','5-7'))
  assert.ok(row.inWindow)
  assert.equal(compareAnnouncements([row], [], now).counts['correction-review'], 1)
  assert.throws(() => read(exhibition, annual.replace('Feb. 18','Feb. 17')))
  assert.throws(() => read(exhibition, annual + annual))
})
test('receipts require the safety reasons and reject surprise fields', () => {
  const row = parseProfile(ksa, 'csa')
  assert.ok(row.reasons.includes('linked-calendar-ownership-unverified'))
  for (const change of [{ reasons:[] }, { contact:'private' }, { claims:[{...row.claims[0], raw:'private'}] }]) {
    assert.throws(() => changedProfiles([], [{...row,...change}]))
  }
})

test('chronological receipts distinguish lost access, recovery and actual edits', async () => {
  const id = 'scu-mcc-profiles'
  const snapshot = await collectSchedules(id, { approvedRead:true, now,
    fetchImpl:async () => new Response(ksa, {headers:{'Content-Type':'text/html'}}) })
  const first = {version:1, published:0, checkedAt:now.toISOString(), results:[{id,status:'received',snapshot}]}
  const second = structuredClone(first)
  second.checkedAt = new Date(+now + 30000).toISOString()
  assert.throws(() => compareProfileReceipts(first, first))
  assert.throws(() => compareProfileReceipts(second, first))
  const next = second.results[0]
  next.snapshot.profiles.shift()
  assert.throws(() => compareProfileReceipts(first, second))
  next.status = 'partial'
  next.snapshot.failures.push('asa')
  next.snapshot.profiles[0].claims[0].start = '19:00'
  const rows = compareProfileReceipts(first, second)
  assert.equal(rows[0].status, 'source-unverified')
  assert.equal(rows[1].status, 'schedule-change-review')
  assert.equal(rows[2].status, 'unchanged')
  const failed = {...first, results:[{id,status:'failed'}]}
  assert.equal(compareProfileReceipts(failed, second)[1].status, 'newly-readable')
  assert.throws(() => compareProfileReceipts({...first, published:1}, second))
})

test('MCC accepts larger decoded profiles while bounding bodies and keeping the gallery limit', async () => {
  const padded = size => '<html>' + ' '.repeat(size - ksa.length) + ksa.slice(6)
  const result = await collectSchedules('scu-mcc-profiles', {
    approvedRead: true, now,
    fetchImpl: async url => {
      const body = url.endsWith('/togetherladiesincolor') ? padded(1_097_686)
        : url.endsWith('/hawaii') ? padded(2_462_202)
        : url.endsWith('/qpoca') ? padded(2_412_914).replace('7:20', '7;20')
        : url.endsWith('/asa') ? padded(3_000_001) : ksa
      // The transport length can understate the decoded HTML size.
      return new Response(body, { headers: { 'Content-Type': 'text/html', 'Content-Length': '50399' } })
    },
  })
  assert.deepEqual(result.failures, ['asa', 'qpoca'])
  assert.deepEqual(result.malformed, ['qpoca'])
  assert.equal(result.profiles.find(row => row.slug === 'hawaii')?.reviewState, 'held')
  assert.equal(result.profiles.find(row => row.slug === 'togetherladiesincolor')?.reviewState, 'held')
  assert.deepEqual(result.records, [])
  await assert.rejects(collectSchedules('scu-gallery-receptions', {
    approvedRead: true, now,
    fetchImpl: async () => new Response(padded(1_000_001), { headers: { 'Content-Type': 'text/html' } }),
  }), /Source response too large/)
})
