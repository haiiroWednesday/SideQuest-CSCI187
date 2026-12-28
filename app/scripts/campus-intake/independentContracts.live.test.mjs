import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { collectAcmwArchive, readAcmwArchive } from './acmwArchive.mjs'
import { collectSjsuConcerts } from './sjsuConcerts.mjs'
import { collectClubSchedule, verifyWeekendReceipt } from './clubSchedule.mjs'
import { compareAnnouncements } from './announcementComparison.mjs'

const now = new Date()
const live = process.env.SIDEQUEST_LIVE_INDEPENDENT_CONTRACTS === '1'
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/

test('ACM-W RSS exposes well-formed review evidence and accounts for every event card', { skip: !live }, async () => {
  let capturedResponse
  const result = await collectAcmwArchive({ approvedRead: true, now, fetchImpl: async (url, request) => {
    const response = await fetch(url, request)
    capturedResponse = response.ok ? response.clone() : null
    return response
  } })
  // Only decode the capture after the production reader has accepted its bounded body.
  const archive = await capturedResponse?.text()
  assert.ok(result.recognizedIssues <= result.issueCount)
  assert.equal(result.cards, result.skippedCards + result.historical + result.records.length)
  for (const row of result.records) {
    assert.match(row.start, clock)
    assert.equal(row.reviewState, 'held')
    assert.equal(new URL(row.issueUrl).origin, 'https://mailchi.mp')
  }
  // The recent-issues feed rolls forward. Replay the historical case only while it is still in the archive.
  const issue = 'https://mailchi.mp/819e9f641486/week-1-announcements-14203434'
  if (archive?.includes(`<link>${issue}</link>`)) {
    const asOf = new Date('2026-12-01T08:00:00Z')
    const replay = readAcmwArchive(archive, asOf)
    const expected = replay.records.find(row => row.issueUrl === issue && row.title === 'Gingerbread Social!')
    assert.ok(expected)
    assert.deepEqual([expected.date, expected.start, expected.end, expected.location], ['2026-12-02', '18:00', '19:00', 'Kenna 102'])
    const report = compareAnnouncements([expected], [{
      id: 'recorded-calendar-id', title: 'ACM-W General Workshop!', date: '2026-12-02',
      start: '18:00', end: '19:00', location: 'Kenna 102',
    }], asOf)
    assert.equal(report.records[0].match, 'detail-review')
    assert.equal(report.records[0].candidates[0].id, 'recorded-calendar-id')
    assert.equal(report.published, 0)
    console.log('ACM-W historical known answer verified against current public archive')
  }
  console.log('ACM-W live', JSON.stringify({ issues: result.issueCount, recognized: result.recognizedIssues,
    cards: result.cards, skipped: result.skippedCards, historical: result.historical, upcoming: result.records.length }))
})

test('SJSU Localist returns only timed Mission Santa Clara evidence with provider IDs', { skip: !live }, async () => {
  const result = await collectSjsuConcerts({ approvedRead: true, now })
  for (const event of result.records) {
    assert.match(event.start, clock)
    assert.match(event.occurrenceKey, /^sjsu-concerts-scu:\d+$/)
    assert.equal(event.location, 'Mission Santa Clara de Asís')
    assert.equal(event.reviewState, 'held')
    assert.equal(new URL(event.sourceUrl).origin, 'https://events.sjsu.edu')
  }
  console.log('SJSU live', JSON.stringify({ pages: result.pages, upcoming: result.records.length }))
})

for (const id of ['scu-dchtl-calendar', 'scu-sps-calendar', 'scu-queer-qualified-calendar', 'scu-jsa-calendar', 'scu-shpe-calendar', 'scu-nsbe-calendar']) {
  test(`public iCalendar contract for ${id}`, { skip: !live }, async () => {
    const registry = JSON.parse(await readFile(new URL('../../data/campus-event-sources.json', import.meta.url), 'utf8'))
    const source = registry.sources.find(entry => entry.id === id)
    assert.ok(source)
    const { collectPublicIcs } = await import('./publicIcs.mjs')
    const result = await collectPublicIcs(source, { approvedRead: true, now })
    assert.equal(result.received, result.records.length + Object.values(result.omitted).reduce((sum, count) => sum + count, 0))
    for (const row of result.records) {
      assert.match(row.start, clock)
      assert.equal(row.reviewState, 'held')
      assert.equal(row.sourceUrl, source.calendarUrl)
    }
    console.log(id, JSON.stringify({ received: result.received, upcoming: result.records.length }))
  })
}

test('public monthly SCU newsletters retain source and review state', { skip: !live }, async () => {
  const { collectInclusiveNewsletters } = await import('./inclusiveNewsletter.mjs')
  const result = await collectInclusiveNewsletters({ approvedRead: true, now })
  assert.equal(result.issues.length + result.failures.length, 2)
  for (const row of result.records) {
    assert.equal(row.reviewState, 'held')
    assert.match(row.start, clock)
    assert.match(row.end, clock)
    assert.ok(result.issues.some(issue => issue.url === row.issueUrl))
  }
  console.log('Inclusive Excellence', result.issues, result.failures)
})

test('arts archive keeps distinct timed sessions under one public issue', { skip: !live }, async () => {
  const { collectArtsArchive, readArtsArchive } = await import('./artsArchive.mjs')
  let capture
  const result = await collectArtsArchive({ approvedRead: true, now, fetchImpl: async (url, init) => {
    const response = await fetch(url, init)
    if (response.ok && url.startsWith('https://us6.campaign-archive.com/')) capture = response.clone()
    return response
  } })
  assert.ok(result.recognizedIssues > 0)
  assert.equal(result.cards, result.skippedCards + result.historical + result.records.length)
  const xml = await capture.text()
  const campaign = 'https://mailchi.mp/694c03d0ad46/cah-april-newsletter-day-of-giving-fellowships-and-prizes-and-other-exciting-events-11032932'
  if (xml.includes('<link>' + campaign + '</link>')) {
    const replay = readArtsArchive(xml, new Date('2026-12-10T08:00Z'))
    const visit = replay.records.filter(r => r.issueUrl === campaign && r.title.includes('OKORAFOR'))
    assert.deepEqual(visit.map(r => [r.date, r.start, r.end]), [
      ['2027-02-24', '12:00', '12:45'], ['2027-02-24', '16:00', '17:30'],
    ])
    assert.deepEqual(visit.map(row => row.location), ['de Saisset Museum', 'St. Clare Room, Learning Commons'])
    assert.ok(visit.every(row => row.reviewState === 'held'))
  }
  console.log('CAH issues', result.issueCount, 'upcoming', result.records.length)
})

// The SCU parent has no session IDs. Verify the two public intervals in its prose
// without generating occurrences from midnight, a clock, or the parent's ID.
test('Arts & Sciences confirms the two CAH sessions under an all-day parent',
  { skip: !live || now >= new Date('2027-02-25T08:00:00Z') }, async () => {
    const { readPublic } = await import('./independentSources.mjs')
    const { visitFeed, visitClaims } = await import('./artsArchive.mjs')
    const { data } = JSON.parse(await readPublic(visitFeed, 'application/json', fetch))
    const claims = visitClaims(data)
    assert.deepEqual(claims.map(c => [c.start, c.end]), [['12:00','12:45'], ['16:00','18:00']])
  })

test('club sports publishes public issues with campus-only review evidence', { skip: !live }, async () => {
  const { collectClubSports } = await import('./clubSportsArchive.mjs')
  const result = await collectClubSports({ approvedRead: true, now })
  assert.ok(result.issues.length)
  for (const row of result.records) {
    assert.match(row.start, clock)
    assert.ok(row.location)
    assert.equal(row.reviewState, 'held')
    assert.ok(result.issues.some(issue => issue.url === row.issueUrl))
  }
  const december = 'https://www.scu.edu/email/recreation/club-sports---emails/december-club-sports-news/'
  if (result.issues.some(issue => issue.url === december) && now < new Date('2027-01-31T19:30Z')) {
    const workshop = result.records.filter(r => r.issueUrl === december && r.organizer === 'Shotokan Karate and Multicultural Center')
    assert.deepEqual(workshop.map(r => [r.date, r.start, r.end, r.location, r.reviewState]),
      [['2027-01-31', '11:30', '14:00', 'Malley courts', 'held']])
  }
  console.log('Club sports issues', result.issues.length, 'upcoming', result.records.length, 'failures', result.failures.length)
  assert.deepEqual(result.failures, [])
})

test('public Luma page replay distinguishes moved registration from the replacement and a different workshop',
  { skip: !live }, async () => {
    const { collectLumaPages } = await import('./lumaPages.mjs')
    const asOf = new Date('2026-11-10T12:00Z')
    const slugs = ['6puczb8w', 'n8n-j2jq', 'akrlpsha']
    const result = await collectLumaPages({ approvedRead: true, slugs, now: asOf })
    const evidence = result.records
    assert.deepEqual(result.failures, [])
    assert.deepEqual(evidence.map(row => row.providerId), slugs)
    const report = compareAnnouncements(evidence, [], asOf)
    assert.equal(report.counts['correction-review'], 1)
    assert.equal(report.counts.unmatched, 2)
    assert.equal(report.published, 0)
    assert.ok(evidence[0].reasons.includes('superseded-page-review'))
    assert.deepEqual(evidence.map(row => [row.date, row.start, row.end]), [
      ['2026-11-15', '11:00', '17:00'], ['2026-11-15', '11:00', '17:00'], ['2026-11-19', '17:00', '18:00'],
    ])
  })

test('BeWell public issues independently corroborate four winter starts', { skip: !live }, async () => {
  const { collectBeWell } = await import('./beWell.mjs')
  const replay = new Date('2026-12-14T16:00:00Z')
  const result = await collectBeWell({ approvedRead: true, now: replay })
  assert.deepEqual(result.failures, [])
  assert.equal(result.records.length, 8)
  const rows = compareAnnouncements(result.records, [], replay).records
  assert.equal(rows.length, 4)
  assert.ok(rows.every(row => row.evidenceUrls.length === 2 && row.match === 'schedule-review' && row.location === null))
  assert.deepEqual(rows.map(r => [r.date, r.start, r.end, r.reasons.includes('flyer-end-conflict')]), [
    ['2027-01-12', '14:30', '16:00', true], ['2027-01-29', '09:00', '17:00', false],
    ['2027-02-11', '13:00', '15:00', false], ['2027-02-24', '09:00', '10:30', true],
  ])
})

test('publisher HTML accounts for every profile and all reception pages', { skip: !live }, async () => {
  const { collectSchedules } = await import('./publisherSchedules.mjs')
  const profiles = await collectSchedules('scu-mcc-profiles', { approvedRead:true, now })
  assert.equal(profiles.profiles.length + profiles.failures.length, 16)
  assert.deepEqual(profiles.failures, profiles.malformed)
  assert.ok(profiles.malformed.every(slug => slug === 'qpoca'))
  assert.ok(profiles.profiles.every(row => row.reviewState === 'held'))
  const gallery = await collectSchedules('scu-gallery-receptions', { approvedRead:true, now })
  assert.deepEqual(gallery.failures, [])
  assert.ok(gallery.records.every(row => row.start < row.end && !row.occurrenceKey))
})

test('AI Kitchen named winter instances preserve explicit clocks and distinct calendar identities',
  { skip: !live || now >= new Date('2027-01-08T21:00:00Z') }, async () => {
    const registry = JSON.parse(await readFile(new URL('../../data/campus-event-sources.json', import.meta.url), 'utf8'))
    const source = registry.sources.find(entry => entry.id === 'scu-ai-kitchen-calendar')
    const { collectPublicIcs } = await import('./publicIcs.mjs')
    const result = await collectPublicIcs(source, { approvedRead:true, now:new Date('2026-12-15T12:00:00Z') })
    const dates = ['2027-01-08','2027-01-29','2027-02-05','2027-02-12','2027-02-26']
    const sessions = result.records.filter(row => dates.includes(row.date))
    assert.deepEqual(sessions.map(row => row.date).sort(), dates)
    assert.equal(new Set(sessions.map(row => row.occurrenceKey)).size, dates.length)
    assert.ok(sessions.every(row => row.start === '13:00' && row.end === '15:00' && row.reviewState === 'held'))
  })

test('club schedule pages separate weekly claims from dated student events', { skip: !live }, async () => {
  const registry = JSON.parse(await readFile(new URL('../../data/campus-event-sources.json', import.meta.url), 'utf8'))
  const pages = registry.sources.filter(source => source.adapter === 'club-schedule')
  assert.equal(pages.length, 3)
  for (const source of pages) {
    const result = await collectClubSchedule(source, { approvedRead: true, now })
    assert.equal(result.complete, false)
    if (source.id === 'scu-family-weekend-schedule') {
      assert.ok(verifyWeekendReceipt(result, now.toISOString()))
    } else {
      assert.equal(result.records.length, 0)
      assert.equal(result.profiles.length, 1)
      const [profile] = result.profiles
      assert.equal(profile.reviewState, 'held')
      assert.equal(profile.sourceUrl, source.page)
      assert.match(profile.start, clock)
      assert.ok(!profile.date)
    }
    console.log(source.id, { profiles: result.profiles.length, dated: result.records.length })
  }
})
