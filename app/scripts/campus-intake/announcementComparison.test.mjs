import { test } from 'node:test'
import { createHmac } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { compareAnnouncements } from './announcementComparison.mjs'

const now = new Date('2026-12-01T08:00:00Z')
const card = {
  source: 'scu-acmw-archive', issueUrl: 'https://mailchi.mp/012345abcdef/fixture',
  title: 'Gingerbread Social', date: '2026-12-02', start: '18:00', end: '19:00', location: 'Kenna 102',
  reviewState: 'held', reasons: ['duplicate-review-required'],
}
const event = {
  id: 'existing', title: 'General Workshop', date: card.date, start: card.start, end: card.end,
  location: card.location, hostName: 'ACM',
}

test('offers newsletter details for review while preserving the existing event identity', () => {
  const report = compareAnnouncements([card, { ...card }], [event], now)
  assert.equal(report.published, 0)
  assert.equal(report.records.length, 1)
  const [result] = report.records
  assert.equal(result.match, 'detail-review')
  assert.equal(result.candidates[0].id, 'existing')
  assert.equal(result.candidates[0].title, 'General Workshop')
  assert.equal(result.title, 'Gingerbread Social')
})

test('repeat posts retain their links and do not amplify the candidate count', () => {
  const reminder = { ...card, issueUrl: 'https://mailchi.mp/abcdef012345/reminder' }
  const report = compareAnnouncements([card, reminder, reminder], [event], now)
  assert.equal(report.counts['detail-review'], 1)
  assert.deepEqual(report.records[0].evidenceUrls, [card.issueUrl, reminder.issueUrl])
})

test('repeating and reordering source evidence leaves match counts and candidate identities invariant', () => {
  const base = Array.from({ length: 40 }, (_, i) => ({
    ...card,
    occurrenceKey: 'club:' + i,
    date: '2026-12-' + String(2 + i % 20).padStart(2, '0'),
    title: 'Workshop ' + i,
  }))
  const catalog = base.filter((_, i) => i % 3 === 0).map(row => ({ ...row, id: row.occurrenceKey }))
  const expected = compareAnnouncements(base, catalog, now)
  const expanded = base.flatMap(row => [row, row, {
    ...row, issueUrl: 'https://mailchi.mp/abcdef012345/reminder',
  }]).reverse()
  const compared = compareAnnouncements(expanded, catalog.toReversed(), now)
  const matches = report => report.records.map(row => [row.occurrenceKey, row.match,
    row.candidates.map(candidate => candidate.id).sort()]).sort((a, b) => a[0].localeCompare(b[0]))
  assert.deepEqual(compared.counts, expected.counts)
  assert.deepEqual(matches(compared), matches(expected))
  assert.equal(compared.published, 0)
})

test('a moved or canceled occurrence stays tied to evidence for the old slot', () => {
  const initial = { ...card, occurrenceKey: 'club:1' }
  const moved = { ...initial, start: '20:00', end: '21:00' }
  const canceled = { ...moved, start: null, reasons: ['canceled'] }
  const report = compareAnnouncements([initial, moved, canceled], [event], now)
  assert.deepEqual(report.records.map(row => row.match), ['cancellation-review', 'correction-review', 'correction-review'])
  assert.ok(report.records.every(row => row.relatedCandidates[0].id === event.id))
  assert.ok(report.records.every(row => row.reasons.includes('source-record-conflict')))
  assert.equal(report.published, 0)
})

test('handles conflicts, missing starts, unconfirmed ends and cancellations', () => {
  assert.equal(compareAnnouncements([card], [event, { ...event, id: 'another' }], now).records[0].match, 'ambiguous')
  assert.equal(compareAnnouncements([{ ...card, start: null }], [event], now).records[0].match, 'schedule-review')
  assert.equal(compareAnnouncements([{ ...card, reasons: ['canceled'] }], [event], now).records[0].match, 'cancellation-review')
  const titled = { ...event, title: card.title }
  assert.equal(compareAnnouncements([card], [titled], now).records[0].match, 'possible-duplicate')
  assert.equal(compareAnnouncements([card], [{ ...titled, endAssumed: true }], now).records[0].match, 'detail-review')
  assert.equal(compareAnnouncements([card], [], now).records[0].match, 'unmatched')
  assert.deepEqual(compareAnnouncements([{ ...card, issueUrl: card.issueUrl + '?id=private' }], [], now).records, [])
  assert.throws(() => compareAnnouncements([card], [{ id: 'bad' }], now), /Invalid catalog/)
})

test('the intake command accepts a signed approved delivery and refuses a changed envelope', t => {
  const dir = mkdtempSync(join(tmpdir(), 'announcement-review-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  function input(name, value) {
    const path = join(dir, name)
    writeFileSync(path, JSON.stringify(value))
    return path
  }
  const secret = 'fixture-signing-key-only-for-this-test'
  const sources = input('sources.json', [{
    id: 'fixture-club', reuseApproved: true, publicOrigins: ['https://example.org'],
  }])
  const envelope = JSON.stringify({
    version: 1, sourceId: 'fixture-club', deliveryId: 'private-receipt', issuedAt: new Date().toISOString(),
    blocks: [
      ['Event: Social', 'Organizer: Fixture Club', 'Location: Kenna 102',
        'Starts: 2030-12-02T18:00:00-08:00', 'Ends: unknown', 'Audience: scu-students',
        'Status: scheduled', 'Event ID: fixture-1', 'Public URL: https://example.org/events/social'].join('\n'),
    ],
  })
  const signature = 'sha256=' + createHmac('sha256', secret).update(envelope).digest('hex')
  const catalog = input('catalog.json', [])
  const runner = fileURLToPath(new URL('../review-club-announcements.mjs', import.meta.url))
  const run = gateway => execFileSync(process.execPath, [runner, '--catalog', catalog, '--sources', sources, '--gateway', gateway],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, SIDEQUEST_ANNOUNCEMENT_GATEWAY_KEY: secret } })
  const result = run(input('delivery.json', { envelope, signature }))
  assert.equal(JSON.parse(result).records[0].match, 'unmatched')
  assert.equal(JSON.parse(result).published, 0)
  assert.doesNotMatch(result, /private-receipt/)
  assert.throws(() => run(input('changed.json', { envelope: envelope + ' ', signature })), /Announcement review failed/)
  const batch = [{ envelope, signature }, { envelope, signature }]
  assert.equal(JSON.parse(run(input('batch.json', batch))).records.length, 1)
})

test('organizer conflicts survive comparison and overnight times cannot match a same-day event', () => {
  const row = { ...card, occurrenceKey: 'club:1', title: event.title }
  const conflicts = compareAnnouncements(['SWE', 'ACM'].map(listedCalendar => ({ ...row, listedCalendar })), [event], now)
  assert.equal(conflicts.counts['correction-review'], 2)
  assert.deepEqual(conflicts.records.map(r => r.organizer).sort(), ['ACM', 'SWE'])
  const overnight = { ...row, reasons: ['outside-same-day-contract'], endEpochSeconds: 1796353200 }
  const [result] = compareAnnouncements([overnight], [event], now).records
  assert.equal(result.match, 'schedule-review')
  assert.equal(result.endEpochSeconds, overnight.endEpochSeconds)
})

test('a renamed room can surface a review lead only with corroborating time, building and title', () => {
  const notice = { ...card, title: 'Humanities Brown Bag Talk', location: 'Learning Commons 129 / Viewing Room A' }
  const listing = { ...event, title: 'Brown Bag in the Humanities', location: 'Learning Commons Viewing and Taping A' }
  const [lead] = compareAnnouncements([notice], [listing], now).records
  assert.equal(lead.match, 'detail-review')
  assert.equal(lead.candidates[0].location, listing.location)
  assert.equal(lead.location, notice.location)
  for (const change of [{ start: '18:01' }, { end: '19:30' }, { endAssumed: true },
    { title: 'Club Meeting' }, { location: 'Benson 105' }]) {
    assert.equal(compareAnnouncements([notice], [{ ...listing, ...change }], now).records[0].match, 'unmatched')
  }
})

test('generic room and club words alone cannot link unrelated meetings', () => {
  const notice = { ...card, title: 'Robotics Club Meeting', location: 'Kenna Hall Room 102' }
  const listing = { ...event, title: 'Pottery Club Meeting', location: 'Lucas Hall Room 102' }
  assert.equal(compareAnnouncements([notice], [listing], now).records[0].match, 'unmatched')
})

test('scheduled comparison includes failures outside its scope and rejects unreliable catalogs', t => {
  const dir = mkdtempSync(join(tmpdir(), 'scheduled-review-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const runner = fileURLToPath(new URL('../review-club-announcements.mjs', import.meta.url))
  const snapshot = join(dir, 'receipt.json')
  const catalog = join(dir, 'catalog.json')
  const availability = join(dir, 'availability.json')
  writeFileSync(snapshot, JSON.stringify({
    version: 1, checkedAt: new Date().toISOString(), results: [
      { id: 'scu-acmw-archive', status: 'partial', snapshot: { records: [card] } },
      { id: 'sjsu-concerts-scu', status: 'failed' },
      { id: 'scu-sps-calendar', status: 'received', snapshot: { records: [{ ...card, title: 'Outside comparison' }] } },
      { id: 'private@example.org', status: 'failed' },
    ],
  }))
  function run(rows, health = { unavailable: [] }) {
    writeFileSync(catalog, JSON.stringify(rows))
    writeFileSync(availability, JSON.stringify(health))
    return execFileSync(process.execPath, [runner, '--catalog', catalog, '--snapshot', snapshot, '--availability', availability],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  }
  const output = run([event])
  assert.doesNotMatch(output, /private@example|Outside comparison/)
  const report = JSON.parse(output)
  assert.equal(report.published, 0)
  assert.equal(report.records.length, 1)
  assert.deepEqual(report.sourceHealth.map(r => [r.source, r.status, r.compared, r.candidates]), [
    ['scu-acmw-archive', 'partial', true, 1], ['sjsu-concerts-scu', 'unavailable', false, null],
    ['scu-sps-calendar', 'received', false, 1], ['unknown', 'unavailable', false, null],
  ])
  for (const health of [{}, null, { unavailable: ['SCU official calendar'] }]) {
    assert.throws(() => run([event], health), /Announcement review failed/)
  }
  for (const rows of [[], [event, { ...event, id: event.id.toUpperCase() }], [{ ...event, date: '2027-02-29' }],
    [{ ...event, end: event.start }], [{ ...event, end: '25:00' }], [{ ...event, location: ' ' }]]) {
    assert.throws(() => run(rows), /Announcement review failed/)
  }
})

test('invalid schedule evidence cannot become a match or an unmatched lead', () => {
  for (const data of [{date:'2027-02-29'}, {date:'2026-04-31'}, {date:[card.date]}, {start:[card.start]},
    {end:[card.end]}, {end:'25:00'}, {end:'18:00'}, {end:'17:59'}, {end:''}]) {
    for (const catalog of [[], [event]]) {
      const [row] = compareAnnouncements([{...card, ...data}], catalog, now).records
      assert.equal(row.match, 'schedule-review')
      assert.deepEqual(row.candidates, [])
    }
  }
  assert.equal(compareAnnouncements([{...card, end:null}], [], now).records[0].end, null)
})

test('impossible evidence dates cannot be unmatched occurrence leads', () => {
  for (const date of ['2027-02-29', '2027-02-30', '2027-13-01']) {
    const [result] = compareAnnouncements([{ ...card, date }], [], now).records
    assert.equal(result.match, 'schedule-review')
    assert.equal(result.date, null)
    assert.ok(result.reasons.includes('invalid-date'))
  }
})

test('malformed or non-positive end times remain held without invented ends', () => {
  for (const end of ['17:00', '18:00', '25:00', ['19:00']]) {
    const [result] = compareAnnouncements([{ ...card, end }], [event], now).records
    assert.equal(result.match, 'schedule-review')
    assert.equal(result.end, null)
    assert.ok(result.reasons.includes('invalid-interval'))
    assert.equal(result.candidates.length, 0)
  }
})

test('direct comparator rejects impossible catalog dates', () => {
  assert.throws(() => compareAnnouncements([card], [{ ...event, date: '2027-02-30' }], now), /Invalid catalog/)
})

test('malformed evidence field types cannot crash comparison or enter an exact slot', () => {
  const records = [{ ...card, date: [card.date] }, { ...card, start: [card.start] }, card]
  const report = compareAnnouncements(records, [{ ...event, title: card.title }], now)
  assert.equal(report.counts['schedule-review'], 2)
  assert.equal(report.counts['possible-duplicate'], 1)
  assert.equal(report.records.find(row => row.match === 'possible-duplicate').candidates[0].id, event.id)
  assert.equal(report.published, 0)
})

test('calendar evidence is compared separately and cannot suppress valid announcement results', async t => {
  const { readFileSync } = await import('node:fs')
  const { expectedIcsRuntimeId } = await import('./calendarComparison.mjs')
  const { normalizeOrganizerExport } = await import('./organizerExport.mjs')
  const { campusParts } = await import('./normalize.mjs')
  const registry = JSON.parse(readFileSync(new URL('../../data/campus-event-sources.json', import.meta.url), 'utf8'))
  const source = registry.sources.find(row => row.id === 'scu-ai-kitchen-calendar')
  const checked = new Date(Date.now() - 1000)
  const start = new Date(Math.floor((+checked + 7 * 86400000) / 86400000) * 86400000 + 21 * 3600000)
  const end = new Date(+start + 3600000)
  const item = { occurrenceId: 'fixture@google.com', title: 'Fixture calendar workshop', location: 'Williman Room',
    organizer: source.name, sourceUrl: source.calendarUrl, status: 'scheduled',
    startsAt: start.toISOString().replace('.000', ''), endsAt: end.toISOString().replace('.000', '') }
  const normalized = normalizeOrganizerExport({ version: 1, provider: source.id, events: [item] },
    { ...source, page: source.calendarUrl }, { approvedExport: true, now: checked })
  const record = { ...normalized.records[0], occurrenceKey: source.id + ':ical:' + item.occurrenceId,
    sourceUrl: source.calendarUrl, reviewState: 'held', reasons: [...normalized.records[0].reasons, 'attendance-and-host-review', 'source-identity-review'] }
  const calendar = { id: source.id, status: 'received', snapshot: { ...normalized, records: [record], transport: 'public-ics',
    feedUrl: 'https://calendar.google.com/calendar/ical/' + encodeURIComponent(source.calendarId) + '/public/basic.ics',
    omitted: { seriesOrRepeatedUid: 0, unverifiedStart: 0, outsideWindow: 0, other: 0 } } }
  const listing = { id: expectedIcsRuntimeId(source.id, item.occurrenceId, +start / 1000), title: item.title,
    location: item.location, date: record.date, start: record.start, end: record.end }
  const announcement = { id: 'scu-acmw-archive', status: 'received', snapshot: { records: [{ ...card,
    date: campusParts(start).date, start: '10:00', end: '11:00' }] } }
  const receipt = { version: 1, published: 0, checkedAt: checked.toISOString(), results: [announcement, calendar] }
  const dir = mkdtempSync(join(tmpdir(), 'calendar-review-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const catalogPath = join(dir, 'catalog.json'), snapshotPath = join(dir, 'snapshot.json'), availability = join(dir, 'availability.json')
  writeFileSync(catalogPath, JSON.stringify([listing]))
  writeFileSync(availability, JSON.stringify({ unavailable: [] }))
  const runner = fileURLToPath(new URL('../review-club-announcements.mjs', import.meta.url))
  function run(input, previous) {
    writeFileSync(snapshotPath, JSON.stringify(input))
    return JSON.parse(execFileSync(process.execPath, [runner, '--catalog', catalogPath, '--snapshot', snapshotPath,
      '--availability', availability, ...(previous ? ['--previous', previous] : [])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }))
  }
  const baseline = run({ ...receipt, results: [announcement] })
  const report = run(receipt)
  assert.deepEqual(report.records, baseline.records)
  assert.deepEqual(report.counts, baseline.counts)
  assert.equal(report.calendarReview.counts['runtime-id-match'], 1)
  assert.equal(report.calendarReview.sources[0].records[0].existingId, listing.id)
  assert.equal(report.published, 0)
  assert.equal(report.calendarHistory.status, 'baseline-not-supplied')
  const previousPath = join(dir, 'previous.json')
  const older = structuredClone(receipt)
  older.checkedAt = new Date(+checked - 3600000).toISOString()
  older.results[1].snapshot.checkedAt = older.checkedAt
  older.results[1].snapshot.records[0].checkedAt = older.checkedAt
  writeFileSync(previousPath, JSON.stringify(older))
  assert.equal(run(receipt, previousPath).calendarHistory.sources[0].unchanged, 1)
  writeFileSync(previousPath, 'null')
  assert.equal(run(receipt, previousPath).calendarHistory.status, 'baseline-incompatible')
  const missing = run(receipt, join(dir, 'missing.json'))
  assert.equal(missing.calendarHistory.status, 'baseline-unreadable')
  assert.deepEqual(missing.records, baseline.records)
  const legacy = { ...receipt }; delete legacy.published
  assert.deepEqual(run(legacy).calendarReview, { status: 'invalid-receipt', published: 0 })
  record.sourceUrl = 'https://example.invalid/private'
  const invalid = run(receipt)
  assert.equal(invalid.calendarReview.sources[0].status, 'invalid-receipt')
  assert.deepEqual(invalid.records, baseline.records)
})

test('explicit Engineering links corroborate current catalog IDs without equating competing slots', () => {
  const linkedId = 'da2f880c-2a83-8d1a-8c04-00000000007b'
  const notice = { ...card, source: 'scu-engineering-newsletter', linkedProviderId: '123',
    issueUrl: 'https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/' }
  const moved = { ...event, id: linkedId, title: notice.title, start: '17:00', end: '18:00' }
  const [row] = compareAnnouncements([notice], [moved], now).records
  assert.equal(row.linkedCatalogId, linkedId)
  assert.equal(row.match, 'detail-review')
  assert.equal(row.candidates[0].id, linkedId)
  assert.equal(compareAnnouncements([notice], [moved, event], now).records[0].match, 'ambiguous')
  assert.equal(compareAnnouncements([notice, {...notice, start: '17:00', end: '18:00'}], [moved], now).counts['correction-review'], 2)
  assert.equal(compareAnnouncements([{...notice, reasons: ['invalid-interval'], end: null}], [moved], now).records[0].match, 'schedule-review')
})

test('separate ticket pages do not collapse into one occurrence review', () => {
  const notice = { ...card, source: 'scu-presents-dance', end: null, occurrenceKey: null,
    sourceUrl: 'https://scupresents.scu.edu/event/first-show' }
  const rows = compareAnnouncements([notice, {...notice, sourceUrl: 'https://scupresents.scu.edu/event/second-show'}], [], now).records
  assert.equal(rows.length, 2)
  assert.ok(rows.every(row => row.end === null && row.match === 'unmatched'))
})

test('CLI includes all three publisher projections without inventing ticket end times', t => {
  const dir = mkdtempSync(join(tmpdir(), 'publisher-projection-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  const checkedAt = new Date().toISOString()
  const future = new Date(Date.now() + 86400000 * 7).toISOString().slice(0,10)
  const common = { checkedAt, title: 'Fixture event', location: 'Fixture hall', date: future, start: '14:00', end: '15:00' }
  const engineering = 'scu-engineering-newsletter', concert = 'sjsu-concerts-scu', dance = 'scu-presents-dance'
  const rows = [
    [engineering, {...common, source: engineering, reviewState: 'awaiting-review', issueUrl: 'https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/', contact: 'private@example.invalid'}],
    [concert, {...common, provider: concert, reviewState: 'held', sourceUrl: 'https://events.sjsu.edu/event/fixture', providerId: '321', occurrenceKey: concert + ':321', reasons: []}],
    [dance, {...common, source: dance, reviewState: 'held', sourceUrl: 'https://scupresents.scu.edu/event/fixture'}],
  ]
  const snapshot = join(dir, 'receipt.json'), catalog = join(dir, 'catalog.json')
  writeFileSync(catalog, JSON.stringify([{...event, date: future}]))
  const receipt = { version: 1, published: 0, checkedAt, results: rows.map(([id, row]) => ({
    id, status: 'received', snapshot: { provider: id, checkedAt, records: [row] }
  })) }
  writeFileSync(snapshot, JSON.stringify(receipt))
  const runner = fileURLToPath(new URL('../review-club-announcements.mjs', import.meta.url))
  const run = () => JSON.parse(execFileSync(process.execPath, [runner, '--catalog', catalog, '--snapshot', snapshot], {encoding:'utf8'}))
  const report = run()
  assert.equal(report.published, 0)
  assert.equal(report.records.length, 3)
  assert.equal(report.records.find(row => row.source === dance).end, null)
  assert.ok(report.sourceHealth.every(row => row.compared && row.projected === 1))
  assert.doesNotMatch(JSON.stringify(report), /private@example/)
  receipt.results[0].snapshot.provider = 'wrong-source'
  writeFileSync(snapshot, JSON.stringify(receipt))
  const partial = run()
  assert.equal(partial.records.length, 2)
  assert.equal(partial.sourceHealth[0].projectionStatus, 'invalid-receipt')
})

test('theatre and music outside the live horizon are review leads rather than missing live listings', () => {
  const notice = { ...card, source: 'scu-presents-theatre-music', end: null, occurrenceKey: null,
    sourceUrl: 'https://scupresents.scu.edu/event/first-show', reasons: ['outside-runtime-window'] }
  const rows = compareAnnouncements([notice, {...notice, sourceUrl: 'https://scupresents.scu.edu/event/second-show'}], [], now).records
  assert.equal(rows.length, 2)
  assert.ok(rows.every(row => row.end === null && row.match === 'schedule-review'))
})

test('ticket page corroborates a live show with a normalized venue and unknown end', () => {
  const url = 'https://scupresents.scu.edu/event/fixture-show'
  const notice = { ...card, source:'scu-presents-theatre-music', sourceUrl:url,
    title:'Fixture show', location:'Louis B. Mayer', end:null }
  const listing = { ...event, id:'da2f880c-2a83-8d1a-8c05-123456abcdef',
    hostName:'SCU Presents', description:'Tickets from box office.\nCalendar: ' + url,
    title:notice.title, location:'Louis B. Mayer Theatre', endAssumed:true }
  const report = compareAnnouncements([notice], [listing], now)
  assert.equal(report.records[0].match, 'detail-review')
  assert.deepEqual(report.records[0].ticketCatalogIds, [listing.id])
  assert.equal(report.records[0].candidates[0].end, null)
  assert.equal(report.published, 0)
  const moved = { ...listing, start:'20:00', end:'21:00' }
  assert.equal(compareAnnouncements([notice],[moved],now).records[0].match,'detail-review')
  const other = { ...listing, id:'da2f880c-2a83-8d1a-8c05-abcdef123456' }
  assert.equal(compareAnnouncements([notice],[listing,other],now).records[0].match,'ambiguous')
  assert.equal(compareAnnouncements([{...notice,sourceUrl:url+'-second'}],[listing],now).records[0].match,'unmatched')
  assert.equal(compareAnnouncements([{...notice,start:'25:00'}],[listing],now).records[0].match,'schedule-review')
})

test('a department card at Mayer can account for a held ticket without using the assumed end', () => {
  const notice = { ...card, source: 'scu-presents-dance', sourceUrl: 'https://scupresents.scu.edu/event/fixture',
    title: 'Fixture 2027', location: 'Louis B. Mayer', end: null }
  const official = { ...event, id: 'da2f880c-2a83-8d1a-8c04-00000000007b', title: notice.title,
    description: 'Show.\nSource: https://events.scu.edu/arts-and-sciences/event/123-fixture',
    location: 'Louis B. Mayer Theatre', endAssumed: true }
  const second = { ...official, id: 'da2f880c-2a83-8d1a-8c04-00000000007c',
    description: 'Show.\nSource: https://events.scu.edu/event/124-fixture' }
  const compare = (events, row = notice) => compareAnnouncements([row], events, now).records[0]
  const discussion = { ...second, title: 'Arts Series - Fixture 2027 Post-Show Discussion' }
  for (const title of [notice.title, 'Arts Series - Fixture 2027']) {
    const result = compare([discussion, { ...official, title }])
    assert.equal(result.match, 'detail-review')
    assert.equal(result.reviewState, 'held')
    assert.deepEqual(result.candidates.map(row => [row.id, row.end]), [[official.id, null]])
    assert.equal(result.ticketCatalogIds, undefined)
    assert.equal(result.end, null)
  }
  assert.equal(compare([official, second]).match, 'ambiguous')
  const occupant = { ...event, location: notice.location }
  const conflict = compare([occupant, official])
  assert.equal(conflict.match, 'ambiguous')
  assert.deepEqual(conflict.candidates.map(row => row.id).sort(), [occupant.id, official.id].sort())
  for (const change of [{ id: 'manual' }, { description: second.description }, { date: '2026-12-03' },
    { start: '18:01' }, { location: 'Louis B. Mayer Theatre Lobby' }, { title: 'Other performance' }]) {
    assert.equal(compare([{ ...official, ...change }]).match, 'unmatched')
  }
  assert.equal(compare([official], { ...notice, source: card.source }).match, 'unmatched')
  assert.equal(compare([official], { ...notice, sourceUrl: card.issueUrl }).match, 'unmatched')
})

test('scheduled comparison isolates stale, duplicate and contradictory publisher receipts', t => {
  const dir = mkdtempSync(join(tmpdir(), 'receipt-health-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const snapshot = join(dir, 'receipt.json'), catalog = join(dir, 'catalog.json')
  writeFileSync(catalog, JSON.stringify([event]))
  const runner = fileURLToPath(new URL('../review-club-announcements.mjs', import.meta.url))
  const checkedAt = new Date().toISOString()
  const first = { id:'scu-acmw-archive', status:'received', snapshot:{records:[card]} }
  const other = { id:'scu-cah-archive', status:'received', snapshot:{records:[{...card,source:'scu-cah-archive'}]} }
  function run(results, stamp=checkedAt) {
    writeFileSync(snapshot, JSON.stringify({version:1,published:0,checkedAt:stamp,results}))
    return JSON.parse(execFileSync(process.execPath,[runner,'--catalog',catalog,'--snapshot',snapshot],{encoding:'utf8'}))
  }
  assert.equal(run([first,other]).records.length,2)
  const duplicate=run([first,{...first},other])
  assert.equal(duplicate.records.length,1)
  assert.deepEqual(duplicate.sourceHealth.map(row=>row.status),['duplicate-receipt','duplicate-receipt','received'])
  const invalid=run([{...first,checkedAt:'private@example.invalid'},other])
  assert.equal(invalid.records.length,1)
  assert.equal(invalid.sourceHealth[0].status,'invalid-receipt')
  assert.doesNotMatch(JSON.stringify(invalid),/private@example/)
  const stale=run([first,other],new Date(Date.now()-7*3600000).toISOString())
  assert.equal(stale.records.length,0)
  assert.ok(stale.sourceHealth.every(row=>row.status==='stale-receipt'&&!row.compared))
})

test('correction warnings on repeated notices take precedence in either order', () => {
  const listing = { ...event, title: card.title }
  for (const reason of ['superseded-page-review', 'publisher-time-conflict', 'publisher-check-required',
    'reception-conflict', 'source-record-conflict', 'status-review']) {
    const warning = { ...card, issueUrl: 'https://mailchi.mp/abcdef012345/warning', reasons: [reason] }
    for (const notices of [[card, warning], [warning, card]]) {
      for (const catalog of [[], [listing]]) {
        const report = compareAnnouncements(notices, catalog, now)
        assert.equal(report.records.length, 1)
        const [row] = report.records
        assert.equal(row.match, 'correction-review', reason)
        assert.ok(row.reasons.includes(reason))
        assert.deepEqual(row.evidenceUrls.toSorted(), [card.issueUrl, warning.issueUrl].toSorted())
        assert.deepEqual(row.candidates.map(candidate => candidate.id), catalog.map(entry => entry.id))
        assert.equal(report.counts['correction-review'], 1)
        assert.equal(report.published, 0)
      }
    }
  }
})

test('invalid and overnight interval warnings prevent a same-day match in either order', () => {
  const listing = { ...event, title: card.title }
  for (const initial of [card, { ...card, occurrenceKey: 'club:warning' }]) {
    for (const reason of ['outside-same-day-contract', 'invalid-interval']) {
      const warning = { ...initial, issueUrl: 'https://mailchi.mp/abcdef012345/warning', reasons: [reason] }
      for (const notices of [[initial, warning], [warning, initial]]) {
        const report = compareAnnouncements(notices, [listing], now)
        assert.equal(report.records.length, 1)
        const [row] = report.records
        assert.equal(row.match, 'schedule-review', reason)
        assert.deepEqual(row.candidates, [])
        assert.ok(row.reasons.includes(reason))
        if (reason === 'invalid-interval') assert.equal(row.end, null)
      }
    }
  }
})

test('a repeated out-of-window notice cannot become an unmatched live lead', () => {
  const warning = { ...card, issueUrl: 'https://mailchi.mp/abcdef012345/warning',
    reasons: ['outside-runtime-window'] }
  for (const notices of [[card, warning], [warning, card]]) {
    const report = compareAnnouncements(notices, [], now)
    assert.equal(report.records.length, 1)
    assert.equal(report.records[0].match, 'schedule-review')
    assert.equal(report.counts.unmatched, 0)
  }
})
