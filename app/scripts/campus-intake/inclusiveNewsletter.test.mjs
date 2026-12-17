import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collectInclusiveNewsletters, parseInclusiveIssue } from './inclusiveNewsletter.mjs'
import { compareAnnouncements } from './announcementComparison.mjs'

const now = new Date('2026-11-01T15:00:00Z')
const issue = item => '<title>November 2026 Newsletter</title>Inclusive Excellence ' +
  '/email/inclusive-excellence-division/november-2026-newsletter/<li>' + item + '</li></html>'
const listing = '<strong>MCC Market</strong>: Wednesday, 4 Nov | 10am - 2pm | Alameda Mall'
const parse = html => parseInclusiveIssue(html, 2026, 11, now)

test('isolates a dated listing from nested descriptions and historical events', () => {
  const html = issue(listing + '<ul><li>Join us at 3 pm</li></ul>')
  const [row] = parse(html).records
  assert.deepEqual([row.title, row.date, row.start, row.end, row.location],
    ['MCC Market', '2026-11-04', '10:00', '14:00', 'Alameda Mall'])
  assert.equal(parseInclusiveIssue(html, 2026, 11, new Date('2026-11-04T18:00Z')).historical, 1)
  assert.throws(() => parse(html.replace('November', 'October')), /Unrecognized/)
})

test('rejects wrong weekdays, unsupported months, ambiguous clocks and cancellation notices', () => {
  for (const item of [listing.replace('Wednesday', 'Monday'), listing.replace('Nov', 'Dec'),
    listing.replace('10am', '9am or 10am'), listing + ' canceled', listing.replace('2pm', '2pm EST')]) {
    assert.deepEqual(parse(issue(item)).records, [])
  }
})

test('holds a cross-year save-the-date without assigning a location or borrowing a nearby event', () => {
  const rows = parse(issue('SAVE THE DATE! - Wed. 2/24/27 4-8 pm Symposium - details')).records
  const [row] = compareAnnouncements(rows, [], now).records
  assert.deepEqual([row.date, row.start, row.end, row.location, row.match],
    ['2027-02-24', '16:00', '20:00', null, 'schedule-review'])
})

test('restricts requests to the current and prior campus months and reports partial failure', async () => {
  await assert.rejects(collectInclusiveNewsletters(), /approval/)
  const result = await collectInclusiveNewsletters({ approvedRead: true, now, fetchImpl: async url =>
    url.includes('november') ? new Response(issue(listing), { headers: { 'Content-Type': 'text/html' } })
      : new Response(null, { status: 404 }) })
  assert.equal(result.records.length, 1)
  assert.match(result.failures[0], /october-2026-newsletter/)
  await assert.rejects(collectInclusiveNewsletters({ approvedRead: true, now,
    fetchImpl: async () => new Response(null, { status: 404 }) }), /No readable/)
})

test('does not absorb timezone qualifiers or competing times into a title', () => {
  for (const label of ['EST Workshop', 'or 9 pm Workshop']) {
    assert.deepEqual(parse(issue('SAVE THE DATE! - Wed. 2/24/27 4-8 pm ' + label + ' - details')).records, [])
  }
})
