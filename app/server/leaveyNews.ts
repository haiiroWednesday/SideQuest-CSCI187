// The Leavey School of Business undergraduate newsletter (Dec 3, Cyn: "find more like this"). Each office or
// club posts an issue page under /business/undergraduates/news/<school year>/, and the issues list event lines
// with pipes between the parts, like the Graduate Engineering Circuit:
//   "Career Advice Support Hour (CASH) - Week 9 | Wednesday, 11/18 | 3 - 4 PM | Lucas Hall Lobby"
//   "Getting to Know Chevron: Tues, 11/17 | 3 - 5:30 PM | Virtual"
// Only those lines are read. Prose ("the next meeting is November 3 at 8 p.m.") is left alone, a line with no
// time is left alone, and a weekly line ("every Wednesday") is left alone because an issue never says when it
// stops. Dates carry no year: the school-year folder gives it, and the printed weekday must agree.
import { createHash } from 'node:crypto'
import { campusNow, validateCatalogDraft, type CampusEvent } from '../src/model/eventCatalog'
import { CAMPUS_CALENDAR_SOURCE_LABEL, campusCalendarId, parseCampusCalendarSource } from '../src/model/campusCalendarId'
import { campusAudience } from '../src/model/campusAudience'
import { listingTags } from '../src/model/listingTags'
import { classTimes } from './fitnessClasses'
import type { CustomCalendarSource } from './campusCalendars'

const ORIGIN = 'https://www.scu.edu'
const HOST = 'Leavey School of Business'
/** The index lists oldest first (checked Dec 3), so the last ones are read. Older issues only hold past events. */
const MAX_ISSUES = 10
const AHEAD_DAYS = 45
const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const DATE = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s+(\d{1,2})\/(\d{1,2})\b/i
const ONLINE = /\b(?:virtual|online|zoom|webinar|livestream|teams)\b/i

/** "2026-2027" from September through July: the folder the school year's issues sit in. */
export function schoolYearFolder(now: Date): string {
  const today = campusNow(now).date
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7))
  const first = month >= 8 ? year : year - 1
  return `${first}-${first + 1}`
}
export const leaveyIndexUrl = (now: Date) => `${ORIGIN}/business/undergraduates/news/${schoolYearFolder(now)}/`

const text = (html: string) => html
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<br\s*\/?>|<\/(?:p|li|h\d|div|tr|td)>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&#8217;/g, "'")
  .replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/&ndash;|&#8211;/g, '-').replace(/&[a-z]+;|&#\d+;/g, ' ')

const lines = (html: string) => text(html).split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean)

/** The newest issues the index links to, each a page the app accepts as a source link. */
export function issueLinks(indexHtml: string, indexUrl: string): string[] {
  const folder = new URL(indexUrl).pathname
  const out: string[] = []
  for (const m of indexHtml.matchAll(/href\s*=\s*"([^"]+)"/gi)) {
    let url: URL
    try { url = new URL(m[1]!.replace(/&amp;/g, '&'), indexUrl) } catch { continue }
    url.hash = ''
    const href = url.href
    if (!url.pathname.startsWith(folder) || parseCampusCalendarSource(href) !== href || out.includes(href)) continue
    out.push(href)
  }
  return out.slice(-MAX_ISSUES)
}

/** The issue's own name ("Career Center 11/13 Issue"), and the office or club behind it ("Career Center"). */
function issueName(html: string): { issue: string; host: string } {
  const raw = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? /<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? ''
  const issue = text(raw).replace(/\s+/g, ' ').replace(/\s*[-|]\s*(?:Leavey School of Business|Santa Clara University).*$/i, '').trim()
  const host = issue.replace(/\b\d{1,2}\/\d{1,2}\b.*$/, '').replace(/\b(?:issue|updates?|newsletter)\b.*$/i, '').replace(/[\s:-]+$/, '').trim()
  return { issue: issue.slice(0, 120), host: host && host.length <= 60 ? host : HOST }
}

const pad = (n: number) => String(n).padStart(2, '0')
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** "Wed, 11/18" in a school year folder like "2026-2027" → "2026-11-18", or null when the weekday disagrees. */
export function issueDate(day: string, month: number, date: number, folder: string): string | null {
  const [first, second] = folder.split('-').map(Number)
  if (!first || !second || month < 1 || month > 12 || date < 1 || date > 31) return null
  const ymd = `${month >= 8 ? first : second}-${pad(month)}-${pad(date)}`
  const parsed = new Date(`${ymd}T12:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== ymd) return null
  return DAY_NAMES[parsed.getUTCDay()] === day.slice(0, 3).toLowerCase() ? ymd : null
}

type Found = { title: string; date: string; start: string; end: string; place: string; line: string; after: string }

/** The event lines of one issue page. */
export function issueEvents(html: string, folder: string): Found[] {
  const all = lines(html), out: Found[] = []
  all.forEach((line, index) => {
    if (!line.includes('|') || /\bevery\b|\bweekly\b/i.test(line)) return
    const parts = line.split(/\s*\|\s*/)
    const at = parts.findIndex(part => DATE.test(part))
    if (at < 0) return
    const m = DATE.exec(parts[at]!)!
    const date = issueDate(m[1]!, Number(m[2]), Number(m[3]), folder)
    if (!date) return
    const timeAt = parts.findIndex((part, i) => i > at && classTimes(part) !== null)
    if (timeAt < 0) return
    const times = classTimes(parts[timeAt]!)!
    let title = [...parts.slice(0, at), parts[at]!.slice(0, m.index)].join(' ').replace(/[\s:,-]+$/, '').trim()
    if (!title && index > 0 && !all[index - 1]!.includes('|') && all[index - 1]!.length <= 120) title = all[index - 1]!
    const place = parts.slice(timeAt + 1).filter(Boolean).join(', ').trim()
    if (!title || !place || ONLINE.test(place)) return
    out.push({ title, date, start: times.start, end: times.end, place, line, after: all[index + 1] ?? '' })
  })
  return out
}

/** Every upcoming in-person event across the issues, once each. */
export function leaveyEventsFromIssues(issues: { url: string; html: string }[], now: Date): CampusEvent[] {
  const today = campusNow(now).date, last = addDays(today, AHEAD_DAYS)
  const folder = schoolYearFolder(now)
  const seen = new Set<string>(), out: CampusEvent[] = []
  for (const { url, html } of issues) {
    const { issue, host } = issueName(html)
    for (const found of issueEvents(html, folder)) {
      if (found.date < today || found.date > last) continue
      const key = `${found.title.toLowerCase()}|${found.date}|${found.start}`
      if (seen.has(key)) continue
      const result = validateCatalogDraft({
        title: found.title, hostName: host, location: found.place, date: found.date, start: found.start, end: found.end,
        description: `From ${issue ? `the ${issue}` : 'an issue'} of the Leavey undergraduate newsletter. Check the issue for sign-up and details.${CAMPUS_CALENDAR_SOURCE_LABEL}${url}`,
      })
      if (result.error !== null || !campusAudience(result.draft).keep) continue
      seen.add(key)
      const tags = listingTags({ title: result.draft.title, text: `${found.line} ${found.after}`, location: result.draft.location })
      const id = campusCalendarId(createHash('sha256').update(`leavey\n${found.title}\n${found.date}\n${found.start}`).digest('hex'))
      out.push({ ...result.draft, id, ...(tags.length ? { tags, tagsBy: 'listing' as const } : {}) })
    }
  }
  return out
}

export const LEAVEY_NEWS_SOURCE: CustomCalendarSource = {
  kind: 'custom', id: 'scu-leavey-undergrad-news', name: 'Leavey undergraduate newsletter', everyMs: 60 * 60_000,
  async load(read, now) {
    const index = leaveyIndexUrl(now)
    const links = issueLinks(await read(index, 'text/html'), index)
    const issues = await Promise.all(links.map(url => read(url, 'text/html').then(html => ({ url, html }), () => null)))
    const ok = issues.filter((issue): issue is { url: string; html: string } => issue !== null)
    if (links.length && !ok.length) throw new Error('No newsletter issue could be read')
    return leaveyEventsFromIssues(ok, now)
  },
}
