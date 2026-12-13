import { campusParts } from './normalize.mjs'
import { readPublic } from './independentSources.mjs'
import { normalizeOrganizerExport } from './organizerExport.mjs'

const origin = 'https://events.sjsu.edu'
const concertGroupId = 43837759380849
const source = { id: 'sjsu-concerts-scu', page: origin }
const pageSize = 25
const maxPages = 4
const campusAddress = '500 El Camino Real, Santa Clara, CA 95053'
const campusVenue = 'Mission Santa Clara de Asís'

function eventUrl(value) {
  try {
    const url = new URL(value)
    if (url.origin === origin && !url.username && !url.password && !url.search &&
        !url.hash && /^\/event\/[a-z0-9_-]+$/.test(url.pathname)) return url.href
  } catch {
    // An invalid URL supplies no source evidence.
  }
  return null
}

function concertOccurrences(event) {
  if (event?.private !== false || event.publish_status !== 'published' ||
      event.show_in_listings !== true || event.status !== 'live' ||
      !['inperson', 'hybrid'].includes(event.experience) ||
      event.location_name !== campusVenue || event.address !== campusAddress ||
      !Array.isArray(event.groups) || !event.groups.some(item => item?.id === concertGroupId)) return []

  const url = eventUrl(event.localist_url)
  if (!url || !Number.isSafeInteger(event.id)) return []
  if (!Array.isArray(event.event_instances)) throw Error('Missing Localist occurrences')

  return event.event_instances.flatMap(item => {
    const occurrence = item?.event_instance
    if (occurrence?.all_day !== false || occurrence.event_id !== event.id ||
        !Number.isSafeInteger(occurrence.id) || occurrence.id <= 0) return []
    return [{
      occurrenceId: String(occurrence.id),
      title: event.title,
      organizer: 'SJSU School of Music',
      location: campusVenue,
      sourceUrl: url,
      startsAt: occurrence.start,
      endsAt: occurrence.end,
      status: 'scheduled',
      audience: null,
    }]
  })
}

/** Read published SJSU concerts and retain only verified timed Mission listings for review. */
export async function collectSjsuConcerts({ approvedRead = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead) throw Error('SJSU concert collection requires source approval')
  const start = campusParts(now).date
  const rows = []
  let totalPages
  for (let index = 1; index <= maxPages; index++) {
    const url = new URL('/api/2/events', origin)
    url.search = new URLSearchParams({
      group_id: String(concertGroupId), start, days: '45', pp: String(pageSize), page: String(index),
    })
    const { events, page } = JSON.parse(await readPublic(url.href, 'application/json', fetchImpl))
    if (!Array.isArray(events) || events.length > pageSize || page?.current !== index ||
        !Number.isInteger(page.total) || page.total < 0 || page.total > maxPages ||
        (totalPages !== undefined && totalPages !== page.total) ||
        events.some(item => !Number.isSafeInteger(item?.event?.id)) ||
        (page.total === 0 && events.length > 0) ||
        (!events.length && (page.total > 1 || (page.total === 1 && page.total_items !== 0)))) {
      throw Error('Invalid or incomplete Localist pages')
    }
    totalPages = page.total
    rows.push(...events.flatMap(item => concertOccurrences(item?.event)))
    if (index >= page.total) {
      const result = normalizeOrganizerExport({ version: 1, provider: source.id, events: rows },
        source, { approvedExport: true, now })
      const records = result.records
        .filter(record => record.start && !record.reasons.includes('already-started'))
        .map(record => ({
          ...record,
          reviewState: 'held',
          reasons: [...record.reasons, 'duplicate-review-required'],
        }))
      return { ...result, records, pages: index }
    }
  }
  throw Error('Localist page limit exceeded')
}
