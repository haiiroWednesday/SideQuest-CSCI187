import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collectBeWell, parseBeWell } from './beWell.mjs'
import { compareAnnouncements } from './announcementComparison.mjs'

const now = new Date('2026-12-14T16:00:00Z')
const issue = 'fall-2026/november-2026'
const middle = '<li>February 11, 2027 1:00pm-3:00pm</li>'
const html = `<html><title>November 2026</title><a href="/email/bewell/fall-2026/november-2026/">Online</a>
<h4><strong>MHFA/QPR Training - Winter Term&nbsp;</strong></h4>
Mental Health First Aid<ul><li>January 29, 2027 from 9am-5pm. <a>Register</a> now! Lunch will be provided.</li></ul>
QPR<ul><li><span>January 12, 2027, 2:30pm-4pm&nbsp;</span></li>
${middle}<li>February 24, 2027 9:00am-10:30am</li></ul></html>`

test('repeated notices keep provenance and hold disputed times without inventing rooms', () => {
  const first = parseBeWell(html, issue, now)
  const second = parseBeWell(html.replace('November', 'December').replace('november', 'december'),
    'fall-2026/december-2026', now)
  assert.deepEqual(first.records.map(r => [r.date, r.start, r.end]), [
    ['2027-01-29', '09:00', '17:00'], ['2027-01-12', '14:30', '16:00'],
    ['2027-02-11', '13:00', '15:00'], ['2027-02-24', '09:00', '10:30']])
  assert.ok(first.records.every(r => r.location === null && r.reviewState === 'held'))
  const rows = compareAnnouncements([...first.records, ...second.records], [], now).records
  assert.equal(rows.length, 4)
  assert.ok(rows.every(r => r.match === 'schedule-review' && r.evidenceUrls.length === 2))
  assert.deepEqual(rows.filter(r => r.reasons.includes('flyer-end-conflict')).map(r => r.date).sort(),
    ['2027-01-12', '2027-02-24'])
  assert.equal(parseBeWell(html, issue, new Date('2027-01-12T22:30:00Z')).historical, 1)
})

test('incomplete, duplicated, ambiguous or changed lists fail closed', () => {
  for (const [before, after] of [[middle, ''], [middle, middle + middle], ['February 11', 'February 24'],
    ['2027', '2097'], ['9am', '9'], ['4pm', '1pm'], ['Winter Term', 'Spring Term'],
    ['QPR<ul>', 'QPR postponed<ul>'], ['</html>', ''], ['November', 'December']]) {
    assert.throws(() => parseBeWell(html.replace(before, after), issue, now), before)
  }
  assert.throws(() => parseBeWell(html, 'other', now))
})

test('approval precedes network access and issue failures remain visible', async () => {
  const urls = []
  const fetchImpl = async url => {
    urls.push(String(url))
    return new Response(html, { headers: { 'Content-Type': 'text/html' } })
  }
  await assert.rejects(collectBeWell({ now, fetchImpl }), /approval/)
  assert.equal(urls.length, 0)
  const result = await collectBeWell({ approvedRead: true, now, fetchImpl })
  assert.equal(urls.length, 2)
  assert.equal(result.records.length, 4)
  assert.deepEqual(result.failures, [urls[1]])
  assert.equal(result.complete, false)
})
