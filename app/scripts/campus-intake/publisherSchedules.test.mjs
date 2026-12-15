import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseProfile, parseReception, changedProfiles, collectSchedules } from './publisherSchedules.mjs'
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
test('reception has independent timing and provenance, without copying the parent key', () => {
  const row = parseReception(exhibition, slug)
  assert.deepEqual([row.date,row.start,row.end], ['2027-02-18','17:00','18:00'])
  assert.equal(row.exhibitionId, 458168)
  assert.equal(row.occurrenceKey, undefined)
  const report = compareAnnouncements([row,row], [{...row,id:'candidate'}], now)
  assert.equal(report.records.length, 1)
  assert.deepEqual(report.records[0].candidates.map(row => row.id), ['candidate'])
})
for (const [from,to] of [['458168','123'],['2027','2028'],['Feb. 18','Jan. 4'],['5-6','5-4'],
  ['5-6','5'],['Dowd Lobby','Other'],['Details','Details</a><p>Postponed</p>'],['Details',exhibition]]) {
  test('reject reception drift: ' + from + ' to ' + to.slice(0,10),
    () => assert.throws(() => parseReception(exhibition.replace(from,to),slug)))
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
