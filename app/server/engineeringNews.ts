// The Graduate Engineering Circuit, the School of Engineering's weekly email (Dec 4, Cyn: "We need the clubs.
// We gotta read the AI Kitchen ones. The engineering stuff."). Each issue's "Upcoming Student Events" list has
// club and program events SCU's main calendar leaves out, like AI Kitchen's Friday sessions. The page that
// lists the issues and the issue parser are the review readers' own (scripts/campus-intake), reused here so the
// live catalog and the review tool read an issue the same way.
import { createHash } from 'node:crypto'
import { assumedEnd, campusNow, isUpcoming, validateCatalogDraft, type CampusEvent } from '../src/model/eventCatalog'
import { CAMPUS_CALENDAR_SOURCE_LABEL, campusCalendarId, parseCampusCalendarSource } from '../src/model/campusCalendarId'
import { campusAudience } from '../src/model/campusAudience'
import { listingTags } from '../src/model/listingTags'
import { parseEngineeringNewsletter, type NewsletterRow } from '../scripts/campus-intake/newsletter.mjs'
import { discoverNewsletterIssues } from '../scripts/campus-intake/independentSources.mjs'
import type { CustomCalendarSource } from './campusCalendars'

export const ENGINEERING_INDEX = 'https://www.scu.edu/engineering/current-student-resources/current-graduate-students/'
const HOST = 'School of Engineering'
/** The newest issues only: an event is announced in the weeks before it, so older issues hold past events. */
const MAX_ISSUES = 3
const AHEAD_DAYS = 45
const ONLINE = /\b(?:virtual|online|zoom|webinar|livestream|teams)\b/i
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** "AI Kitchen: From Data to a Chart" is run by AI Kitchen. A title with no such lead keeps the school as host. */
export function hostOf(title: string): string {
  const lead = /^([^:]{2,40}):\s+\S/.exec(title)?.[1]?.trim()
  return lead && !/\b(?:register|deadline|reminder|save the date|new|update)\b/i.test(lead) ? lead : HOST
}

/** Every upcoming in-person event across the issues, once each. Use structured calendar cards only; prose announcements remain review leads. */
export function engineeringEventsFromIssues(issues: { url: string; rows: NewsletterRow[] }[], now: Date): CampusEvent[] {
  const today = campusNow(now).date, last = addDays(today, AHEAD_DAYS)
  const rows = issues.flatMap(issue => issue.rows.map(row => ({ row, url: issue.url })))
    .filter(({ row, url }) => row.part === 'calendar' && parseCampusCalendarSource(url) === url && row.date && row.start && row.date >= today && row.date <= last && row.location && !ONLINE.test(row.location))

  const seen = new Set<string>(), out: CampusEvent[] = []
  for (const { row, url } of rows) {
    const key = `${row.date}|${row.start}|${row.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${row.location!.toLowerCase().trim()}`
    if (seen.has(key)) continue
    const end = row.end ?? assumedEnd(row.start!)
    if (!end) continue
    const result = validateCatalogDraft({
      title: row.title, hostName: hostOf(row.title), location: row.location ?? '', date: row.date!, start: row.start!, end,
      description: `From the Graduate Engineering Circuit${row.speaker ? `, with ${row.speaker}` : ''}. Check the issue for sign-up and details.${CAMPUS_CALENDAR_SOURCE_LABEL}${url}`,
    })
    if (result.error !== null || !campusAudience(result.draft).keep || !isUpcoming(result.draft, now)) continue
    seen.add(key)
    const tags = listingTags({ title: result.draft.title, text: row.title, location: result.draft.location })
    const id = campusCalendarId(createHash('sha256').update(`engineering\n${key}`).digest('hex'))
    out.push({ ...result.draft, id, ...(!row.end ? { endAssumed: true as const } : {}), ...(tags.length ? { tags, tagsBy: 'listing' as const } : {}) })
  }
  return out
}

export const ENGINEERING_NEWS_SOURCE: CustomCalendarSource = {
  kind: 'custom', id: 'scu-engineering-newsletter', name: 'Graduate Engineering Circuit', everyMs: 60 * 60_000,
  async load(read, now) {
    const found = discoverNewsletterIssues(await read(ENGINEERING_INDEX, 'text/html')).slice(0, MAX_ISSUES)
    if (!found.length) throw new Error('No engineering newsletter links found')
    const issues = []
    // Fetch sequentially; a failed issue must not replace a complete snapshot with a partial one.
    for (const issue of found) {
      const html = await read(issue.url, 'text/html')
      if (!/Upcoming Student Events/i.test(html)) throw new Error('Newsletter event section missing')
      const rows = parseEngineeringNewsletter(html, { code: issue.code, url: issue.url, published: issue.dateAnchor })
      if (!rows.some(row => row.part === 'calendar')) throw new Error('No recognized newsletter event cards')
      issues.push({ url: issue.url, rows })
    }
    return engineeringEventsFromIssues(issues, now)
  },
}
