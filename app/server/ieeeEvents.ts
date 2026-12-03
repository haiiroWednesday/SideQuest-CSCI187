// IEEE events held on campus (Dec 3). IEEE sections post their meetings on vTools, which has a public JSON list
// with no place filter, so the next 30 days of in-person and hybrid events are read once an hour (about 300
// worldwide, under 2 MB) and only the ones at Santa Clara University are kept: the address names the
// university or 500 El Camino Real, or the map pin sits on campus in the city of Santa Clara.
import { createHash } from 'node:crypto'
import { campusNow, validateCatalogDraft, type CampusEvent } from '../src/model/eventCatalog'
import { CAMPUS_CALENDAR_SOURCE_LABEL, campusCalendarId, parseCampusCalendarSource } from '../src/model/campusCalendarId'
import { campusAudience } from '../src/model/campusAudience'
import { listingTags } from '../src/model/listingTags'
import { listingIntro, plainText } from '../src/model/listingText'
import type { CustomCalendarSource } from './campusCalendars'

export const VTOOLS_LIST = 'https://events.vtools.ieee.org/RST/events/api/public/v8/events/list'
const HOST = 'IEEE'
const MAX_PAGES = 3
const PAGE_BYTES = 4_000_000
/** The campus, as a box around the Mission Church: about 700 m each way. */
const CAMPUS = { lat: 37.3496, lng: -121.9390, dLat: 0.0065, dLng: 0.008 }
const SCU_TEXT = /\bsanta clara university\b|\b500 el camino real\b|\bscu\b/i
const OWN_CITY = /^\s*santa clara\s*$/i

const vtoolsPage = (page: number) =>
  `${VTOOLS_LIST}?span=now~now%2B30&location_type=all&sort=start-time&limit=500&page=${page}`

type Attributes = Record<string, unknown>
const str = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''

/** Whether an event's place is the Santa Clara campus. */
export function onCampus(a: Attributes): boolean {
  const words = [a['address1'], a['address2'], a['building']].map(str).join(' ')
  if (SCU_TEXT.test(words)) return true
  const lat = Number(a['latitude']), lng = Number(a['longitude'])
  return OWN_CITY.test(str(a['city'])) && Number.isFinite(lat) && Number.isFinite(lng)
    && Math.abs(lat - CAMPUS.lat) <= CAMPUS.dLat && Math.abs(lng - CAMPUS.lng) <= CAMPUS.dLng
}

/** "Santa Clara University" in an address says nothing a student can walk to: the building and room do. */
function placeOf(a: Attributes): string {
  const building = str(a['building']).replace(/,?\s*santa clara university\b/i, '').trim()
  const room = str(a['room-number'])
  const inside = [building, room && !building.includes(room) ? room : ''].filter(Boolean).join(' ')
  return inside || str(a['address1'])
}

/** The upcoming campus events in one vTools list response. */
export function ieeeEventsFromList(json: string, now: Date): CampusEvent[] {
  let body: { data?: unknown }
  try { body = JSON.parse(json) as { data?: unknown } } catch { throw new Error('vTools sent a list that is not JSON') }
  if (!Array.isArray(body.data)) throw new Error('vTools sent no event list')
  const out: CampusEvent[] = []
  for (const item of body.data as { id?: unknown; attributes?: Attributes }[]) {
    const a = item?.attributes
    if (!a || a['cancelled'] === true || a['publish'] === false || str(a['location-type']) === 'virtual' || !onCampus(a)) continue
    const startsAt = new Date(str(a['start-time'])), endsAt = new Date(str(a['end-time']))
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= now) continue
    const s = campusNow(startsAt), e = campusNow(endsAt)
    if (s.date !== e.date || s.time >= e.time) continue // overnight or multi-day: the app lists one day at a time
    const link = str(a['link'])
    const page = parseCampusCalendarSource(link) === link ? link : null
    if (!page) continue
    const intro = listingIntro(plainText(a['description']))
    const draft = {
      title: str(a['title']), hostName: HOST, location: placeOf(a), date: s.date, start: s.time, end: e.time,
      description: `${intro || 'An IEEE event on campus. Check the event page to register.'}${CAMPUS_CALENDAR_SOURCE_LABEL}${page}`,
    }
    let result = validateCatalogDraft(draft)
    if (result.error !== null) result = validateCatalogDraft({ ...draft, description: `An IEEE event on campus. Check the event page to register.${CAMPUS_CALENDAR_SOURCE_LABEL}${page}` })
    if (result.error !== null || !campusAudience(result.draft).keep) continue
    const tags = listingTags({ title: result.draft.title, text: plainText(a['description']), location: result.draft.location })
    const id = campusCalendarId(createHash('sha256').update(`ieee\n${str(item.id) || String(item.id)}\n${startsAt.toISOString()}`).digest('hex'))
    out.push({ ...result.draft, id, ...(tags.length ? { tags, tagsBy: 'listing' as const } : {}) })
  }
  return out
}

const totalPages = (json: string) => {
  try { const n = Number((JSON.parse(json) as { meta?: { paging?: { total_pages?: unknown } } }).meta?.paging?.total_pages); return Number.isFinite(n) ? n : 1 }
  catch { return 1 }
}

export const IEEE_EVENTS_SOURCE: CustomCalendarSource = {
  kind: 'custom', id: 'ieee-vtools-scu', name: 'IEEE events on campus', everyMs: 60 * 60_000,
  async load(read, now) {
    const first = await read(vtoolsPage(1), 'application/json', PAGE_BYTES)
    const pages = [first]
    for (let page = 2; page <= Math.min(totalPages(first), MAX_PAGES); page++) pages.push(await read(vtoolsPage(page), 'application/json', PAGE_BYTES))
    return pages.flatMap(json => ieeeEventsFromList(json, now))
  },
}
