import test from 'node:test'
import assert from 'node:assert/strict'
import { projectPublisherRecords } from './publisherReviewProjection.mjs'
import { parseEngineeringNewsletter } from './newsletter.mjs'
import { compareAnnouncements } from './announcementComparison.mjs'
const checkedAt = '2026-12-15T19:00:00.000Z'
const engineering = 'scu-engineering-newsletter', concert = 'sjsu-concerts-scu', dance = 'scu-presents-dance'
const base = { checkedAt, title: 'Fixture workshop', location: 'Fixture room', date: '2027-01-12', start: '14:00', end: '15:00' }
const issue = { ...base, source: engineering, reviewState: 'awaiting-review', issueUrl: 'https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/', linkedProviderId: '123', links: ['https://events.scu.edu/event/123-workshop'], contact: 'private@example.invalid', evidence: { contact: 'private@example.invalid' } }
const music = { ...base, provider: concert, providerId: '321', occurrenceKey: concert + ':321', reviewState: 'held', sourceUrl: 'https://events.sjsu.edu/event/winter-concert', reasons: [] }
const ticket = { ...base, source: dance, reviewState: 'held', sourceUrl: 'https://scupresents.scu.edu/event/fixture-show', evidence: { endDate: 'unconfirmed' } }
const project = (provider, rows) => projectPublisherRecords(provider, { provider, checkedAt, records: rows }, checkedAt)

test('engineering records enter held review without raw contact or source links', () => {
  const { records, rejected } = project(engineering, [issue])
  assert.equal(rejected, 0)
  assert.equal(records[0].linkedProviderId, '123')
  assert.equal(records[0].reviewState, 'held')
  assert.doesNotMatch(JSON.stringify(records), /private@example|links|evidence/)
  assert.equal(records[0].occurrenceKey, null)
})

test('ambiguous or forged official links cannot establish linked identity', () => {
  for (const links of [[], ['https://events.scu.edu/event/456'], ['https://events.scu.edu/event/123','https://events.scu.edu/event/456'], ['https://user:pass@events.scu.edu/event/123'], ['https://events.scu.edu/event/123?token=secret']]) {
    assert.equal(project(engineering, [{ ...issue, links }]).records[0].linkedProviderId, null)
  }
})

test('Mission occurrence keys survive review and unverified ends stay unknown', () => {
  const rows = project(concert, [{ ...music, end: null }, { ...music, providerId: '322', occurrenceKey: concert + ':322', start: '16:00', end: '17:00' }]).records
  assert.deepEqual(rows.map(r => [r.occurrenceKey, r.start, r.end]), [[concert + ':321','14:00',null],[concert + ':322','16:00','17:00']])
  assert.equal(project(concert, [{ ...music, occurrenceKey: 'wrong' }]).rejected, 1)
  const overnight = project(concert, [{ ...music, reasons: ['outside-same-day-contract'] }]).records[0]
  assert.equal(overnight.end, null)
  assert.ok(overnight.reasons.includes('outside-same-day-contract'))
})

test('ticket page end metadata never becomes a confirmed end', () => {
  const rows = project(dance, [ticket, { ...ticket, sourceUrl: 'https://scupresents.scu.edu/event/other-show', start: '18:00', end: '20:00' }]).records
  assert.deepEqual(rows.map(r => r.end), [null,null])
  assert.ok(rows.every(r => r.reasons.includes('verify-performance-end')))
  assert.notEqual(rows[0].sourceUrl, rows[1].sourceUrl)
})

test('invalid dates, starts, states, and publisher links are rejected', () => {
  for (const changes of [{date:'2027-02-29'},{start:'25:00'},{start:null},{reviewState:'published'},{checkedAt:'bad'},{source:'unknown'},{title:'private@example.invalid'},{issueUrl:'https://example.invalid/issue'},{issueUrl:issue.issueUrl+'?token=secret'}]) {
    assert.equal(project(engineering, [{...issue,...changes}]).rejected, 1)
  }
  assert.throws(() => projectPublisherRecords(engineering, { provider: concert, checkedAt, records: [] }, checkedAt), /Invalid publisher receipt/)
})

test('invalid intervals remain held without leaking raw fields', () => {
  for (const end of ['13:00','25:00',{},'14:00']) {
    const row = project(engineering, [{ ...issue, end, location: 'private@example.invalid' }]).records[0]
    assert.equal(row.end, null)
    assert.equal(row.location, null)
    assert.ok(row.reasons.includes('invalid-interval'))
  }
})


test('real newsletter title variants flag differing starts without joining occurrences', () => {
  const announcement = {...issue, title: 'Order of the Engineer - Register by Jan. 13', date: '2027-02-20', start: '11:45', end: null, part: 'announcement', links: [], linkedProviderId: null}
  const calendar = {...announcement, title: 'Order of the Engineer Ceremony', start: '10:45', end: '12:15', part: 'calendar', location: null}
  const rows = project(engineering, [announcement, calendar]).records
  assert.deepEqual(rows.map(row => row.start), ['11:45','10:45'])
  assert.ok(rows.every(row => row.reasons.includes('publisher-time-conflict') && row.occurrenceKey === null))
  for (const changes of [{start:'11:45'}, {date:'2027-02-21'}, {issueUrl:issue.issueUrl.replace('w10','w9')}, {part:'announcement'}, {title:'Different Engineering Ceremony'}]) {
    assert.ok(project(engineering, [announcement, {...calendar,...changes}]).records.every(row => !row.reasons.includes('publisher-time-conflict')))
  }
  const complete = project(engineering, [announcement, calendar, {...announcement,start:'10:45'}, {...calendar,start:'11:45'}]).records
  assert.ok(complete.every(row => !row.reasons.includes('publisher-time-conflict')))
})

test('theatre and music ticket evidence retains its source and review horizon flag', () => {
  const provider = 'scu-presents-theatre-music'
  const row = project(provider, [{ ...ticket, source: provider, reasons: ['outside-runtime-window'], end: '15:00' }]).records[0]
  assert.equal(row.source, provider)
  assert.equal(row.end, null)
  assert.ok(row.reasons.includes('outside-runtime-window'))
})

test('paragraph-wrapped Engineering notices retain conflicting published clocks', () => {
  const metadata = { code: 'f26w10', published: '2026-09-01', url: issue.issueUrl }
  const html = `<table class="image-left"><tr><td><img alt="Order of the Engineer"></td>
    <td><p><strong><span style="text-decoration: underline;">Order of the Engineer - Register by Jan. 13:<br /></span></strong>
    Eligible graduates may take part in the induction on Saturday, February 20 at 11:45 a.m. in Locatelli.
    Applications are due January 13, 2027.</p></td></tr></table>
    <h3>Upcoming Student Events</h3>
    <table class="cal-table"><tr><td><div class="cal-date-month">Feb</div><div class="cal-date-day">20</div></td>
    <td class="cal-event-block"><div class="cal-event-title">Order of the Engineer Ceremony</div>
    <div class="cal-event-summary">10:45 a.m.-12:15 p.m.</div></td></tr></table>`
  const parsed = parseEngineeringNewsletter(html, metadata)
  assert.deepEqual(parsed.map(row => [row.part, row.date, row.start, row.end, row.location]), [
    ['announcement', '2027-02-20', '11:45', null, 'Locatelli'],
    ['calendar', '2027-02-20', '10:45', '12:15', null],
  ])
  const { records, rejected } = project(engineering, parsed.map(row => ({ ...row, checkedAt, reviewState: 'awaiting-review' })))
  assert.equal(rejected, 0)
  const report = compareAnnouncements(records, [], new Date(checkedAt))
  assert.equal(report.counts['correction-review'], 2)
  assert.ok(report.records.every(row => row.occurrenceKey === null && row.reasons.includes('publisher-time-conflict')))
  assert.equal(report.published, 0)
  const deadline = parseEngineeringNewsletter(html.replace('at 11:45 a.m. in Locatelli', 'with a registration deadline of 5 p.m.'), metadata)
  assert.equal(deadline.find(row => row.part === 'announcement').start, null)
})
