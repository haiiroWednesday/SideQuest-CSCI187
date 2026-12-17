import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collectAcmwArchive, readAcmwArchive } from './acmwArchive.mjs'

const from = new Date('2026-12-01T08:00:00Z')
const page = 'https://mailchi.mp/012345abcdef/fixture'
const card = (...lines) => '<table class="mcnTextBlock"><tr><td>' +
  lines.map(line => '<p>' + line + '</p>').join('') + '</td></tr></table>'
const section = (...cards) => '<hr>ACM-W Events <hr>' + cards.join('') + '<hr>Other Opportunities&nbsp;<hr>'
const feed = html => `<rss><channel><title><![CDATA[ACM-W Archive Feed]]></title><item>
<link>${page}</link><pubDate>Tue, 01 Dec 2026 06:07:42 +0000</pubDate>
<description><![CDATA[${html}]]></description></item></channel></rss>`

test('extracts distinct time formats and keeps event pages attached for review', () => {
  const result = readAcmwArchive(feed(section(
    card('Clay Social', '📅 Wednesday, December 2nd', '🕐6:00–7:00 PM', '📍Kenna 102'),
    card('Career Panel', '📆 Thursday, December 3rd, 5 PM', '📍Bergin 116'),
  )), from)
  assert.equal(result.recognizedIssues, 1)
  assert.deepEqual(result.records.map(x => [x.title, x.date, x.start, x.end]), [
    ['Clay Social', '2026-12-02', '18:00', '19:00'],
    ['Career Panel', '2026-12-03', '17:00', null],
  ])
  assert.ok(result.records.every(row => row.issueUrl === page && row.reviewState === 'held'))
})

test('excludes recurring prose, date conflicts, away locations, cancellations and unrelated sections', () => {
  const xml = feed(section(
    card('Weekly Meetup', '📅 Every Sunday', '🕓 4–5 PM', '📍 SCDI 2301'),
    card('Wrong weekday', '📅 Sunday, December 2nd, 5 PM', '📍 Kenna 102'),
    card('Away conference', '📅 Wednesday, December 2nd, 5 PM', '📍 UC Berkeley'),
    card('Canceled social', '📅 Wednesday, December 2nd, 5 PM', '📍 Kenna 102'),
    card('Untimed', '📅 Wednesday, December 2nd', '📍 Kenna 102'),
  ) + card('Internship deadline', '📅 Wednesday, December 2nd, 5 PM', '📍 Kenna 102'))
  assert.deepEqual(readAcmwArchive(xml, from).records, [])
})

test('a past event stays historical and approval is required for the recurring fetch', async () => {
  const xml = feed(section(card('Social', '📅 Wednesday, December 2nd, 6 PM', '📍Kenna 102')))
  const result = readAcmwArchive(xml, new Date('2026-12-03T03:00:00Z'))
  assert.equal(result.historical, 1)
  assert.deepEqual(result.records, [])
  await assert.rejects(collectAcmwArchive({ fetchImpl: () => assert.fail('no request') }), /approval/)
  assert.throws(() => readAcmwArchive(xml.slice(0, -6), from), /Invalid/)
})

test('requires the entire clock field and detects a changed newsletter layout', () => {
  const xml = feed(section(...['TBD, ends at 5 PM', '5 PM or 6–7 PM', '5 PM EST', '5 AM PT / 8–9 AM ET']
    .map(clock => card('Social', '📅 Wednesday, December 2nd', '🕐' + clock, '📍Kenna 102'))))
  assert.deepEqual(readAcmwArchive(xml, from).records, [])
  assert.throws(() => readAcmwArchive(xml.replaceAll('mcnTextBlock', 'changed'), from), /layout/)
})
