// Live, read-only campus calendars: the clubs' public Google Calendar feeds that SCU pages link to, a club's
// public Luma calendar, Bronco Athletics' public schedule feed (home games only), and two public schedule pages: SCU Presents' box office and Campus Recreation's free
// fitness classes.
// Same contract as the SCU calendar (server/scuCalendar.ts): read on a timer, kept in memory,
// merged into the catalog, never written to the database. A listing needs a real start, a real end
// on the same day, and a place; all-day and multi-day entries are skipped. Recurring meetings are
// expanded only from the organizer's own rule, with their published exceptions.
import { createHash } from 'node:crypto'
import ICAL from 'ical.js'
import { assumedEnd, campusNow, isUpcoming, validateCatalogDraft, compareEvents, EventCatalogError, type CampusEvent, type EventCatalogPort, type EventDraft } from '../src/model/eventCatalog'
import type { CatalogPublisherPort } from '../src/model/catalogChanged'
import { isScuCalendarId } from '../src/model/scuCalendarId'
import { CAMPUS_CALENDAR_SOURCE_LABEL, campusCalendarId, isCampusCalendarId } from '../src/model/campusCalendarId'
import { campusAudience } from '../src/model/campusAudience'
import { listingTags } from '../src/model/listingTags'
import { placeIndexFor } from '../src/model/walkEstimate'
import { gameTitle } from '../src/model/gameTitle'
import { listingIntro, plainText } from '../src/model/listingText'
import { listingAllowsDropIn } from '../src/model/listingAttendance'
import { presentsEventsFromPage, SCU_PRESENTS_HOME } from './scuPresents'
import { FINALS_FITNESS_SCHEDULE, FITNESS_SCHEDULE, fitnessEventsFromPages } from './fitnessClasses'
import { LEAVEY_NEWS_SOURCE } from './leaveyNews'
import { CLUB_SPORTS_SOURCE } from './clubSports'
import { IEEE_EVENTS_SOURCE } from './ieeeEvents'
import { ENGINEERING_NEWS_SOURCE } from './engineeringNews'

/** A club's public Google Calendar. */
export type GoogleCalendarSource = { kind: 'google'; id: string; name: string; calendarId: string }
/** Bronco Athletics' public .ics schedule (SIDEARM). Every sport, home and away; only home games are kept. */
export type AthleticsCalendarSource = { kind: 'athletics'; id: string; name: string; ics: string; page: string }
/** Any other public .ics feed: a club's Luma calendar, with the page people open to see it. */
export type IcsCalendarSource = { kind: 'ics'; id: string; name: string; ics: string; page: string }
/** A public schedule web page with no feed, read by its own parser (server/scuPresents.ts, server/fitnessClasses.ts).
 *  A page marked optional may be missing (finals week has a page only near finals). */
export type SchedulePageSource = {
  kind: 'page'; id: string; name: string; pages: readonly { url: string; optional?: true }[]
  read: (pages: (string | null)[], now: Date) => CampusEvent[]
  /** Its shows can also be on the SCU calendar under another title: one at the same venue and start is the same. */
  sameVenueIsSame?: true
}
/** Reads a public page or feed for a custom source, with the same size and type checks as every source. */
export type SourceReader = (url: string, type: 'text/html' | 'application/json' | 'text/calendar', maxBytes?: number) => Promise<string>
/** A source with its own reading steps (Dec 3): a newsletter's issues, or a public events API. */
export type CustomCalendarSource = {
  kind: 'custom'; id: string; name: string
  load: (read: SourceReader, now: Date) => Promise<CampusEvent[]>
  /** Read no more often than this: a big feed or a page of links is not re-read every ten minutes. */
  everyMs?: number
}
export type CampusCalendarSource = GoogleCalendarSource | AthleticsCalendarSource | IcsCalendarSource | SchedulePageSource | CustomCalendarSource
type FeedSource = Exclude<CampusCalendarSource, SchedulePageSource | CustomCalendarSource>

/** Sources from app/data/campus-event-sources.json (#103). The Malley room calendar is left out:
 *  it lists room bookings ("room closed"), not events students can join. */
export const CLUB_CALENDARS: readonly CampusCalendarSource[] = [
  { kind: 'google', id: 'scu-ecp-clubs-calendar', name: 'ECP student clubs', calendarId: 'c_e251566a475a8ce6b66bf3b1b5d584ac9c38c0ab036c0b5ece30cad862daa25e@group.calendar.google.com' },
  { kind: 'google', id: 'scu-engineering-clubs-calendar', name: 'Engineering student clubs', calendarId: 'c_5ec131520d2017819f002b564c8d93508b150f6e89002ccd86726536fdf4d6a3@group.calendar.google.com' },
  { kind: 'athletics', id: 'scu-bronco-athletics', name: 'Bronco Athletics',
    ics: 'https://santaclarabroncos.com/calendar.ashx/calendar.ics?sport_id=0', page: 'https://santaclarabroncos.com/calendar' },
  // Found Dec 1 on SCU pages that embed them: the Diversity and Inclusion Student Center's room calendar (club
  // meetings and socials in SCDI 2306) and the Forge Garden's volunteer calendar. DISC's feed keeps every entry
  // back to 2019, so only its upcoming ones are read (upcomingOnly).
  { kind: 'google', id: 'scu-disc-calendar', name: 'Diversity and Inclusion Student Center', calendarId: 'c_flijnm5mbj7lqf7s6179atv4vc@group.calendar.google.com' },
  { kind: 'google', id: 'scu-forge-garden-calendar', name: 'Forge Garden', calendarId: 'k7km3664f0c04d6028io9nm6pk@group.calendar.google.com' },
  // A club calendar on Luma, read through Luma's public subscribe feed.
  { kind: 'ics', id: 'scu-mba-toastmasters-luma', name: 'SCU MBA Toastmasters',
    ics: 'https://api.lu.ma/ics/get?entity=calendar&id=cal-bSpW8y4oIj6QlBl', page: 'https://luma.com/scumbat' },
  // Public organizer subscription discovered by following its event back to the club's Luma calendar (#298).
  { kind: 'ics', id: 'scu-graduate-marketing-luma', name: 'SCU Graduate Marketing Club',
    ics: 'https://api.lu.ma/ics/get?entity=calendar&id=cal-RkQPt9OJWsE6jWb', page: 'https://luma.com/scugmc' },
  { kind: 'page', id: 'scu-presents', name: 'SCU Presents', pages: [{ url: SCU_PRESENTS_HOME }],
    read: ([home], now) => presentsEventsFromPage(home!, now), sameVenueIsSame: true },
  { kind: 'page', id: 'scu-fitness-classes', name: 'Campus Recreation fitness classes',
    pages: [{ url: FITNESS_SCHEDULE }, { url: FINALS_FITNESS_SCHEDULE, optional: true }],
    read: ([quarter, finals], now) => fitnessEventsFromPages(quarter!, finals ?? null, now) },
  // Found Dec 3: event lines in the Leavey undergraduate newsletter's issues, and IEEE meetings held on campus.
  LEAVEY_NEWS_SOURCE,
  IEEE_EVENTS_SOURCE,
  ENGINEERING_NEWS_SOURCE,
  CLUB_SPORTS_SOURCE,
  // Recovered from #188: the ACM club-owned calendar, shared with its subclubs.
  { kind: 'google', id: 'scu-acm-calendar', name: 'SCU ACM', calendarId: 'santaclara.acm@gmail.com' },
  // Linked by the organizer at https://theaikitchen.org/schedule.html.
  { kind: 'google', id: 'scu-ai-kitchen-calendar', name: 'AI Kitchen', calendarId: 'c_65897020b77ac3e46324b38ad1ca4588a7f92815f3926a76bd855684906732d5@group.calendar.google.com' },
  // Organizer-linked club calendars discovered Dec 7; the live acceptance workflow checks access.
  { kind: 'google', id: 'scu-xr-calendar', name: 'SCU XR Club', calendarId: 'c_o24uvhe4kmahdthshgfrfobado@group.calendar.google.com' },
]

const REFRESH_MS = 10 * 60_000
const RETRY_MS = 60_000
// Same reasoning as the SCU feed (scuCalendar.ts): keep the last good read through a short outage.
const MAX_SNAPSHOT_AGE_MS = 6 * 60 * 60_000
const MAX_BYTES = 1_000_000
const HORIZON_DAYS = 45
const PREVIEW_DAYS = 90
const MAX_OCCURRENCES = 400

export const icsUrl = (source: FeedSource) => source.kind !== 'google' ? source.ics
  : `https://calendar.google.com/calendar/ical/${encodeURIComponent(source.calendarId)}/public/basic.ics`
export const pageUrl = (source: FeedSource) => source.kind !== 'google' ? source.page
  : `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(source.calendarId)}&ctz=America%2FLos_Angeles`

/** The game's own page on the athletics site, rebuilt from its two numbers so nothing else in the feed's URL is kept. */
function gamePage(source: AthleticsCalendarSource, url: unknown): string {
  const game = /[?&]game_id=(\d{1,9})\b/.exec(clean(url)), sport = /[?&](?:amp;)?sport_id=(\d{1,4})\b/.exec(clean(url))
  return game ? `${new URL(source.page).origin}/calendar.aspx?game_id=${game[1]}${sport ? `&sport_id=${sport[1]}` : ''}` : source.page
}

// "Santa Clara, Calif., Leavey Center": a home game, at a campus venue. Away games name another city.
const HOME = /^\s*santa clara,\s*calif\.?,\s*/i
export { gameTitle as athleticsTitle } from '../src/model/gameTitle'

const readIcs = (fetcher: typeof fetch, url: string) => readText(fetcher, url, 'text/calendar')

async function readText(fetcher: typeof fetch, url: string, type: 'text/calendar' | 'text/html' | 'application/json', maxBytes = MAX_BYTES): Promise<string> {
  const response = await fetcher(url, { redirect: 'follow', headers: { Accept: type }, signal: AbortSignal.timeout(20_000) })
  const got = (response.headers.get('content-type') ?? '').toLowerCase()
  if (!response.ok || !response.body || !(type === 'application/json' ? got.includes('json') : got.includes(type))) {
    await response.body?.cancel().catch(() => {})
    throw new Error(`${type === 'text/html' ? 'Schedule page' : 'Calendar feed'} returned HTTP ${response.status}`)
  }
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true })
  let text = '', bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBytes) throw new Error('Calendar feed too large')
      text += decoder.decode(value, { stream: true })
    }
    return text + decoder.decode()
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
}

const clean = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

// Google appends meeting credentials to some in-person listings. Remove the generated lines
// before plainText flattens them, leaving any organizer notes on either side intact.
function publicNote(source: FeedSource, text: unknown): string {
  if (source.kind !== 'google' || typeof text !== 'string') return plainText(text)
  let inMeetBlock = false
  const note = text.split(/\r?\n/).filter(line => {
    if (/^Join with Google Meet:[ \t]*https:\/\/meet\.google\.com\//i.test(line)) inMeetBlock = true
    else if (!/^(?:\s*$|Or dial:|More phone numbers:|Learn more about Meet at:)/i.test(line)) inMeetBlock = false
    return !inMeetBlock
  })
  return plainText(note.join('\n'))
}

const EVENT_BLOCK = /BEGIN:VEVENT\r?\n[\s\S]*?END:VEVENT\r?\n?/g
/** A property's value from one VEVENT block, with folded lines joined first. */
const field = (block: string, name: string) => new RegExp(`^${name}(?:;[^:\\r\\n]*)?:([^\\r\\n]*)`, 'm').exec(block.replace(/\r?\n[ \t]/g, ''))?.[1] ?? ''
const ymdOf = (value: string) => /(\d{8})/.exec(value)?.[1] ?? ''

/**
 * The feed with only the entries that can still be listed: a one-off dated from yesterday to the end of the
 * window, a series whose rule has not ended, and that series' moved or cancelled dates. Done on the raw text,
 * before ical.js builds anything. A club calendar keeps every past year (DISC's held 1,565 entries back to 2019),
 * and building all of them ran the free server out of memory on Dec 1.
 */
export function upcomingOnly(text: string, now: Date, horizonDays = HORIZON_DAYS): string {
  const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000).toISOString().slice(0, 10).replace(/-/g, '')
  const from = day(-1), to = day(horizonDays + 1)
  const series = new Set<string>()
  const keep = (block: string) => {
    if (field(block, 'RECURRENCE-ID')) return false // decided below, with its series
    const start = ymdOf(field(block, 'DTSTART')), rule = field(block, 'RRULE')
    if (!start || start > to) return false
    if (!rule) return start >= from
    const until = /UNTIL=(\d{8})/.exec(rule)?.[1]
    if (until && until < from) return false
    series.add(field(block, 'UID'))
    return true
  }
  const kept = new Set<string>()
  for (const [block] of text.matchAll(EVENT_BLOCK)) if (keep(block)) kept.add(block)
  return text.replace(EVENT_BLOCK, block => kept.has(block) || (field(block, 'RECURRENCE-ID') && series.has(field(block, 'UID'))) ? block : '')
}

// Compare with the wire value because ical.js normalizes dates like February 30.
function exactUtcTime(component: ICAL.Component, field: 'dtstart' | 'dtend', time: ICAL.Time): boolean {
  const raw = component.getFirstProperty(field)?.toJSON()[3]
  const instant = time.toJSDate()
  return typeof raw === 'string' && !time.isDate && time.zone.tzid === 'UTC' &&
    Number.isFinite(+instant) && instant.getUTCSeconds() === 0 && raw === instant.toISOString().replace('.000Z', 'Z')
}

// A SIDEARM game can be previewed early only when its own page and calendar UID
// agree. A recurring booking, floating time or missing end cannot establish that slot.
function verifiedAdvanceGame(event: ICAL.Event, source: AthleticsCalendarSource): boolean {
  const component = event.component
  if (event.isRecurring() || ['uid', 'url', 'summary', 'location', 'dtstart', 'dtend'].some(
    field => component.getAllProperties(field).length !== 1)) return false
  if (['status', 'class'].some(field => component.getAllProperties(field).length > 1)) return false
  const status = component.getFirstPropertyValue('status')
  if (status !== null && status !== 'CONFIRMED') return false
  if (/\b(?:cancell?ed|postponed|tbd|tba)\b/i.test(event.summary)) return false
  const url = clean(component.getFirstPropertyValue('url')).replace(/&amp;/g, '&')
  const game = /\?game_id=([1-9]\d{0,8})\b/.exec(url)?.[1]
  return !!game && event.uid === `vcal_${game}-santaclarabroncos.com` && url === gamePage(source, url) &&
    exactUtcTime(component, 'dtstart', event.startDate) && exactUtcTime(component, 'dtend', event.endDate)
}

const DISC = 'scu-disc-calendar'
const KITCHEN = 'scu-ai-kitchen-calendar'
const aic = /^AI Collaborate:\s+\S/i
const speaker = / \[AI Kitchen feat\. [^\]]+\]$/
const restricted = /\b(?:cancell?ed|postponed|(?:invite|invitation|officers?|members?|staff)[- ]only|private|(?:not|isn['’]t|no longer) open to|restricted to|closed to)\b/i

// Both calendars mix student programs with internal bookings. DISC is a venue,
// not the host of every event. Keep the original title and calendar link.
function studentProgram(id: string, title: string, note: string): boolean {
  if (restricted.test(title + ' ' + note) || /\b(?:tbd|tba|tentative)\b/i.test(title)) return false
  if (id === KITCHEN) return speaker.test(title)
  return !/^(?:DISC Assistant:|Drahmann Center:? Team (?:Meeting|Dinner)\b)/i.test(title)
}

function verifiedAdvanceProgram(event: ICAL.Event, id: string): boolean {
  const c = event.component
  if (['uid', 'summary', 'location', 'dtstart', 'dtend', 'status'].some(key => c.getAllProperties(key).length !== 1) ||
      ['class', 'description'].some(key => c.getAllProperties(key).length > 1) ||
      ['rrule', 'exrule', 'exdate', 'rdate', 'recurrence-id', 'duration'].some(key => c.hasProperty(key)) ||
      c.getFirstPropertyValue('status') !== 'CONFIRMED' ||
      !exactUtcTime(c, 'dtstart', event.startDate) || !exactUtcTime(c, 'dtend', event.endDate)) return false
  const room = clean(event.location)
  if (/\b(?:tbd|tba|online|zoom|virtual|off campus|to be (?:confirmed|announced))\b/i.test(room)) return false
  if (id === KITCHEN) return /\bBenson (?:Memorial )?Center\b/i.test(room)
  return id === DISC && /\bSCDI \d{4}\b/i.test(room) &&
    (aic.test(event.summary) || /\bopen to all (?:SCU )?students\b/i.test(plainText(event.description)))
}

/** Only verified one-off programs and home games can use the longer window. */
export function eventsFromIcs(text: string, source: FeedSource, now: Date): CampusEvent[] {
  if (!text.trimEnd().endsWith('END:VCALENDAR')) throw new Error('Incomplete calendar feed')
  const shared = source.kind === 'google' && (source.id === DISC || source.id === KITCHEN)
  const horizon = source.kind === 'athletics' || shared ? PREVIEW_DAYS : HORIZON_DAYS
  const calendar = new ICAL.Component(ICAL.parse(upcomingOnly(text, now, horizon)))
  if (calendar.name !== 'vcalendar') throw new Error('Not a calendar feed')
  if (shared && (calendar.getAllProperties('method').length > 1 ||
      calendar.getFirstPropertyValue('method') === 'CANCEL')) return []
  for (const zone of calendar.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(zone)
  const masters = new Map<string, ICAL.Event>()
  // An override or a cancellation without a start can be outside upcomingOnly.
  // A second component with the same UID means we cannot use it as a one-off.
  const repeated = new Set<string>()
  if (shared) {
    const seen = new Set<string>()
    for (const [block] of text.matchAll(EVENT_BLOCK)) {
      const uid = field(block, 'UID')
      if (seen.has(uid)) repeated.add(uid)
      seen.add(uid)
    }
  }
  const exceptions: ICAL.Component[] = []
  for (const component of calendar.getAllSubcomponents('vevent')) {
    if (component.hasProperty('recurrence-id')) exceptions.push(component)
    // Left alone, ical.js gives every series a copy of every moved week in the file, whoever's it is. On the DISC
    // room calendar (1,000 series, 560 moves) that ran staging out of memory on Dec 1, and it moved one club's
    // meeting when another club's meeting at the same hour was moved. Each series takes only its own moves, below.
    else {
      const event = new ICAL.Event(component, { strictExceptions: true, exceptions: [] })
      if (source.kind === 'athletics' && masters.has(event.uid)) repeated.add(event.uid)
      if (event.uid) masters.set(event.uid, event)
    }
  }
  for (const component of exceptions) masters.get(clean(component.getFirstPropertyValue('uid')))?.relateException(component)
  const end = new Date(now.getTime() + HORIZON_DAYS * 86_400_000)
  const previewEnd = new Date(now.getTime() + horizon * 86_400_000)
  const out: CampusEvent[] = []
  const preview: CampusEvent[] = []
  const take = (uid: string, summary: unknown, location: unknown, status: unknown, cls: unknown, startTime: ICAL.Time, endTime: ICAL.Time | null, text: unknown, url: unknown) => {
    if (out.length >= MAX_OCCURRENCES) return
    if (startTime.isDate || endTime?.isDate) return // all-day
    if (clean(status).toUpperCase() === 'CANCELLED' || !['', 'PUBLIC'].includes(clean(cls).toUpperCase())) return
    const startsAt = startTime.toJSDate()
    if (startsAt >= previewEnd) return
    const later = startsAt >= end
    if (shared && !studentProgram(source.id, clean(summary), plainText(text))) return
    if (later) {
      if (preview.length >= MAX_OCCURRENCES || (shared && calendar.getFirstPropertyValue('method') !== 'PUBLISH')) return
      const master = masters.get(uid)!
      const verified = source.kind === 'athletics' ? verifiedAdvanceGame(master, source)
        : shared && verifiedAdvanceProgram(master, source.id)
      if (!verified) return
    }
    // No published end (no DTEND, or one equal to the start): kept, with two hours assumed.
    const noEnd = !endTime || endTime.toJSDate().getTime() === startsAt.getTime()
    const s = campusNow(startsAt)
    let endClock: string | null
    if (noEnd) {
      endClock = assumedEnd(s.time)
      if (startsAt >= end || endClock === null) return
      if (new Date(startsAt.getTime() + 2 * 3_600_000) <= now) return
    } else {
      const endsAt = endTime!.toJSDate()
      if (!(endsAt > startsAt) || endsAt <= now) return
      const e = campusNow(endsAt)
      if (s.date !== e.date) return
      endClock = e.time
    }
    const athletics = source.kind === 'athletics'
    if (athletics && !HOME.test(clean(location))) return // an away game
    const draft: EventDraft = athletics ? {
      title: gameTitle(clean(summary)), hostName: source.name, location: clean(location).replace(HOME, ''),
      description: `A Bronco home game, from the Santa Clara Athletics schedule. Check the game page for tickets and times.${CAMPUS_CALENDAR_SOURCE_LABEL}${gamePage(source, url)}`,
      date: s.date, start: s.time, end: endClock,
    } : {
      title: clean(summary), hostName: source.id === DISC && aic.test(clean(summary)) ? 'AI Collaborate' : source.name,
      location: clean(location),
      description: `${listingIntro(publicNote(source, text)) || `From the ${source.name} public calendar. Check with the club before you go.`}${CAMPUS_CALENDAR_SOURCE_LABEL}${pageUrl(source)}`,
      date: s.date, start: s.time, end: endClock,
    }
    // The club's own words go on the card. If the posting rules refuse them (a phone number, say), the listing
    // stays, with the plain line that points to the calendar.
    let result = validateCatalogDraft(draft)
    if (result.error !== null && !athletics) result = validateCatalogDraft({ ...draft,
      description: `From the ${source.name} public calendar. Check with the club before you go.${CAMPUS_CALENDAR_SOURCE_LABEL}${pageUrl(source)}` })
    if (result.error !== null) return // no place, an empty title, or text the posting rules refuse
    if (!campusAudience(result.draft).keep) return // staff-only, alumni, another city, or no place yet
    // A club's own note can say "pizza provided" or "RSVP"; a game listing's text is only the score and a stream link.
    const tags = athletics ? [] : listingTags({ title: result.draft.title, text: typeof text === 'string' ? text : '', location: result.draft.location })
    const id = campusCalendarId(createHash('sha256').update(`${source.id}\n${uid}\n${startsAt.toISOString()}`).digest('hex'))
    const dropIn = !athletics && !noEnd && listingAllowsDropIn(text)
    const target = later ? preview : out
    target.push({ ...result.draft, id, ...(dropIn ? { attend: 'dropin' as const } : {}), ...(tags.length ? { tags, tagsBy: 'listing' as const } : {}), ...(noEnd ? { endAssumed: true as const } : {}) })
  }
  for (const [uid, event] of masters) {
    if (repeated.has(uid) && (source.kind === 'athletics' || !event.isRecurring())) continue
    const component = event.component
    const status = component.getFirstPropertyValue('status'), cls = component.getFirstPropertyValue('class')
    const url = component.getFirstPropertyValue('url')
    if (!event.isRecurring()) { take(uid, event.summary, event.location, status, cls, event.startDate, event.endDate, event.description, url); continue }
    // A rule that ended before today has nothing to list. Large calendars (DISC's has 1,565 entries, most
    // of them weekly series from past years) ran the server out of memory on Dec 1 when every old
    // occurrence was built in full, so old occurrences are skipped before any detail is built.
    const until = (component.getFirstPropertyValue('rrule') as { until?: ICAL.Time } | null)?.until
    if (until && until.toJSDate().getTime() < now.getTime() - 86_400_000) continue
    const iterator = event.iterator()
    for (let next = iterator.next(), guard = 0; next && guard < 2000; next = iterator.next(), guard++) {
      const at = next.toJSDate()
      if (at >= end) break
      if (at.getTime() < now.getTime() - 86_400_000) continue
      const details = event.getOccurrenceDetails(next)
      const item = details.item.component
      take(uid, details.item.summary, details.item.location, item.getFirstPropertyValue('status') ?? status, item.getFirstPropertyValue('class') ?? cls, details.startDate, details.endDate, details.item.description, url)
    }
  }
  // A long schedule in reverse order must not crowd out this week's listings.
  return out.concat(preview.slice(0, MAX_OCCURRENCES - out.length))
}

const TITLE_WORD = /[a-z0-9]{4,}/g
const COMMON = new Set(['with', 'from', 'your', 'this', 'that', 'club', 'meeting', 'event', 'night', 'santa', 'clara', 'university', 'student', 'students'])
/** Two titles name the same thing when they share a word of four letters or more that is not a common one. */
const sharesWord = (a: string, b: string) => {
  const words = new Set((a.toLowerCase().match(TITLE_WORD) ?? []).filter(w => !COMMON.has(w)))
  return (b.toLowerCase().match(TITLE_WORD) ?? []).some(w => words.has(w))
}

/** A venue the campus map knows, with the day and start; null when the place is not one it knows. */
const gameKey = (event: CampusEvent) => { const place = placeIndexFor(event.location); return place < 0 ? null : `${place}|${event.date}|${event.start}` }

type ListingSnapshot = { events: CampusEvent[]; sameVenueIsSame: boolean }

/** Shared by Discover and read-only coverage audit; preserves the existing precedence and match rules. */
export function mergeCampusListings(listed: CampusEvent[], snapshots: readonly ListingSnapshot[], now: Date): CampusEvent[] {
  // A club often also lists on the SCU calendar, and two feeds can carry the same event: keep one listing per
  // title, day and start. Two events with that title and time at two different known buildings are two events
  // (two clubs' "General Meeting" at 6), so the place is compared when the campus map knows both (Dec 4 audit).
  const seen = new Map<string, number[]>()
  const keyOf = (event: CampusEvent) => `${event.title.toLowerCase()}|${event.date}|${event.start}`
  const remember = (event: CampusEvent) => seen.set(keyOf(event), [...seen.get(keyOf(event)) ?? [], placeIndexFor(event.location)])
  const alreadyListed = (event: CampusEvent) => {
    const places = seen.get(keyOf(event)), here = placeIndexFor(event.location)
    return !!places && places.some(place => place < 0 || here < 0 || place === here)
  }
  for (const event of listed) remember(event)
  // SCU's calendar lists some home games under its own title ("Bronco Men's Basketball vs. …"): a game at the
  // same venue, day and start is the same game.
  const venues = new Map<string, string[]>()
  for (const event of listed) { const key = gameKey(event); if (key) venues.set(key, [...venues.get(key) ?? [], event.title]) }
  // A club calendar can carry the same event under a longer title (the Forge Garden's "Glean Team Volunteering"
  // is SCU's "Glean Team", Dec 1): same venue, day and start, and a shared word in the title.
  const sameAsListed = (event: CampusEvent, anyTitle: boolean) => {
    const key = gameKey(event), titles = key ? venues.get(key) : undefined
    return !!titles && (anyTitle || titles.some(title => sharesWord(title, event.title)))
  }
  const extra: CampusEvent[] = []
  for (const event of snapshots.flatMap(s => s.events.filter(item => !sameAsListed(item, s.sameVenueIsSame)))) {
    if (!isUpcoming(event, now) || alreadyListed(event)) continue
    extra.push(event); remember(event)
  }
  return [...listed, ...extra].sort(compareEvents)
}

export type SourceContributionInput = ListingSnapshot & {
  id: string
  status: 'healthy' | 'retained' | 'unavailable' | 'unread'
  lastSuccess: string | null
}

/**
 * Counts are conditional on the current eligible snapshot and the existing
 * catalog's heuristic duplicate rules. They are not verified real-world identity
 * matches, total campus recall, or an estimate of a source's future value.
 * A source that is unread/unavailable has unknown contribution, not zero.
 * A leave-one-out count can be signed: greedy matches need not be transitive.
 */
export function measureSourceContribution(baseline: CampusEvent[], inputs: readonly SourceContributionInput[], now: Date, baselineHealthy: boolean) {
  if (new Set(inputs.map(s => s.id)).size !== inputs.length) throw new Error('Duplicate source IDs')
  const base = baseline.filter(e => isUpcoming(e, now))
  const usable = inputs.filter(s => s.status === 'healthy' || s.status === 'retained')
  const official = base.filter(e => isScuCalendarId(e.id))
  const full = mergeCampusListings(base, usable, now).length
  const complete = baselineHealthy && inputs.every(s => s.status === 'healthy')
  return {
    asOf: now.toISOString(), baselineHealthy, complete,
    officialCount: baselineHealthy ? official.length : null,
    baselineCount: base.length, observedCatalogCount: full,
    observedIncrement: full - base.length,
    sources: inputs.map(s => {
      const available = usable.includes(s)
      const eligible = available ? s.events.filter(e => isUpcoming(e, now)).length : null
      const standalone = available ? mergeCampusListings([], [s], now).length : null
      const beyondOfficial = available && baselineHealthy ? mergeCampusListings(official, [s], now).length - official.length : null
      const beyondBaseline = available && baselineHealthy ? mergeCampusListings(base, [s], now).length - base.length : null
      const without = available && baselineHealthy ? mergeCampusListings(base, usable.filter(other => other !== s), now).length : null
      return { id: s.id, status: s.status, lastSuccess: s.lastSuccess, eligible, standalone,
        beyondOfficial, beyondBaseline,
        matchedOfficial: standalone !== null && beyondOfficial !== null ? standalone - beyondOfficial : null,
        observedLeaveOneOutDelta: without === null ? null : full - without,
        // If any route is stale/failed the exclusive count is provisional.
        comparable: complete && available }
    }),
  }
}

export function createCampusCalendarCatalog(base: EventCatalogPort, publisher: CatalogPublisherPort, {
  sources = CLUB_CALENDARS, fetcher = fetch, clock = Date.now, log = (message: string) => console.warn(message),
}: { sources?: readonly CampusCalendarSource[]; fetcher?: typeof fetch; clock?: () => number; log?: (message: string) => void } = {}) {
  const snapshots = new Map<string, { events: CampusEvent[]; at: number; sameVenueIsSame: boolean }>()
  const failures = new Set<string>()
  let published = ''
  let pending: Promise<boolean> | undefined

  const fresh = () => [...snapshots.values()].filter(s => clock() - s.at < MAX_SNAPSHOT_AGE_MS)
  const current = () => fresh().flatMap(s => s.events)
  const load = async (source: CampusCalendarSource): Promise<CampusEvent[]> => {
    if (source.kind === 'custom') return source.load((url, type, max) => readText(fetcher, url, type, max), new Date(clock()))
    if (source.kind !== 'page') return eventsFromIcs(await readIcs(fetcher, icsUrl(source)), source, new Date(clock()))
    const pages = await Promise.all(source.pages.map(page => readText(fetcher, page.url, 'text/html')
      .catch(error => { if (page.optional) return null; throw error })))
    return source.read(pages, new Date(clock()))
  }

  function refresh(): Promise<boolean> {
    if (pending) return pending
    pending = (async () => {
      let allOk = true
      await Promise.all(sources.map(async source => {
        const last = snapshots.get(source.id)
        if (source.kind === 'custom' && source.everyMs && last && clock() - last.at < source.everyMs) return
        try { snapshots.set(source.id, { events: await load(source), at: clock(), sameVenueIsSame: source.kind === 'athletics' || source.kind === 'page' && source.sameVenueIsSame === true }); failures.delete(source.id) }
        catch (error) { failures.add(source.id); allOk = false; log(`Could not read the ${source.name} calendar: ${error instanceof Error ? error.message : 'unknown error'}`) }
      }))
      // The signature covers what a student sees, so a new place, end, title or description is announced too, and
      // not only a new or vanished ID (Dec 4 audit, ADV-06). A new start is a new ID already.
      const shown = current().map(e => [e.id, e.title, e.date, e.start, e.end, e.location, e.description, e.endAssumed ?? false, e.attend ?? ''])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
      const signature = createHash('sha256').update(JSON.stringify(shown)).digest('hex')
      if (signature !== published) {
        published = signature
        try { publisher.publish(String(shown[0]?.[0] ?? 'calendars')) } catch { /* A failed broadcast cannot discard a snapshot. */ }
      }
      return allOk
    })().finally(() => { pending = undefined })
    return pending
  }

  const catalog: EventCatalogPort = {
    ...base,
    async listUpcoming() {
      const [listed] = await Promise.all([base.listUpcoming(), pending && snapshots.size === 0 ? pending : undefined])
      const now = new Date(clock())
      return mergeCampusListings(listed, fresh(), now)
    },
    async getById(id) {
      if (!isCampusCalendarId(id)) return base.getById(id)
      if (pending && snapshots.size === 0) await pending
      const feeds = fresh()
      const key = id.toLowerCase()
      for (const feed of feeds) {
        const found = feed.events.find(event => event.id === key)
        if (found) return found
      }
      // The ID does not identify its feed. Any outstanding or failed read could account for a miss.
      if (pending || failures.size || feeds.length !== sources.length) {
        throw new EventCatalogError('unavailable', 'Club calendar details are temporarily unavailable. Please try again.')
      }
      return null
    },
  }

  return {
    catalog,
    refresh,
    /** Read-only diagnostic: copy only eligible snapshot references, never expose through public routes. */
    async sourceContribution(baselineHealthy: boolean) {
      if (pending) await pending
      const now = new Date(clock())
      const listed = await base.listUpcoming()
      const rows = [...snapshots.entries()].map(([id, snap]) => ({ id, ...snap }))
      // Match the exact current snapshot order used by Discover. Unread sources follow.
      const ordered = [...rows.map(row => row.id), ...sources.filter(s => !snapshots.has(s.id)).map(s => s.id)]
      const inputs = ordered.map(id => {
        const snap = snapshots.get(id)
        const fresh = !!snap && now.getTime() - snap.at < MAX_SNAPSHOT_AGE_MS
        return { id, status: fresh ? (failures.has(id) ? 'retained' as const : 'healthy' as const) : (snap || failures.has(id) ? 'unavailable' as const : 'unread' as const),
          events: fresh ? snap!.events : [], sameVenueIsSame: snap?.sameVenueIsSame ?? false, lastSuccess: snap ? new Date(snap.at).toISOString() : null }
      })
      return measureSourceContribution(listed, inputs, now, baselineHealthy)
    },
    unavailableSources: () => sources.filter(source => {
      const snapshot = snapshots.get(source.id)
      return !snapshot || clock() - snapshot.at >= MAX_SNAPSHOT_AGE_MS
    }).map(source => source.name),
    start() {
      let timer: ReturnType<typeof setTimeout> | undefined
      const loop = async () => { const ok = await refresh(); timer = setTimeout(() => { void loop() }, ok ? REFRESH_MS : RETRY_MS); timer.unref?.() }
      void loop()
      return () => { if (timer) clearTimeout(timer) }
    },
  }
}

export function withCampusCalendars(base: EventCatalogPort | null, enabled: unknown, publisher: CatalogPublisherPort) {
  if (!base || enabled !== 'true') return { catalog: base, stop: undefined, unavailableSources: () => [] as string[] }
  const live = createCampusCalendarCatalog(base, publisher)
  return { catalog: live.catalog, stop: live.start(), unavailableSources: live.unavailableSources }
}
