import { test } from 'node:test'
import { inspectAnnouncementReceipt } from './receiptHealth.mjs'
import { readFileSync } from 'node:fs'
import { collectClubSchedule } from './clubSchedule.mjs'
import { independentRoute } from './independentRoute.mjs'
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

const detail = read(exhibition)
const parentUrl = 'https://events.scu.edu/live/json/v2/events/id/' + detail.exhibitionId +
  '/response_fields/location,group_title,status,description,cost,event_types'
const parent = {
  id: detail.exhibitionId, title: detail.title.replace(/ Reception$/, ''), status: 1,
  is_canceled: null, is_all_day: 1, group_title: 'Arts &amp; Sciences',
  event_types: [' Open to the Public', 'Exhibits'],
  description: '<h2><a href="' + detail.issueUrl + '#reference">Artist</a></h2>' +
    exhibition.slice(exhibition.indexOf('<p>')) + '<p>private@example.org</p>',
}

async function collectGallery(data, { clock = now, html = exhibition, status = 200 } = {}) {
  const requests = []
  const result = await collectSchedules(detail.source, {
    approvedRead: true, now: clock,
    fetchImpl: async url => {
      if (url === detail.overviewUrl || url === detail.issueUrl) {
        return new Response((url === detail.overviewUrl ? annual : html) + '</html>', { headers: { 'Content-Type': 'text/html' } })
      }
      if (url.startsWith(detail.overviewUrl)) return new Response('', { status: 404 })
      requests.push(url)
      return Response.json({ meta: { type: 'events', total_results: 1, total_pages: 1, page: 1 }, data }, { status })
    },
  })
  assert.deepEqual(requests, [parentUrl])
  assert.doesNotMatch(JSON.stringify(result), /private@/)
  return result
}

test('a matching exhibition corroborates a held interval without supplying a reception identity', async () => {
  const { records: [row], failures } = await collectGallery([parent])
  assert.ok(!failures.some(name => name.startsWith(slug)))
  assert.deepEqual(row.publisherClaim, { sourceUrl: parentUrl, start: detail.start, end: detail.end })
  assert.deepEqual(row.reasons, detail.reasons)
  const report = compareAnnouncements([row], [], now)
  assert.equal(report.published, 0)
  assert.equal(report.records[0].occurrenceKey, null)
  assert.equal(report.records[0].linkedProviderId, undefined)
  assert.deepEqual(report.records[0].publisherClaim, row.publisherClaim)
  assert.equal(report.records[0].reviewState, 'held')
  const forged = { ...row, occurrenceKey: String(row.exhibitionId), linkedProviderId: String(row.exhibitionId) }
  const [review] = compareAnnouncements([forged], [], now).records
  assert.equal(review.occurrenceKey, null)
  assert.equal(review.linkedProviderId, undefined)
})

test('competing parent starts and ends stay separate through comparison and deferral', async () => {
  for (const clock of ['5:30-6', '5-6:30']) {
    const changed = { ...parent, description: parent.description.replace('5-6', clock) }
    const { records: [row] } = await collectGallery([changed])
    assert.equal(row.start, detail.start)
    assert.equal(row.end, detail.end)
    assert.ok(row.reasons.includes('publisher-time-conflict'))
    const [review] = compareAnnouncements([row], [], now).records
    assert.equal(review.match, 'correction-review')
    assert.equal(review.reviewState, 'held')
    assert.deepEqual(review.publisherClaim, { sourceUrl: parentUrl,
      start: clock.startsWith('5:30') ? '17:30' : '17:00', end: clock.endsWith('6:30') ? '18:30' : '18:00' })
    const deferred = await collectGallery([changed], { clock: new Date(+now - 90 * 86400000) })
    assert.deepEqual(deferred.records, [])
    assert.deepEqual(deferred.deferred[0].publisherClaim, row.publisherClaim)
    assert.ok(deferred.deferred[0].reasons.includes('publisher-time-conflict'))
  }
  const { records: [incomplete] } = await collectGallery([parent], { html: exhibition.replace('5-6', '5') })
  assert.equal(incomplete.end, null)
  assert.ok(incomplete.reasons.includes('end-unavailable'))
})

test('absent, canceled, malformed or unrelated parent evidence cannot remove the held detail', async () => {
  const change = (from, to) => [{ ...parent, description: parent.description.replace(from, to) }]
  for (const data of [[], [parent, parent], [{ ...parent, id: String(parent.id) }], [{ ...parent, status: 0 }],
    [{ ...parent, is_canceled: 1 }], [{ ...parent, event_types: [] }], [{ ...parent, title: 'Another exhibition' }],
    change(detail.issueUrl, 'https://example.org/'), change('#reference', '#wrong'), change('href=', 'data-href='),
    change('Artist', 'Cancelled'), change('Artist', 'Postponed'), change('2027', '2028'),
    change('Feb. 18', 'Feb. 19'), change('5-6', '5-4'), change('5-6', '5'),
    change('Dowd Lobby', 'Elsewhere'), null]) {
    const { records: [row], failures } = await collectGallery(data, { status: data ? 200 : 404 })
    assert.ok(failures.includes(slug + '-verification'))
    assert.equal(row.reviewState, 'held')
    assert.equal(row.publisherClaim, undefined)
    assert.ok(row.reasons.includes('publisher-check-required'))
    assert.deepEqual([row.start, row.end], [detail.start, detail.end])
    assert.equal(compareAnnouncements([row], [], now).records[0].match, 'correction-review')
  }
})

test('gallery comparison accepts only the matching public parent endpoint and valid times', async () => {
  const { records: [row] } = await collectGallery([parent])
  for (const change of [{ exhibitionId: 123 }, { issueUrl: 'https://example.org/show' }, { sourceUrl: 'https://example.org/show' },
    { publisherClaim: { ...row.publisherClaim, sourceUrl: parentUrl + '?private' } },
    { publisherClaim: { ...row.publisherClaim, end: row.start } }]) {
    const [review] = compareAnnouncements([{ ...row, ...change }], [], now).records
    assert.equal(review.publisherClaim, undefined)
    assert.equal(review.match, 'correction-review')
  }
})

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

const manifest = JSON.parse(readFileSync(new URL('../../data/campus-event-sources.json', import.meta.url)))
const schedule = key => manifest.sources.find(source => source.id === 'scu-' + key + '-schedule')
const weekend = schedule('family-weekend')
const card = '<p><strong>Winter Social</strong><br />Hosted by the Game Night Club<br />8:00pm-10:00pm @ Graham Hall, Commons</p>'
const panel = (id, day, content) => `<div id="d.en.${id}" class="default-accordion accordion-item ">
  <a href="#accordion-panel-${id}"><h3 class="default-accordion">${day}, 2027</h3></a>
  <div id="accordion-panel-${id}" class="collapse" role="tabpanel">${content}</div></div>`
const page = '<html><h1>Family Weekend 2027</h1>' + panel(11, 'Friday, February 19', card) + '</html>'
const readSchedule = (html, source = weekend, when = now) => collectClubSchedule(source, {
  approvedRead: true, now: when, fetchImpl: async (url, request) => {
    assert.equal(request.redirect, 'error')
    assert.equal(url, source.page)
    return new Response(html, { headers: { 'content-type': 'text/html' } })
  },
})

test('the club readers require both explicit approval and the registered publisher', async () => {
  for (const source of [weekend, schedule('abide'), schedule('nsbe')]) {
    assert.equal(independentRoute(source, { approved: true }), 'fixed-reader')
    assert.equal(independentRoute(source, { approved: true, transport: 'public-ics' }), null)
    await assert.rejects(collectClubSchedule(source), /Unapproved/)
    for (const change of [{ page: 'https://example.com/' }, { adapter: 'wrong' }, { id: 'qlusion' }]) {
      await assert.rejects(collectClubSchedule({ ...source, ...change }, { approvedRead: true }), /Unapproved/)
    }
  }
})

test('Family Weekend preserves host, date and room across heading and line break variants', async () => {
  const more = panel(12, 'Saturday, February 20', `
    <p><span><strong>Spring Market<br /></strong>Hosted by Barkada (Filipino Student Association)<br />5:30pm-8:30pm @ SCDI &amp; Courtyard</span></p>
    <p><strong>Afternoon Class</strong><br />Hosted by the CHAARG Women's Wellness Club<br />(Changing Health Attitudes &amp; Actions to Recreate Girls)<br />12:00pm-1:30pm @ Mission Gardens</p>
    <p><strong>Open House</strong><br />Hosted by the Office of Admission<br />5:00pm @ Library</p>
  `).replaceAll('h3', 'h2')
  const snapshot = await readSchedule(page.replace('</html>', more + '</html>'))
  assert.equal(snapshot.complete, false)
  assert.deepEqual(snapshot.profiles, [])
  assert.deepEqual(snapshot.records.map(row => [row.date, row.title, row.organizer, row.start, row.end, row.location]), [
    ['2027-02-19', 'Winter Social', 'Game Night Club', '20:00', '22:00', 'Graham Hall, Commons'],
    ['2027-02-20', 'Spring Market', 'Barkada (Filipino Student Association)', '17:30', '20:30', 'SCDI & Courtyard'],
    ['2027-02-20', 'Afternoon Class', "CHAARG Women's Wellness Club", '12:00', '13:30', 'Mission Gardens'],
  ])
  for (const row of snapshot.records) {
    assert.equal(row.reviewState, 'held')
    assert.equal(row.sourceUrl, weekend.page)
    assert.ok(row.reasons.includes('registration-review'))
  }
  const report = compareAnnouncements(snapshot.records, [{ ...snapshot.records[0], id: 'other' }], now)
  assert.equal(report.published, 0)
  assert.equal(report.counts['possible-duplicate'], 1)
  assert.equal(report.counts.unmatched, 2)
})

test('a fresh publisher read reflects changed places and hours without retaining an obsolete slot', async () => {
  const revised = page.replace('8:00pm', '7:45pm').replace('Graham Hall, Commons', 'Benson Center')
  const { records } = await readSchedule(revised)
  assert.deepEqual(records.map(row => [row.start, row.location]), [['19:45', 'Benson Center']])
  const before = await readSchedule(revised, weekend, new Date('2027-02-20T03:44:00Z'))
  const after = await readSchedule(revised, weekend, new Date('2027-02-20T03:45:00Z'))
  assert.equal(before.records.length, 1)
  assert.deepEqual(after.records, [])
})

test('ambiguous, cancelled, incomplete or stale schedules never become clean zero results', async () => {
  for (const bad of [
    page.replace('Friday', 'Saturday'), page.replace('February 19', 'February 31'),
    page.replace('Weekend 2027', 'Weekend 2026'), page.replace('panel-11', 'panel-12'),
    page.replace('8:00pm-', ''), page.replace('8:00pm', '8;00pm'), page.replace('8:00pm', '8:00'),
    page.replace('10:00pm', '1:00am'), page.replace('Commons', 'TBD'),
    page.replace('Winter', 'Postponed'), page.replace('Winter', 'Canceled'), page.replace('Winter', 'Rescheduled'),
    page.replace('Winter', 'a@example.org'), page.replace('Winter', '<del>Old</del>'),
    page.replace('Winter', 'Call (408) 555-0100'), page.replace('Commons', 'To Be Announced'),
    page.replace('</p>', '<br />(Sold out)</p>'), page.replace('</p>', '<br />(Venue changed)</p>'),
    page.replace(card, '<section hidden>' + card + '</section>'), page.replace(card, '<template>' + card + '</template>'),
    page.replace('</html>', ''), page.replace(card, card + card.replace('8:00pm', '9:00pm')),
    page.replace(card, '<!--' + card + '-->'), page.replace(card, '<script>' + card + '</script>'),
    page.replace('</html>', card.replace('Winter Social', 'Unbound') + '</html>'),
  ]) await assert.rejects(readSchedule(bad), Error, bad)
  await assert.rejects(readSchedule(page, weekend, new Date('2028-01-01T10:00Z')), /edition/)
})

test('weekly claims retain missing ends and terms without creating any dated event', async () => {
  const bible = '<html><h2>Weekly Bible Study and Fellowship starting Fall 2026.</h2><h3>Fridays 6:30 - 9:00 PM @ Graham 163</h3></html>'
  const chapter = "<html><h2>General Body Meetings</h2><h3>Monday's @ 7:15 PM in Graham 164</h3></html>"
  const a = await readSchedule(bible, schedule('abide'))
  const b = await readSchedule(chapter, schedule('nsbe'))
  assert.deepEqual([...a.records, ...b.records], [])
  assert.deepEqual([a, b].map(({ profiles: [row] }) => [row.startingTerm, row.weekday, row.start, row.end, row.location, row.reviewState]), [
    ['Fall 2026', 'Friday', '18:30', '21:00', 'Graham 163', 'held'],
    [null, 'Monday', '19:15', null, 'Graham 164', 'held'],
  ])
  assert.ok(b.profiles[0].reasons.includes('end-unavailable'))
  await assert.rejects(readSchedule(bible.replace('6:30', '6;30'), schedule('abide')))
  await assert.rejects(readSchedule(chapter.replace('Graham 164', 'TBD'), schedule('nsbe')))
  await assert.rejects(readSchedule(chapter + chapter, schedule('nsbe')))
  await assert.rejects(readSchedule(chapter.replace('<html>', '<html>No meetings this week'), schedule('nsbe')))
})


test('a saved schedule cannot relabel sources, skip holds or add contact fields in review', async () => {
  const snapshot = await readSchedule(page)
  const inspect = value => inspectAnnouncementReceipt({
    version: 1, checkedAt: now.toISOString(), published: 0,
    results: [{ id: weekend.id, status: 'received', snapshot: value }],
  }, manifest, now)[0]
  assert.equal(inspect(snapshot).usable, true)
  const [row] = snapshot.records
  for (const change of [
    { source: 'scu-nsbe-schedule' }, { provider: 'scu-acm-calendar' }, { sourceUrl: 'https://example.org/' },
    { listedCalendar: 'Unrelated' }, { reviewState: 'approved' }, { reasons: [] }, { title: 'Call (408) 555-0100' },
    { organizer: 'Unverified' }, { location: null }, { start: '7:00' }, { date: '2027-02-29' },
  ]) {
    const check = inspect({ ...snapshot, records: [{ ...row, ...change }] })
    assert.equal(check.usable, false)
    assert.equal(check.health.status, 'invalid-receipt')
  }
  assert.equal(inspect({ ...snapshot, source: 'scu-nsbe-schedule' }).usable, false)
  assert.equal(inspect({ ...snapshot, records: [row, row] }).usable, false)
})
