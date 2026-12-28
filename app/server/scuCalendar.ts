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
import { listingIntro, plainText } from '../src/model/listingText'
import { listingAllowsDropIn } from '../src/model/listingAttendance'

export const SCU_CALENDAR_FEED = 'https://events.scu.edu/live/json/v2/events/end_date/%2B90%20days/response_fields/location,group_title,status,thumbnail,summary,description,cost,has_registration,event_types,tags'
const REFRESH_MS = 5 * 60_000
// How long the last good read keeps serving while refreshes fail. Ended events are filtered at read
// time, so an old copy only risks showing a late cancellation. On Nov 30 a 15-minute limit emptied
// Discover during a short feed hiccup; six hours rides out an afternoon of trouble.
const MAX_SNAPSHOT_AGE_MS = 6 * 60 * 60_000
const MAX_PAGES = 12
const DISCOVERY_HORIZONS = [90, 60, 45] as const
class CalendarCapacityError extends Error {}
const MAX_PAGE_BYTES = 2_000_000
const MAX_ROWS_PER_PAGE = 1000
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:00(?:Z|[+-]\d{2}:\d{2})$/

type Fields = Record<string, unknown>
/** The host's picture for one listing: where SCU serves it, and its alt text (empty when the host gave none). */
export type ScuPhoto = { url: string; alt: string }
/** Read side for the photo routes (server/eventPhotos.ts). Only listings in the current snapshot have one. */
export type EventPhotoSource = { list(): Record<string, string>; photoFor(id: string): ScuPhoto | null }
const PHOTO_SIZE = 480
const SCU_IMAGE = /^\/live\/image\/(?:[^/?#]+\/)*width\/\d+\/height\/\d+\//
type FeedPage = { pages: number; total: number; perPage: number; central: boolean; rows: unknown[] }

function fields(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Fields : {}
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
  // LiveWhale publishes private class visits and workshops alongside public events.
  // Only an exact publisher tag counts, so e.g. a "Private Equity" panel stays public.
  if (Array.isArray(row.tags) && row.tags.some(tag => typeof tag === 'string' && tag.trim().toLowerCase() === 'private')) return null
  if (LINK_AS_PLACE.test(plainText(row.location))) return null
  // A null raw timestamp means the organizer did not publish that time. No start: left out. A start with no
  // end (a Mass, a concert, a tree lighting): kept, with the end assumed two hours on.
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
  const said = listingIntro(plainText(row.summary) || plainText(row.description))
  const intro = said ? said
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
  // Only the organizer's explicit permission, and a real end, can establish a drop-in.
  const dropIn = !noEnd && !ATHLETICS_GROUP.test(plainText(row.group_title)) &&
    row.has_registration !== 1 && row.has_registration !== true &&
    listingAllowsDropIn(`${plainText(row.summary)} ${plainText(row.description)}`)
  return { id, ...result.draft, ...(dropIn ? { attend: 'dropin' as const } : {}), ...(tags.length ? { tags, tagsBy: 'listing' as const } : {}), ...(noEnd ? { endAssumed: true as const } : {}) }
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

const MAX_GAP_DAYS = 7

function boundaryTime(value: unknown) {
  const iso = fields(value).date_iso
  if (typeof iso !== 'string' || !TIMESTAMP.test(iso) || !isValidDate(iso.slice(0, 10))) return
  const time = Date.parse(iso)
  if (Number.isFinite(time)) return { time, date: campusNow(new Date(time)).date }
}

// LiveWhale caches adjacent pages independently. A different total can mean
// either an overlap or a hole. For a forward date gap, ask the publisher for
// one bounded window. Never fill it with rows from an earlier snapshot.
async function recoverPageGap(pages: FeedPage[], fetcher: typeof fetch, signal: AbortSignal) {
  for (let i = 1; i < pages.length; i++) {
    const left = pages[i - 1], right = pages[i]
    if (left.total === right.total || !left.central || !right.central) continue
    const from = boundaryTime(left.rows.at(-1)), to = boundaryTime(right.rows[0])
    if (!from || !to || from.date >= to.date) continue
    if (Date.parse(to.date) - Date.parse(from.date) > MAX_GAP_DAYS * 86_400_000) continue

    const url = SCU_CALENDAR_FEED.replace('end_date/%2B90%20days', `start_date/${from.date}/end_date/${to.date}`)
    const response = await fetcher(`${url}?page=1`, { redirect: 'error', headers: { Accept: 'application/json' }, signal })
    if (!response.ok) throw new Error(`SCU calendar date check returned HTTP ${response.status}`)
    const body = await readFeedBody(response), meta = fields(body.meta)
    if (meta.type !== 'events' || meta.page !== 1 || !Array.isArray(body.data) ||
        meta.per_page !== left.perPage || body.data.length > left.perPage || meta.total_results !== body.data.length ||
        meta.total_pages !== Math.ceil(body.data.length / left.perPage)) {
      throw new Error('Incomplete SCU calendar date check')
    }
    // Keep the normal identity, eligibility and conflict checks downstream.
    // Group mirrors and rows outside this boundary cannot add new occurrences.
    for (const value of body.data) {
      const at = boundaryTime(value)
      if (at && at.time > from.time && at.time < to.time && officialOccurrence(fields(value))) left.rows.push(value)
    }
    return
  }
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

async function readCalendarRows(fetcher: typeof fetch, url: string, signal: AbortSignal, pageLimit: number) {
  async function read(page: number): Promise<FeedPage> {
    const response = await fetcher(`${url}?page=${page}`, {
      redirect: 'error', headers: { Accept: 'application/json' }, signal,
    })
    if (!response.ok) throw new Error(`SCU calendar returned HTTP ${response.status}`)
    const body = await readFeedBody(response), meta = fields(body.meta)
    const { total_pages: pages, total_results: total, per_page: perPage } = meta
    if (meta.type === 'events' && meta.page === page && typeof pages === 'number' && Number.isSafeInteger(pages) && pages > pageLimit) {
      throw new CalendarCapacityError('SCU calendar exceeds the bounded page budget')
    }
    if (meta.type !== 'events' || !Array.isArray(body.data) || meta.page !== page ||
        typeof pages !== 'number' || !Number.isInteger(pages) || pages < 0 || pages > pageLimit ||
        typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 ||
        typeof perPage !== 'number' || !Number.isSafeInteger(perPage) || perPage < 1 || perPage > MAX_ROWS_PER_PAGE ||
        pages !== Math.ceil(total / perPage) || page > Math.max(pages, 1) ||
        body.data.length !== Math.min(perPage, total - (page - 1) * perPage)) {
      throw new Error('Unexpected SCU calendar response')
    }
    return { pages, total, perPage, central: !response.url.includes('/events/group/'), rows: body.data }
  }

  const first = await read(1)
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.pages - 1) }, (_, index) => read(index + 2)))
  // A change of more than one page invalidates the whole read.
  if (rest.some(page => page.perPage !== first.perPage || Math.abs(page.total - first.total) > first.perPage)) {
    throw new Error('SCU calendar changed during pagination')
  }
  const drifted = rest.some(page => page.total !== first.total)
  if (drifted) await recoverPageGap([first, ...rest], fetcher, signal)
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
  return [first, ...rest].flatMap(page => page.rows.map(fields))
}

// LiveWhale can show only a mirror on the central calendar. Never turn a mirror ID
// into a listing. Look up the original in the publisher's own public feed.
const DEPARTMENTS = ['Career Center', 'Center for Spirituality and Faith']
const DEPARTMENT_PAGE_LIMIT = 2
// Compare display-equivalent rooms and instants for collisions, but require the
// original to agree with the mirror's exact fields before accepting it.
const slot = (row: Fields) => JSON.stringify([
  plainText(row.group_title).toLowerCase(), typeof row.date_iso === 'string' ? Date.parse(row.date_iso) : null,
  plainText(row.location).toLowerCase(),
])

function counts(rows: Fields[], key: (row: Fields) => unknown) {
  const totals = new Map<unknown, number>()
  for (const row of rows) {
    const value = key(row)
    totals.set(value, (totals.get(value) ?? 0) + 1)
  }
  return totals
}

function hasVerifiedTimes(row: Fields) {
  if (typeof row.date_iso !== 'string' || typeof row.date_ts !== 'number' || Date.parse(row.date_iso) !== row.date_ts * 1000) return false
  if (row.date2_iso === null && row.date2_ts === null) return true
  return typeof row.date2_iso === 'string' && typeof row.date2_ts === 'number' && Date.parse(row.date2_iso) === row.date2_ts * 1000
}

function missingOriginals(rows: Fields[], group: string) {
  const ids = counts(rows, row => row.id)
  const parents = counts(rows, row => row.parent)
  const slots = counts(rows, slot)
  const wanted = new Map<number, Fields>()
  for (const row of rows) {
    if (row.group_title !== group || row.repeats || typeof row.parent !== 'number' ||
        typeof row.url !== 'string' || parseScuCalendarSource(row.url)?.occurrenceId !== row.parent) continue
    // A central original (even a cancellation), competing mirrors or a double-booked
    // room leave no unambiguous gap to fill.
    if (ids.has(row.parent) || parents.get(row.parent) !== 1 || slots.get(slot(row)) !== 1) continue
    if (!hasVerifiedTimes(row) || !Number.isSafeInteger(row.id) || ids.get(row.id) !== 1) continue
    if (eventFrom(row, scuCalendarId(row.parent), row.url)) wanted.set(row.parent, row)
  }
  return wanted
}

function confirmedOriginals(rows: Fields[], wanted: Map<number, Fields>) {
  const ids = counts(rows, row => row.id)
  const slots = counts(rows, slot)
  return rows.filter(row => {
    if (typeof row.id !== 'number' || row.parent || row.repeats || !officialOccurrence(row)) return false
    const mirror = wanted.get(row.id)
    if (!mirror || row.group_title !== mirror.group_title || row.location !== mirror.location ||
        row.date_iso !== mirror.date_iso || row.title !== mirror.title ||
        row.date2_iso !== mirror.date2_iso || row.date2_ts !== mirror.date2_ts) return false
    return ids.get(row.id) === 1 && slots.get(slot(row)) === 1 && hasVerifiedTimes(row)
  })
}

async function fetchSnapshot(fetcher: typeof fetch, horizonDays: number) {
  const signal = AbortSignal.timeout(20_000)
  const url = SCU_CALENDAR_FEED.replace('%2B90%20days', `%2B${horizonDays}%20days`)
  const central = await readCalendarRows(fetcher, url, signal, MAX_PAGES)
  const unavailable: string[] = []
  const unresolved = new Set<string>()
  const additions = await Promise.all(DEPARTMENTS.map(async group => {
    const wanted = missingOriginals(central, group)
    if (!wanted.size) return []
    const department = url.replace('/events/', `/events/group/${encodeURIComponent(group)}/`)
    try {
      const rows = await readCalendarRows(fetcher, department, signal, DEPARTMENT_PAGE_LIMIT)
      return confirmedOriginals(rows, wanted)
    } catch {
      // Missing supplemental pages must not shorten or discard the central feed.
      unavailable.push(group)
      for (const id of wanted.keys()) unresolved.add(scuCalendarId(id))
      return []
    }
  }))
  const events = new Map<string, CampusEvent>()
  const photos = new Map<string, ScuPhoto>()
  const ambiguous = new Set<string>()
  const setAside: SetAside = new Map()
  for (const row of [...central, ...additions.flat()]) {
    const occurrence = officialOccurrence(row)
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
  return { events, photos, setAside, unavailable: unavailable.sort(), unresolved }
}

export function createScuCalendarCatalog(posted: EventCatalogPort, publisher: CatalogPublisherPort, {
  fetcher = fetch, clock = Date.now,
}: { fetcher?: typeof fetch; clock?: () => number } = {}) {
  let snapshot: (Awaited<ReturnType<typeof fetchSnapshot>> & { at: number; horizonDays: number }) | undefined
  let published = new Map<string, CampusEvent>()
  let pending: Promise<void> | undefined
  let refreshFailed = false

  const current = () => snapshot && clock() - snapshot.at < MAX_SNAPSHOT_AGE_MS ? snapshot.events : undefined

  function refresh() {
    if (pending) return pending
    pending = (async () => {
      try {
        // A busier term can exceed the fixed page budget. Narrow only on capacity,
        // never reinterpret a malformed or failed read as a successful empty feed.
        for (const horizonDays of DISCOVERY_HORIZONS) {
          try {
            const result = await fetchSnapshot(fetcher, horizonDays)
            const { events, setAside } = result
            snapshot = { ...result, at: clock(), horizonDays }
            if (setAside.size) console.info(`SCU calendar: ${events.size} campus events; set aside ${[...setAside].map(([why, n]) => `${n} ${why}`).join(', ')}`)
            refreshFailed = false
            break
          } catch (error) {
            if (!(error instanceof CalendarCapacityError) || horizonDays === 45) throw error
            console.warn(`SCU calendar: ${horizonDays}-day window exceeds page budget; trying a shorter window`)
          }
        }
      } catch (error) {
        refreshFailed = true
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
      const event = events.get(id.toLowerCase())
      if (!event && snapshot?.unresolved.has(id.toLowerCase())) throw new EventCatalogError('unavailable', 'The department calendar is temporarily unavailable. Please try again.')
      if (!event && snapshot && snapshot.horizonDays < 90) throw new EventCatalogError('unavailable', 'The extended SCU calendar is temporarily unavailable. Please try again.')
      // A retained snapshot can supply details while the latest read is inconclusive.
      if (!event && (pending || refreshFailed)) throw new EventCatalogError('unavailable', 'SCU calendar details are temporarily unavailable. Please try again.')
      return event ?? null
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
    unavailableSources() {
      const live = fresh()
      if (!live) return ['SCU official calendar']
      const warnings = live.horizonDays < 90 ? [`SCU official calendar (beyond ${live.horizonDays} days)`] : []
      return [...warnings, ...live.unavailable]
    },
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
  if (!posted || enabled !== 'true') return { catalog: posted, stop: undefined, photos: undefined, unavailableSources: () => [] as string[] }
  const live = createScuCalendarCatalog(posted, publisher)
  return { catalog: live.catalog, stop: live.start(), photos: live.photos, unavailableSources: live.unavailableSources }
}
