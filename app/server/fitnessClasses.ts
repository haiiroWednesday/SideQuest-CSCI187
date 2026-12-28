// Campus Recreation's group fitness classes. The quarter schedule page says
// "All fitness classes are free and no sign up is needed" and that every class meets in the Malley Center
// Multi-Purpose Room. It is a weekly table ("Mondays, noon - 1 p.m.", "No class 10/12, 11/23") that starts
// on a stated day; finals week has its own page with dated rows, and replaces the weekly table that week.
// Both are read as published: a class is listed only on a day the page says it meets.
import { createHash } from 'node:crypto'
import { isValidDate } from '../src/model/events'
import { campusNow, validateCatalogDraft, type CampusEvent } from '../src/model/eventCatalog'
import { CAMPUS_CALENDAR_SOURCE_LABEL, campusCalendarId } from '../src/model/campusCalendarId'

export const FITNESS_SCHEDULE = 'https://www.scu.edu/recreation/fitness/fitnessclassschedule/'
export const FINALS_FITNESS_SCHEDULE = 'https://www.scu.edu/recreation/fitness/finalsfitnessclassschedule/'
const PLACE = 'Malley Center, Multipurpose Room'
const HOST = 'Campus Recreation'
/** Keep the rolling two weeks. During breaks, preview opening week up to four weeks ahead. */
const AHEAD_DAYS = 14
const PREVIEW_DAYS = 28
const OPENING_WEEK_DAYS = 7
/** A quarter is ten weeks and finals; with no finals page to say when it ends, weeks after that are not guessed. */
const QUARTER_DAYS = 11 * 7
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const decode = (html: string) => html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/[ \t]+/g, ' ')
const cells = (row: string) => [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => decode(m[1]!).trim())
const rows = (html: string) => [...(/<table\b[\s\S]*?<\/table>/i.exec(html)?.[0] ?? '').matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map(m => cells(m[0]))
/** The live page prefixes some classes with a day code ("T Power Yoga with Casey", "Th Power Yoga"). */
const className = (cell: string) => cell.replace(/\s+/g, ' ').trim().replace(/^(?:M|T|Tu|W|Th|F|Sa|Su)\s+(?=[A-Z])/, '')
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const dayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay()
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** "noon - 1 p.m.", "5:15 - 6:15 p.m.", "11 a.m. - noon" → 24-hour start and end, or null. */
export function classTimes(range: string): { start: string; end: string } | null {
  const parts = range.toLowerCase().replace(/\./g, '').split(/\s*[-–]\s*/)
  if (parts.length !== 2) return null
  const read = (part: string) => {
    if (/^\s*noon\s*$/.test(part)) return { minutes: 12 * 60, pm: true as boolean | null }
    const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*$/.exec(part)
    if (!m) return null
    const hour = Number(m[1]), minute = Number(m[2] ?? 0)
    if (hour < 1 || hour > 12 || minute > 59) return null
    return { minutes: (hour % 12) * 60 + minute, pm: m[3] ? m[3] === 'pm' : null }
  }
  const a = read(parts[0]!), b = read(parts[1]!)
  if (!a || !b || b.pm === null) return null
  const end = b.minutes + (b.pm && b.minutes < 12 * 60 ? 12 * 60 : 0)
  // A start with no a.m. or p.m. shares the end's, unless that would put it after the end ("11 - 12:15 p.m.").
  let start = a.minutes + ((a.pm ?? b.pm) && a.minutes < 12 * 60 ? 12 * 60 : 0)
  if (a.pm === null && start >= end) start -= 12 * 60
  if (start < 0 || start >= end) return null
  const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
  return { start: clock(start), end: clock(end) }
}

/** The year that puts month/day nearest to today (schedules print no year). */
function nearestYear(month: number, day: number, today: string): string {
  const year = Number(today.slice(0, 4))
  return [year - 1, year, year + 1].map(y => ymd(y, month, day))
    .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(today)) - Math.abs(Date.parse(b) - Date.parse(today)))[0]!
}
/** "Monday, Dec. 7" or "September 21" → YYYY-MM-DD, or null. */
function monthDay(text: string, today: string): string | null {
  const m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(text)
  return m ? nearestYear(MONTHS.indexOf(m[1]!.toLowerCase()) + 1, Number(m[2]), today) : null
}

type Meeting = { date: string; start: string; end: string; title: string; capacity: string }

/** The finals-week page: one dated row per class. */
export function finalsMeetings(html: string, today: string): Meeting[] {
  return rows(html).flatMap(row => {
    if (row.length < 3) return []
    const date = monthDay(row[0]!, today), times = classTimes(row[1]!), title = className(row[2]!)
    // The printed weekday must match the date, or the row is not trusted.
    const weekday = DAYS.findIndex(day => row[0]!.toLowerCase().startsWith(day))
    if (!date || !times || !title || (weekday >= 0 && dayOf(date) !== weekday)) return []
    return [{ date, ...times, title, capacity: (row[4] ?? '').trim() }]
  })
}

type QuarterStart = { first: string; canPreview: boolean }

/** A dated heading and a matching start weekday are required for the advance preview. */
function quarterStart(html: string, today: string): QuarterStart | null {
  const begins = /classes will (?:all )?begin\s+(?:(\w+),\s*)?([a-z]+\.?\s+\d{1,2})\b(?:,?\s+(\d{4})\b)?/i.exec(decode(html))
  if (!begins) return null
  const first = monthDay(begins[2]!, today)
  if (!first || !isValidDate(first)) return null
  if (begins[1] && begins[1].toLowerCase() !== DAYS[dayOf(first)]) return null
  const year = first.slice(0, 4)
  if (begins[3] && begins[3] !== year) return null
  let datedHeading = false
  for (const [heading] of html.matchAll(/<h2\b[^>]*>[\s\S]*?<\/h2>/gi)) {
    const term = /^\s*(?:winter|spring|summer|fall)\s+(\d{4})\s+fitness class schedule\b/i.exec(decode(heading))
    if (!term) continue
    if (term[1] !== year) return null
    datedHeading = true
  }
  return { first, canPreview: Boolean(datedHeading && begins[1]) }
}

export function quarterBegins(html: string, today: string): string | null {
  return quarterStart(html, today)?.first ?? null
}

function weeklyLimit(term: QuarterStart, today: string, until: string): string {
  if (!term.canPreview || term.first <= today) return until
  const openingEnd = addDays(term.first, OPENING_WEEK_DAYS)
  const horizon = addDays(today, PREVIEW_DAYS)
  const previewEnd = openingEnd < horizon ? openingEnd : horizon
  return previewEnd > until ? previewEnd : until
}

/** The weekly quarter page, as meetings on the days from `from` up to (not including) `until`. */
export function weeklyMeetings(html: string, today: string, from: string, until: string): Meeting[] {
  const first = quarterBegins(html, today)
  if (!first) return [] // no stated start: the page is between quarters
  const last = addDays(first, QUARTER_DAYS)
  const out: Meeting[] = []
  for (const row of rows(html)) {
    if (row.length < 2) continue
    const [when, title, capacity = ''] = row as [string, string, string?]
    const lines = when.split('\n').map(line => line.trim()).filter(Boolean)
    const weekday = DAYS.findIndex(day => (lines[0] ?? '').toLowerCase().startsWith(day))
    const times = classTimes(lines[1] ?? '')
    if (weekday < 0 || !times || !title.trim()) continue
    const skipped = new Set([...(lines.slice(2).join(' ').match(/\b\d{1,2}\/\d{1,2}\b/g) ?? [])]
      .map(md => { const [m, d] = md.split('/').map(Number); return nearestYear(m!, d!, first) }))
    for (let date = from; date < until && date < last; date = addDays(date, 1)) {
      if (date < first || dayOf(date) !== weekday || skipped.has(date)) continue
      out.push({ date, ...times, title: className(title), capacity: capacity.trim() })
    }
  }
  return out
}

/** The rolling schedule and any confirmed opening-week preview, with finals taking priority. */
export function fitnessEventsFromPages(quarterHtml: string, finalsHtml: string | null, now: Date): CampusEvent[] {
  const today = campusNow(now).date, until = addDays(today, AHEAD_DAYS)
  const term = quarterStart(quarterHtml, today)
  if (!term) return []
  // A finals page left over from last quarter (dated before this quarter began) says nothing about this one.
  const finals = finalsHtml ? finalsMeetings(finalsHtml, today).filter(m => m.date >= term.first) : []
  const finalsDays = finals.map(m => m.date).sort()
  // The weekly table runs until finals week starts; once this quarter's finals week is over, it is out of date.
  const limit = weeklyLimit(term, today, until)
  const weeklyUntil = finalsDays.length && finalsDays[0]! < limit ? finalsDays[0]! : limit
  const quarterOver = finalsDays.length > 0 && finalsDays[finalsDays.length - 1]! < today
  const weekly = quarterOver ? [] : weeklyMeetings(quarterHtml, today, today, weeklyUntil)
  const clock = campusNow(now).time
  const out: CampusEvent[] = []
  const meetings = [...weekly, ...finals.filter(m => m.date >= today && m.date < until)]
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  for (const meeting of meetings) {
    const finalsWeek = finalsDays.includes(meeting.date)
    const room = /^\d{1,3}$/.test(meeting.capacity) ? ` Room for ${meeting.capacity}.` : ''
    const result = validateCatalogDraft({
      title: meeting.title, hostName: HOST, location: PLACE, date: meeting.date, start: meeting.start, end: meeting.end,
      description: `Free group fitness class. No sign-up needed.${room}${CAMPUS_CALENDAR_SOURCE_LABEL}${finalsWeek ? FINALS_FITNESS_SCHEDULE : FITNESS_SCHEDULE}`,
    })
    if (result.error !== null) continue
    if (meeting.date === today && meeting.end <= clock) continue // already over
    const id = campusCalendarId(createHash('sha256').update(`scu-fitness\n${meeting.title}\n${meeting.date}\n${meeting.start}`).digest('hex'))
    out.push({ ...result.draft, id })
  }
  return out
}
