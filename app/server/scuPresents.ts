// SCU Presents (Dec 1, Cyn: "we can have a lot more good ones"): the performing arts center's dance,
// theatre and music shows, read from its public box-office home page. The page is built by its ticketing
// service (vivenu) and carries the list of upcoming shows as page data; its robots.txt allows the page
// and closes only /api/, checkout and ticket paths, so only the page itself is read.
// The box office lists every show with an end, but marks whether that end is real: a show that hides
// its end (most do) is kept with two hours assumed and says "end not given", like any listing without one.
import { createHash } from 'node:crypto'
import { assumedEnd, campusNow, validateCatalogDraft, type CampusEvent, type EventDraft } from '../src/model/eventCatalog'
import { CAMPUS_CALENDAR_SOURCE_LABEL, campusCalendarId } from '../src/model/campusCalendarId'
import { campusAudience } from '../src/model/campusAudience'

export const SCU_PRESENTS_HOME = 'https://scupresents.scu.edu/'
const HORIZON_DAYS = 45
const NEXT_DATA = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/

type Show = {
  _id?: unknown; url?: unknown; name?: unknown; start?: unknown; end?: unknown; locationName?: unknown
  showEndTime?: unknown; startingPrice?: unknown; saleStatus?: unknown; eventType?: unknown
}

const text = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
/** "Louis B. Mayer" is the theatre's name on the box office; the campus map knows it as Mayer Theatre. */
const venue = (name: string) => /^louis b\.? mayer$/i.test(name) ? 'Louis B. Mayer Theatre' : name

/** The upcoming shows on the box-office home page, as catalog events. Pure apart from the clock. */
export function presentsEventsFromPage(html: string, now: Date): CampusEvent[] {
  const match = NEXT_DATA.exec(html)
  if (!match) throw new Error('SCU Presents page has no show list')
  const shows: unknown = JSON.parse(match[1]!)?.props?.pageProps?.sellerPage?.events
  if (!Array.isArray(shows)) throw new Error('SCU Presents page has no show list')
  const horizon = now.getTime() + HORIZON_DAYS * 86_400_000
  const out: CampusEvent[] = []
  for (const show of shows as Show[]) {
    const slug = text(show.url), title = text(show.name)
    const startsAt = new Date(text(show.start)), endsAt = new Date(text(show.end))
    if (!/^[a-z0-9-]{1,120}$/.test(slug) || !title || Number.isNaN(startsAt.getTime())) continue
    if (show.eventType !== undefined && show.eventType !== 'SINGLE') continue // a season pass, not a show
    const realEnd = show.showEndTime === true && endsAt > startsAt
    const s = campusNow(startsAt)
    const end = realEnd ? campusNow(endsAt) : null
    const endClock = end ? (end.date === s.date ? end.time : null) : assumedEnd(s.time)
    if (!endClock || startsAt.getTime() >= horizon) continue
    if ((realEnd ? endsAt : new Date(startsAt.getTime() + 2 * 3_600_000)) <= now) continue
    const free = show.startingPrice === 0
    const draft: EventDraft = {
      title, hostName: 'SCU Presents', location: venue(text(show.locationName)),
      description: `${free ? 'Free, with a ticket from the SCU Presents box office.' : 'Tickets from the SCU Presents box office.'}${CAMPUS_CALENDAR_SOURCE_LABEL}${SCU_PRESENTS_HOME}event/${slug}`,
      date: s.date, start: s.time, end: endClock,
    }
    const result = validateCatalogDraft(draft)
    if (result.error !== null || !campusAudience(result.draft).keep) continue
    const id = campusCalendarId(createHash('sha256').update(`scu-presents\n${text(show._id) || slug}\n${startsAt.toISOString()}`).digest('hex'))
    // Every show needs a ticket, even a free one: that is what the RSVP filter is for.
    out.push({ ...result.draft, id, tags: ['registration'], tagsBy: 'listing', ...(realEnd ? {} : { endAssumed: true as const }) })
  }
  return out
}
