import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collectArtsArchive, readArtsArchive } from './artsArchive.mjs'
import { compareAnnouncements } from './announcementComparison.mjs'

const now = new Date('2026-12-10T12:00Z')
const cell = s => '<td class="mcnTextContent">' + s + '</td>'
const heading = cell('<strong>Author visit</strong><br>Wednesday, February 24, 2027')
const sessions = cell('<ul><li>Meet &amp; Greet — 12 -12:45 pm at the de Saisset Museum</li>' +
  '<li>Conversation — 4:00 - 5:30 pm in the St. Clare Room, Learning Commons</li></ul>')
const issue = html => '<rss><channel><title><![CDATA[Center for the Arts and Humanities Archive Feed]]></title>' +
  '<item><link>https://mailchi.mp/123456abcdef/issue</link><pubDate>Tue, 08 Dec 2026 12:00:00 +0000</pubDate>' +
  '<description><![CDATA[' + html + ']]></description></item></channel></rss>'
const timed = cell('Talk<br>Wednesday, January 20th, 11:45am-12:50pm') + cell('Details to follow')

test('a visit supplies two independently timed sessions with one evidence link', () => {
  const xml = issue(heading + sessions)
  const result = readArtsArchive(xml, now)
  assert.deepEqual(result.records.map(r => [r.date, r.start, r.end, r.location]), [
    ['2027-02-24', '12:00', '12:45', 'de Saisset Museum'],
    ['2027-02-24', '16:00', '17:30', 'St. Clare Room, Learning Commons'],
  ])
  const comparison = compareAnnouncements([...result.records, ...result.records], [], now)
  assert.equal(comparison.counts.unmatched, 2)
  assert.equal(comparison.published, 0)
  const later = readArtsArchive(xml, new Date('2027-02-24T20:00Z'))
  assert.equal(later.historical, 1)
  assert.equal(later.records[0].start, '16:00')
})

test('unverified dates, competing clocks, different rooms and stale titles cannot supply starts', () => {
  for (const invalid of [
    heading.replace('Wednesday', 'Sunday') + sessions,
    heading.replace('2027', '2026') + sessions,
    heading + cell('Postponed') + sessions,
    heading + cell('<li>Talk — 5 pm or 6-7 pm at the de Saisset Museum</li>'),
    heading + cell('<li>Talk — 6-7 pm at the Hotel</li>'),
    heading + cell('Invitation to the California Mission Room in Benson on Friday, February 26th from 6-8pm for students'),
  ]) {
    const result = readArtsArchive(issue(invalid + timed), now)
    assert.deepEqual(result.records.map(r => r.title), ['Talk'])
    assert.equal(result.records[0].location, null)
    assert.equal(result.records[0].date, '2027-01-20')
  }
})

test('checks feed identity and rejects broken layouts and private links', async () => {
  await assert.rejects(collectArtsArchive(), /approval/)
  const xml = issue(heading + sessions)
  for (const bad of [xml.replace('Center for the Arts and Humanities', 'Another publisher'),
    xml.replaceAll('mcnTextContent', 'newLayout'), xml.replace('/issue', '/issue?token=secret'), xml.slice(0,-8)]) {
    assert.throws(() => readArtsArchive(bad, now))
  }
})

test('logistics and restricted appointments cannot become standalone public sessions', () => {
  for (const label of ['Doors open', 'Registration closes', 'Check-in', 'Members-only appointment']) {
    const html = heading + sessions.replace('Meet &amp; Greet', label) + timed
    const result = readArtsArchive(issue(html), now)
    assert.ok(!result.records.some(row => row.start === '12:00'), label)
  }
})

test('same-day invitation must corroborate the published interval', () => {
  const event = cell('Panel<br>Tuesday, May 19th, 12:10-1:15pm')
  function replay(clock) {
    const invitation = cell('Please join us in the Learning Commons 129 on Tuesday, May 19th from ' + clock + ' for a panel.')
    const xml = issue(event + invitation).replace('08 Dec', '19 May')
    return readArtsArchive(xml, new Date('2026-05-19T14:46Z'))
  }
  assert.deepEqual(replay('12:15-1:15pm').records, [])
  assert.deepEqual(replay('12:10-1:20pm').records, [])
  assert.equal(replay('12:10-1:15pm').records[0].location, 'Learning Commons 129')
  const screening = cell('Screening<br>Friday, October 23rd, 4-7pm') +
    cell('This screening will be held in Learning Commons 129 and is the concluding event.')
  const xml = issue(screening).replace('08 Dec', '06 Oct')
  assert.equal(readArtsArchive(xml, new Date('2026-10-07T14:00Z')).records[0].location, 'Learning Commons 129')
})

test('department end change or lost parent forces review without merging sessions', async () => {
  const xml = issue(heading.replace('Author visit','AUTHOR VISIT: NNEDI OKORAFOR') + sessions)
  const parent = { id:534797, status:1, is_all_day:1, date_iso:'2027-02-24', title:'Nnedi Okorafor Author Visit',
    event_types:[' Open to the Public'], description:'Meet & Greet 12 -12:45 pm de Saisset Museum auditorium ' +
      'In Conversation Q & A and Book Signing 4:00 - 6:00 pm St. Clare Room, Learning Commons' }
  for (const is_canceled of [false,true]) {
    const result = await collectArtsArchive({approvedRead:true, now, fetchImpl:async url =>
      url.startsWith('https://events.scu.edu/')
        ? Response.json({data:[{...parent,is_canceled}]})
        : new Response(xml, {headers:{'Content-Type':'application/xml'}}) })
    const report = compareAnnouncements(result.records, [], now)
    assert.equal(report.counts['correction-review'], is_canceled ? 2 : 1)
    const row = report.records.find(r => r.start === '16:00')
    assert.equal(row.occurrenceKey, null)
    assert.equal(row.end, '17:30')
    assert.equal(row.publisherClaim?.end, is_canceled ? undefined : '18:00')
    assert.equal(Boolean(result.failures), is_canceled)
  }
})
