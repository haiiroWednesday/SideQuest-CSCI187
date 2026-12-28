import { readPublic } from './independentSources.mjs'
import { clubSportsNewsletter } from './clubSportsNewsletter.mjs'
import { campusParts } from './normalize.mjs'
import { isoDate, parseTimeRange } from './newsletter.mjs'

const source = 'scu-club-sports-newsletter'
const index = 'https://www.scu.edu/recreation/clubsports/club-sports-newsletters/'
const root = 'https://www.scu.edu/email/recreation/club-sports---emails/'
const months = 'January February March April May June July August September October November December'.split(' ')
const weekdays = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')
// SCU reuses month-only paths. Bind unindexed issues to confirmed public page IDs.
// A changed page cannot inherit the year from today's date or the site footer.
const confirmed = new Map([['2026-11', '149075'], ['2026-12', '149627']])

const teams = new Set(['Shotokan Karate', 'Swim Team', 'Sailing', 'Triathlon', "Women's Club Volleyball",
  "Women's Rugby", "Women's Club Soccer", "Women's Ultimate", "Men's Club Baseball"])

// Require explicit open participation in the same notice. Never infer an open
// invitation from a team's membership update or an adjacent social.
function workshops(html, issueUrl, published) {
  const records = []
  const sections = html.split(/<h1\b[^>]*>/i)
  for (const section of sections.slice(1)) {
    const [heading, body] = section.split(/<\/h1>/i)
    const team = heading.trim()
    if (!body || !teams.has(team)) continue
    const text = body.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ')
    if (/\b(?:cancelled|canceled|postponed|rescheduled)\b/i.test(text)) continue
    const notice = /(?:instructing|hosting|offering) (?:a|an) ([a-z -]{2,42} (?:workshop|clinic))(?: in collaboration with (?:the )?([a-z &'-]{2,60}?))? (?:next quarter )?on (\w+), (\w+) (\d{1,2})(?:st|nd|rd|th)? from (.{3,40}?) at (?:the )?(Malley courts|Bellomy Field|Stanton Field|Sullivan Aquatic Center|Malley Center)\. The event[^.]{0,110}(?:all experience levels are welcome|open to all students)\b/gi
    for (const [, title, cohost, weekday, month, day, clock, location] of text.matchAll(notice)) {
      if (/\b(?:private|members[- ]only|invitation[- ]only|invite[- ]only|cancelled)\b/i.test(title)) continue
      if (!months.includes(month)) continue
      const date = isoDate(month, Number(day), published)
      const time = parseTimeRange(clock)
      if (!date || weekdays[new Date(date).getUTCDay()] !== weekday ||
          !time?.end || time.passage !== clock) continue
      records.push({ source, issueUrl, title: title[0].toUpperCase() + title.slice(1),
        organizer: cohost ? team + ' and ' + cohost : team, location,
        date, start: time.start, end: time.end, reviewState: 'held',
        reasons: ['source-identity-review', 'attendance-and-host-review', 'duplicate-review-required'] })
    }
  }
  return records
}

export async function collectClubSports({ approvedRead = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead) throw Error('Public club sports read approval required')
  const local = campusParts(now)
  const [year, month] = local.date.split('-').map(Number)
  const records = [], failures = [], issues = []
  let directory = ''
  try {
    directory = await readPublic(index, 'text/html', fetchImpl)
    if (!directory.includes(root)) throw Error('Missing current issue links')
  } catch {
    failures.push(index)
  }
  // Keep December announcements visible through January even if the index lags.
  for (let offset = 0; offset < 3; offset++) {
    const anchor = new Date(Date.UTC(year, month - 1 - offset, 1))
    const published = anchor.toISOString().slice(0, 10)
    const name = months[anchor.getUTCMonth()]
    const issueUrl = root + name.toLowerCase() + '-club-sports-news/'
    const pageId = confirmed.get(published.slice(0, 7))
    const indexed = directory.includes('href="' + issueUrl + '">Club Sports ' + name + ' ' + anchor.getUTCFullYear() + ' News</a>')
    if (!indexed && !pageId) continue
    try {
      const html = await readPublic(issueUrl, 'text/html', fetchImpl)
      if (!html.includes('<title>' + name + ' Club Sports News</title>') ||
          !html.includes('href="' + new URL(issueUrl).pathname + '"') || !html.includes('</html>') ||
          (pageId && !html.includes('<meta name="pageID" content="' + pageId + '"'))) {
        throw Error('Unverified sports issue')
      }
      const cards = clubSportsNewsletter(html, { issueUrl, published, now }).records
      const expected = html.match(/<table\b[^>]*\bclass=["']cal-table["']/gi)?.length ?? 0
      if (expected && cards.length !== expected) throw Error('Incomplete sports card layout')
      const entries = [...cards, ...workshops(html, issueUrl, published)]
      let historical = 0, omitted = 0
      for (const row of entries) {
        if (!row.start || !row.date || !row.location) { omitted++; continue }
        if (row.date < local.date || (row.date === local.date && row.start <= local.time)) { historical++; continue }
        records.push(row)
      }
      issues.push({ url: issueUrl, historical, omitted, upcoming: entries.length - omitted - historical })
    } catch {
      failures.push(issueUrl)
    }
  }
  if (!issues.length) throw Error('No verified club sports issues')
  return { source, complete: false, records, issues, failures }
}
