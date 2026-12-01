import type { CatalogPublisherPort } from '../src/model/catalogChanged'
import {
  assumedEnd, campusNow, compareEvents, EventCatalogError, isUpcoming, validateCatalogDraft,
  type CampusEvent, type EventCatalogPort,
  type EventDraft,
} from '../src/model/eventCatalog'
import { isValidDate } from '../src/model/events'
import { isScuCalendarId, parseScuCalendarSource, scuCalendarId, SCU_CALENDAR_SOURCE_LABEL } from '../src/model/scuCalendarId'
import { campusAudience, type SetAsideReason } from '../src/model/campusAudience'
import { listingTags } from '../src/model/listingTags'
import { gameTitle } from '../src/model/gameTitle'

export const SCU_CALENDAR_FEED = 'https://events.scu.edu/live/json/v2/events/end_date/%2B45%20days/response_fields/location,group_title,status,thumbnail,summary,description,cost,has_registration,event_types'
const REFRESH_MS = 5 * 60_000
// How long the last good read keeps serving while refreshes fail. Ended events are filtered at read
// time, so an old copy only risks showing a late cancellation. On Nov 30 a 15-minute limit emptied
// Discover during a short feed hiccup; six hours rides out an afternoon of trouble.
const MAX_SNAPSHOT_AGE_MS = 6 * 60 * 60_000
const MAX_PAGES = 12
const MAX_PAGE_BYTES = 2_000_000
const MAX_ROWS_PER_PAGE = 1000
/** How much of SCU's own description shows on the card; the rest is on the linked listing. */
const ABOUT_MAX = 600
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:00(?:Z|[+-]\d{2}:\d{2})$/

type Fields = Record<string, unknown>
/** The host's picture for one listing: where SCU serves it, and its alt text (empty when the host gave none). */
export type ScuPhoto = { url: string; alt: string }
/** Read side for the photo routes (server/eventPhotos.ts). Only listings in the current snapshot have one. */
export type EventPhotoSource = { list(): Record<string, string>; photoFor(id: string): ScuPhoto | null }
const PHOTO_SIZE = 480
const SCU_IMAGE = /^\/live\/image\/(?:[^/?#]+\/)*width\/\d+\/height\/\d+\//
type FeedPage = { pages: number; total: number; perPage: number; rows: unknown[] }

function fields(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Fields : {}
}

const entities: Record<string, string> = {
  amp: '&', apos: "'", quot: '"', nbsp: ' ', lt: '<', gt: '>',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
}

function plainText(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(/<[^>]*>/g, ' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    if (!name.startsWith('#')) return Object.hasOwn(entities, name) ? entities[name] : entity
    const code = name[1].toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1))
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : entity
  }).replace(/\s+/g, ' ').trim()
}

function officialOccurrence(row: Fields): { id: string; source: string } | null {
  if (typeof row.url !== 'string') return null
  const source = parseScuCalendarSource(row.url)
  // LiveWhale sometimes lists a mirrored row with a different ID from the linked listing.
  if (!source || source.occurrenceId !== row.id) return null
  return { id: scuCalendarId(source.occurrenceId), source: source.href }
}

const ATHLETICS_GROUP = /^bronco athletics$/i
/** A meeting link typed into the place field (a Zoom or Teams URL, sometimes with its passcode) is an online event. */
const LINK_AS_PLACE = /https?:\/\/|www\.|zoom\.us|teams\.microsoft|meet\.google/i

/** How many listings one read set aside for not being campus events for students, by reason. */
type SetAside = Map<SetAsideReason, number>

function eventFrom(row: Fields, id: string, source: string, setAside?: SetAside): CampusEvent | null {
  if (row.status !== 1 || row.is_all_day || row.is_canceled || row.is_online) return null
  if (LINK_AS_PLACE.test(plainText(row.location))) return null
  // A null raw timestamp means the organizer did not publish that time. No start: left out. A start with no
  // end (a Mass, a concert, a tree lighting): kept, with the end assumed two hours on (Nov 30, Cyn).
  if (row.date_ts === null) return null
  if (typeof row.date_iso !== 'string' || !TIMESTAMP.test(row.date_iso) || !isValidDate(row.date_iso.slice(0, 10))) return null
  const startsAt = new Date(row.date_iso)
  if (!Number.isFinite(+startsAt)) return null
  const start = campusNow(startsAt)
  const noEnd = row.date2_ts === null || row.date2_iso === null || row.date2_iso === undefined
  let endTime: string | null
  if (noEnd) endTime = assumedEnd(start.time)
  else {
    if (typeof row.date2_iso !== 'string' || !TIMESTAMP.test(row.date2_iso) || !isValidDate(row.date2_iso.slice(0, 10))) return null
    const endsAt = new Date(row.date2_iso)
    if (!Number.isFinite(+endsAt) || endsAt <= startsAt) return null
    const end = campusNow(endsAt)
    endTime = start.date === end.date ? end.time : null
  }
  if (endTime === null) return null
  // SCU's own words about the event, shortened, before the link to the full listing.
  const said = plainText(row.summary) || plainText(row.description)
  const intro = said ? (said.length > ABOUT_MAX ? `${said.slice(0, ABOUT_MAX).replace(/\s+\S*$/, '')}…` : said)
    : 'See the official SCU listing for event details and any registration requirements.'
  const result = validateCatalogDraft({
    // SCU's calendar carries the home games too, under the athletics feed's long titles.
    title: ATHLETICS_GROUP.test(plainText(row.group_title)) ? gameTitle(plainText(row.title)) : plainText(row.title), hostName: plainText(row.group_title), location: plainText(row.location),
    description: `${intro}${SCU_CALENDAR_SOURCE_LABEL}${source}`,
    date: start.date, start: start.time, end: endTime,
  })
  if (!result.draft) return null
  // Staff-only sessions, alumni gatherings and events in other cities are not campus events for students (Nov 30).
  const audience = campusAudience(result.draft)
  if (!audience.keep) { setAside?.set(audience.reason, (setAside.get(audience.reason) ?? 0) + 1); return null }
  // Free food, guest speaker, off campus and RSVP, only where the listing itself says so (Nov 30).
  const tags = listingTags({
    title: result.draft.title, text: `${plainText(row.summary)}\n${plainText(row.description)}`, location: result.draft.location,
    cost: plainText(row.cost), hasRegistration: row.has_registration === 1 || row.has_registration === true,
    eventTypes: Array.isArray(row.event_types) ? row.event_types.filter((type): type is string => typeof type === 'string') : [],
  })
  return { id, ...result.draft, ...(tags.length ? { tags, tagsBy: 'listing' as const } : {}), ...(noEnd ? { endAssumed: true as const } : {}) }
}

/** The listing's picture at PHOTO_SIZE square, only from SCU's own image service. */
export function scuPhotoFrom(row: Fields): ScuPhoto | null {
  if (typeof row.thumbnail !== 'string') return null
  let url: URL
  try { url = new URL(row.thumbnail) } catch { return null }
  if (url.protocol !== 'https:' || url.hostname !== 'events.scu.edu' || url.username || url.password || url.port || url.search || url.hash) return null
  if (!SCU_IMAGE.test(url.pathname)) return null
  url.pathname = url.pathname.replace(/\/width\/\d+\/height\/\d+\//, `/width/${PHOTO_SIZE}/height/${PHOTO_SIZE}/`)
  return { url: url.href, alt: plainText(row.thumbnail_alt).slice(0, 200) }
}

async function readFeedBody(response: Response): Promise<Fields> {
  if (!response.body || Number(response.headers.get('content-length')) > MAX_PAGE_BYTES) {
    await response.body?.cancel().catch(() => {})
    throw new Error('Missing or oversized SCU calendar response')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let json = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_PAGE_BYTES) throw new Error('Oversized SCU calendar response')
      json += decoder.decode(value, { stream: true })
    }
    return fields(JSON.parse(json + decoder.decode()))
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

async function fetchSnapshot(fetcher: typeof fetch): Promise<{ events: Map<string, CampusEvent>; photos: Map<string, ScuPhoto>; setAside: SetAside }> {
  // A cold Render instance can take several seconds for its first outside request.
  const signal = AbortSignal.timeout(20_000)
  async function read(page: number): Promise<FeedPage> {
    const response = await fetcher(`${SCU_CALENDAR_FEED}?page=${page}`, {
      redirect: 'error', headers: { Accept: 'application/json' }, signal,
    })
    if (!response.ok) throw new Error(`SCU calendar returned HTTP ${response.status}`)
    const body = await readFeedBody(response), meta = fields(body.meta)
    const { total_pages: pages, total_results: total, per_page: perPage } = meta
    if (meta.type !== 'events' || !Array.isArray(body.data) || meta.page !== page ||
        typeof pages !== 'number' || !Number.isInteger(pages) || pages < 0 || pages > MAX_PAGES ||
        typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 ||
        typeof perPage !== 'number' || !Number.isSafeInteger(perPage) || perPage < 1 || perPage > MAX_ROWS_PER_PAGE ||
        pages !== Math.ceil(total / perPage) || page > Math.max(pages, 1) ||
        body.data.length !== Math.min(perPage, total - (page - 1) * perPage)) {
      throw new Error('Unexpected SCU calendar response')
    }
    return { pages, total, perPage, rows: body.data }
  }

  const first = await read(1)
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.pages - 1) }, (_, index) => read(index + 2)))
  // LiveWhale caches each page on its own for up to ~17 minutes, and the "+45 days" window moves,
  // so pages read together can disagree on the total by an event or two. Up to one page of drift is
  // accepted: a row may then sit on two neighbouring pages (kept once) or be missed until the next read.
  if (rest.some(page => page.perPage !== first.perPage || Math.abs(page.total - first.total) > first.perPage)) {
    throw new Error('SCU calendar changed during pagination')
  }
  const drifted = rest.some(page => page.total !== first.total)
  const occurrencePages = new Map<string, number>()
  for (const [pageIndex, page] of [first, ...rest].entries()) {
    for (const value of page.rows) {
      const row = fields(value)
      const occurrence = officialOccurrence(row)
      if (!occurrence || typeof row.date_iso !== 'string') continue
      const key = JSON.stringify([occurrence.id, row.date_iso])
      const earlier = occurrencePages.get(key)
      if (earlier !== undefined && earlier !== pageIndex && !(drifted && Math.abs(earlier - pageIndex) === 1)) {
        throw new Error('SCU calendar repeated an occurrence across pages')
      }
      occurrencePages.set(key, pageIndex)
    }
  }
  const events = new Map<string, CampusEvent>()
  const photos = new Map<string, ScuPhoto>()
  const ambiguous = new Set<string>()
  const setAside: SetAside = new Map()
  for (const value of [first, ...rest].flatMap(page => page.rows)) {
    const row = fields(value), occurrence = officialOccurrence(row)
    if (!occurrence) continue
    const { id, source } = occurrence
    const event = eventFrom(row, id, source, setAside)
    if (!event || (events.has(id) && JSON.stringify(events.get(id)) !== JSON.stringify(event))) {
      // A cancellation or reused ID wins over a competing eligible row.
      events.delete(id)
      ambiguous.add(id)
    } else if (!ambiguous.has(id)) {
      events.set(id, event)
      const photo = scuPhotoFrom(row)
      if (photo) photos.set(id, photo)
    }
  }
  for (const id of ambiguous) photos.delete(id)
  return { events, photos, setAside }
}

export function createScuCalendarCatalog(posted: EventCatalogPort, publisher: CatalogPublisherPort, {
  fetcher = fetch, clock = Date.now,
}: { fetcher?: typeof fetch; clock?: () => number } = {}) {
  let snapshot: { events: Map<string, CampusEvent>; photos: Map<string, ScuPhoto>; at: number } | undefined
  let published = new Map<string, CampusEvent>()
  let pending: Promise<void> | undefined

  const current = () => snapshot && clock() - snapshot.at < MAX_SNAPSHOT_AGE_MS ? snapshot.events : undefined

  function refresh() {
    if (pending) return pending
    pending = (async () => {
      try {
        const { events, photos, setAside } = await fetchSnapshot(fetcher)
        snapshot = { events, photos, at: clock() }
        if (setAside.size) console.info(`SCU calendar: ${events.size} campus events; set aside ${[...setAside].map(([why, n]) => `${n} ${why}`).join(', ')}`)
      } catch (error) {
        console.warn('Could not refresh the SCU calendar:', error instanceof Error ? error.message : 'unknown error')
      }
      const next = current() ?? new Map<string, CampusEvent>()
      const ids = new Set([...published.keys(), ...next.keys()])
      const changed = [...ids].find(id => JSON.stringify(published.get(id)) !== JSON.stringify(next.get(id)))
      published = next
      if (changed) {
        // A notification tells clients to re-read the entire catalog.
        try { publisher.publish(changed) } catch { /* A failed broadcast cannot discard a valid snapshot. */ }
      }
    })().finally(() => { pending = undefined })
    return pending
  }

  const catalog: EventCatalogPort = {
    create: draft => posted.create(draft),
    ...(posted.createWithEditKey ? { createWithEditKey: (draft: EventDraft) => posted.createWithEditKey!(draft) } : {}),
    // Only posted events can be edited. SCU calendar events are read-only here.
    ...(posted.update ? { update: (id: string, draft: EventDraft, editKey: string) => posted.update!(id, draft, editKey) } : {}),
    async listUpcoming() {
      const [postedEvents] = await Promise.all([posted.listUpcoming(), pending && !snapshot ? pending : undefined])
      const now = new Date(clock())
      const official = [...(current()?.values() ?? [])].filter(event => isUpcoming(event, now))
      return [...postedEvents, ...official].sort(compareEvents)
    },
    async getById(id) {
      if (!isScuCalendarId(id)) return posted.getById(id)
      if (pending && !snapshot) await pending
      const events = current()
      if (!events) throw new EventCatalogError('unavailable', 'SCU calendar details are temporarily unavailable. Please try again.')
      return events.get(id.toLowerCase()) ?? null
    },
  }

  const fresh = () => snapshot && clock() - snapshot.at < MAX_SNAPSHOT_AGE_MS ? snapshot : undefined
  const photos: EventPhotoSource = {
    list() {
      const now = new Date(clock()), live = fresh()
      if (!live) return {}
      return Object.fromEntries([...live.photos].filter(([id]) => {
        const event = live.events.get(id)
        return event !== undefined && isUpcoming(event, now)
      }).map(([id, photo]) => [id, photo.alt]))
    },
    photoFor(id) {
      return fresh()?.photos.get(id.toLowerCase()) ?? null
    },
  }

  return {
    catalog,
    photos,
    refresh,
    start() {
      void refresh()
      const interval = setInterval(() => { void refresh() }, REFRESH_MS)
      interval.unref()
      // If the first read fails (a cold start), try again after 30 seconds rather than waiting 5 minutes.
      const retry = setTimeout(() => { if (!snapshot) void refresh() }, 30_000)
      retry.unref()
      return () => { clearInterval(interval); clearTimeout(retry) }
    },
  }
}

export function withScuCalendar(posted: EventCatalogPort | null, enabled: unknown, publisher: CatalogPublisherPort) {
  if (!posted || enabled !== 'true') return { catalog: posted, stop: undefined, photos: undefined }
  const live = createScuCalendarCatalog(posted, publisher)
  return { catalog: live.catalog, stop: live.start(), photos: live.photos }
}
