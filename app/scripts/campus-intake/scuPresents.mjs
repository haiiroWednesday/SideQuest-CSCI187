// Public box-office pages supply showtime evidence, not publication authority.
import { campusParts } from './normalize.mjs'
import { readPublic } from './independentSources.mjs'

const ORIGIN = 'https://scupresents.scu.edu'
const DANCE = 'scu-presents-dance'
const SEASON = 'scu-presents-theatre-music'
const indexes = new Map([
  [DANCE, ['/section/test-3-1h2q']],
  [SEASON, ['/section/test-2-nriz', '/section/test-1-4vd3']],
])
const REVIEW_DAYS = 90
const MAX_SECTION_PAGES = 40
const MAX_PAGES = 60
const BATCH_SIZE = 3

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return null
  const date = new Date(value)
  return Number.isFinite(+date) && date.toISOString() === value.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z') ? date : null
}

function plain(value) {
  return typeof value === 'string' && value.length <= 500 && !/[<>\u0000-\u001f]/.test(value) &&
    !/https?:\/\/|\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b/i.test(value) ? value.replace(/&amp;/gi, '&').trim() || null : null
}

// These pure functions are shared by the collector and bounded live contract probes.
export function discoverPresentsPages(html) {
  if (typeof html !== 'string' || Buffer.byteLength(html) > 1_000_000) throw Error('Invalid section HTML')
  const sectionPages = new Set()
  for (const [anchor] of html.matchAll(/<a\b[^>]*>/gi)) {
    if (!/\bclass="other-event-box-link"/i.test(anchor)) continue
    const path = /\bhref="(\/event\/[a-z0-9-]{1,120})"/i.exec(anchor)?.[1]
    if (!path) throw new Error('Unrecognized event link')
    sectionPages.add(ORIGIN + path)
  }
  if (!sectionPages.size || sectionPages.size > MAX_SECTION_PAGES) throw new Error('Unexpected section size')
  return [...sectionPages]
}

export function parsePresentsPage(html, sourceUrl, { source = DANCE, now = new Date() } = {}) {
  if (!indexes.has(source) || !Number.isFinite(+now) || typeof html !== 'string' || Buffer.byteLength(html) > 1_000_000 ||
      typeof sourceUrl !== 'string' || !/^https:\/\/scupresents\.scu\.edu\/event\/[a-z0-9-]{1,120}$/.test(sourceUrl)) {
    throw Error('Invalid public ticket page input')
  }
  const matches = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m => JSON.parse(m[1])).filter(item => item?.['@type'] === 'Event' && item.url === sourceUrl)
  if (matches.length !== 1) throw new Error('Expected one matching event on ticket page')
  const [event] = matches
  if (event.eventStatus !== 'https://schema.org/EventScheduled' ||
      event.eventAttendanceMode !== 'https://schema.org/OfflineEventAttendanceMode') return { omitted: 'other' }
  const start = timestamp(event.startDate)
  if (!start) return { omitted: 'missingStart' }
  if (start <= now || +start >= +now + REVIEW_DAYS * 86400000) return { omitted: 'outsideWindow' }
  const local = campusParts(start)
  const title = plain(event.name), location = plain(event.location?.name)
  // JSON-LD duration is not confirmed attendance evidence. Preserve only
  // a syntactically valid metadata timestamp, never a published end.
  const end = timestamp(event.endDate)
  return { record: { source, sourceUrl, checkedAt: now.toISOString(), title, location,
    date: local.date, start: local.time, end: null,
    evidence: { startDate: start.toISOString(), endDate: end?.toISOString() ?? null },
    reviewState: 'held', reasons: ['verify-performance-end', 'source-identity-review',
      ...(!title ? ['title-unavailable'] : []), ...(!location ? ['location-unavailable'] : []),
      ...(+start >= +now + 45 * 86400000 ? ['outside-runtime-window'] : [])] } }
}

export async function collectScuPresents({ approvedRead = false, now = new Date(), fetchImpl = fetch, source = DANCE } = {}) {
  if (!approvedRead) throw new Error('SCU Presents read approval required')
  const sections = indexes.get(source)
  if (!sections || !Number.isFinite(+now)) throw new Error('Unknown SCU Presents source or time')
  const pages = new Set(), failures = [], records = []
  let sectionsRead = 0
  for (const section of sections) {
    try {
      const html = await readPublic(ORIGIN + section, 'text/html', fetchImpl)
      const sectionPages = discoverPresentsPages(html)
      sectionsRead++
      for (const page of sectionPages) pages.add(page)
    } catch { failures.push({ sourceUrl: ORIGIN + section, error: 'section-unavailable-or-invalid' }) }
  }
  if (!sectionsRead || pages.size > MAX_PAGES) throw new Error('No supported SCU Presents sections or page limit exceeded')
  const omitted = { missingStart: 0, outsideWindow: 0, other: 0 }
  const urls = [...pages]
  for (let offset = 0; offset < urls.length; offset += BATCH_SIZE) {
    const batch = await Promise.all(urls.slice(offset, offset + BATCH_SIZE).map(async sourceUrl => {
      try {
        const html = await readPublic(sourceUrl, 'text/html', fetchImpl)
        return parsePresentsPage(html, sourceUrl, { source, now })
      } catch { return { failure: { sourceUrl, error: 'page-unavailable-or-invalid' } } }
    }))
    for (const result of batch) {
      if (result.record) records.push(result.record)
      else if (result.failure) failures.push(result.failure)
      else omitted[result.omitted]++
    }
  }
  return { provider: source, checkedAt: now.toISOString(), complete: failures.length === 0,
    sectionsRead, pages: pages.size, excludedMissingStart: omitted.missingStart, omitted, failures, records }
}
