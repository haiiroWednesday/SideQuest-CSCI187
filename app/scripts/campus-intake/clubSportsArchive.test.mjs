import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collectClubSports } from './clubSportsArchive.mjs'

const now = new Date('2026-12-15T00:01:00Z')
const path = '/email/recreation/club-sports---emails/december-club-sports-news/'
const issue = '<title>December Club Sports News</title><meta name="pageID" content="149627"/>' +
  '<a href="' + path + '">Read it online</a><h1>Shotokan Karate</h1>' +
  '<p>Social for members on December 5th. We will be instructing a self defense workshop in collaboration ' +
  'with the Multicultural Center next quarter on Sunday, January 31st from 11:30 a.m. to 2 p.m. at the Malley courts. ' +
  'The event is non-contact and all experience levels are welcome. Contact student@example.org</p></html>'
function collect(html, at = now) {
  return collectClubSports({ approvedRead: true, now: at, fetchImpl: async url =>
    url === 'https://www.scu.edu' + path ? new Response(html, { headers: { 'content-type': 'text/html' } })
      : new Response(null, { status: 404 }) })
}

test('a verified public page survives index failure, rolls into January, and excludes unrelated prose', async () => {
  const snapshot = await collect(issue)
  assert.equal(snapshot.failures.length, 2)
  assert.equal(snapshot.records.length, 1)
  const [event] = snapshot.records
  assert.deepEqual([event.date, event.start, event.end, event.location, event.reviewState],
    ['2027-01-31', '11:30', '14:00', 'Malley courts', 'held'])
  assert.doesNotMatch(JSON.stringify(snapshot), /student@example|Social for members/)
  assert.equal((await collect(issue, new Date('2027-01-31T19:30Z'))).issues[0].historical, 1)
})

test('refuses a recycled month URL or an unrelated section, wrong weekday, or uncertain start', async () => {
  await assert.rejects(collectClubSports(), /approval/)
  await assert.rejects(collect(issue.replace('149627', '149628')), /No verified/)
  await assert.rejects(collect(issue, new Date('2027-12-16T00:00Z')), /No verified/)
  for (const html of [issue.replace('Sunday', 'Monday'), issue.replace('11:30', 'TBD, ends at 11:30'),
    issue.replace('Shotokan Karate', 'Another club'), issue.replace('non-contact', 'postponed')]) {
    assert.deepEqual((await collect(html)).records, [])
  }
})

test('a broken card template fails even when another workshop parses', async () => {
  const broken = issue.replace('</html>', '<table class="cal-table"><td class="new-title">Game</td></table></html>')
  await assert.rejects(collect(broken), /No verified/)
})

test('another club can announce an open clinic without inheriting the original host or room', async () => {
  const clinic = issue.replace('Shotokan Karate', 'Swim Team')
    .replace('instructing a self defense workshop in collaboration with the Multicultural Center', 'hosting a swim clinic')
    .replace('Malley courts', 'Sullivan Aquatic Center')
    .replace('all experience levels are welcome', 'open to all students')
  const { records: [row] } = await collect(clinic)
  assert.deepEqual([row.title, row.organizer, row.location], ['Swim clinic', 'Swim Team', 'Sullivan Aquatic Center'])
  assert.deepEqual((await collect(clinic.replace('open to all students', 'open to members'))).records, [])
})
