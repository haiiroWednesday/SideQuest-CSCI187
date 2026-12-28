import { visitFeed } from './artsArchive.mjs'
import { exhibitionFeed } from './publisherSchedules.mjs'
import { publicPath } from './announcementReview.mjs'
import { campusParts, scuCalendarId } from './normalize.mjs'
import { isPresentsSource, isPresentsTicket, indexTicketCatalog, ticketCatalogEvidence,
  isMayerTheatreAlias, officialCalendarEvidence } from './ticketCatalogEvidence.mjs'

const key = value => typeof value === 'string'
  ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  : ''
const timed = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value ?? '')
const dated = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
const slotKey = row => dated(row.date) && timed(row.start) && key(row.location)
  ? JSON.stringify([row.date, row.start, key(row.location)])
  : null

// Only compare same-start tickets with a corroborated official card. A series credit
// can precede the full title, but a discussion after the show has its own title.
function relatedPerformance(row, event) {
  if (!isMayerTheatreAlias(row.location, event.location) || !officialCalendarEvidence(event)?.sourceUrl) return false
  const show = event.title.replace(/^.{1,80}\bseries\s+[-–—]\s+/i, '')
  return key(event.title) === key(row.title) || key(show) === key(row.title)
}

// A simultaneous event with a similar name in the same building merits a look.
// Never infer that different room names are equivalent or merge their IDs.
const generic = new Set(['the', 'and', 'for', 'with', 'club', 'event', 'meeting', 'session', 'workshop',
  'student', 'scu', 'hall', 'room', 'building', 'floor', 'center', 'campus', 'university'])
function relatedListing(row, event) {
  if (!timed(row.end) || event.endAssumed || event.end !== row.end) return false
  const words = value => new Set(key(value).split(' ').filter(word => word.length >= 3 && /\p{L}/u.test(word) && !generic.has(word)))
  const shared = (left, right) => {
    const other = words(right)
    return [...words(left)].filter(word => other.has(word)).length
  }
  return shared(row.location, event.location) >= 2 && shared(row.title, event.title) >= 2
}

function publicLink(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.search && !url.hash &&
      !url.username && !url.password && publicPath(url) ? url.href : null
  } catch {
    return null
  }
}

/** Compare evidence only. A collision or title disagreement never changes an event ID. */
export function compareAnnouncements(records, catalog, now = new Date()) {
  if (!Array.isArray(records) || !Array.isArray(catalog)) throw Error('Expected evidence and catalog arrays')
  if (catalog.some(event => !event || typeof event.id !== 'string' || !event.id ||
      typeof event.title !== 'string' || typeof event.location !== 'string' ||
      !dated(event.date) || !timed(event.start))) {
    throw Error('Invalid catalog snapshot')
  }
  const today = campusParts(now)
  const byId = new Map(catalog.map(event => [event.id.toLowerCase(), event]))
  const ticketIndex = indexTicketCatalog(catalog)
  const bySlot = new Map()
  const byTime = new Map()
  for (const event of catalog) {
    const slot = slotKey(event)
    if (!slot) continue
    if (!bySlot.has(slot)) bySlot.set(slot, [])
    bySlot.get(slot).push(event)
    const at = event.date + 'T' + event.start
    if (!byTime.has(at)) byTime.set(at, [])
    byTime.get(at).push(event)
  }
  const evidence = new Map()
  for (const row of records) {
    if (row?.reviewState !== 'held') continue
    const url = publicLink(row.sourceUrl ?? row.issueUrl)
    const source = row.provider ?? row.source
    if (!url || typeof source !== 'string' || !key(row.title)) continue
    const reasons = Array.isArray(row.reasons) ? row.reasons.filter(reason => typeof reason === 'string') : []
    const invalidClockRange = row.end != null && (!timed(row.end) || (timed(row.start) && row.end <= row.start))
    if (invalidClockRange && !reasons.includes('invalid-interval')) reasons.push('invalid-interval')
    // Keep malformed field evidence held without forwarding non-string date/time values.
    const date = dated(row.date) ? row.date : null
    const start = timed(row.start) ? row.start : null
    if (row.date != null && date === null && !reasons.includes('invalid-date')) reasons.push('invalid-date')
    if (row.start != null && start === null && !reasons.includes('invalid-start')) reasons.push('invalid-start')
    const claim = row.publisherClaim
    const gallery = source === 'scu-gallery-receptions'
    const feed = source === 'scu-cah-archive' ? visitFeed : gallery ? exhibitionFeed(row) : null
    const publisherClaim = feed && claim?.sourceUrl === feed &&
      timed(claim.start) && timed(claim.end) && claim.start < claim.end
      ? { sourceUrl:feed, start:claim.start, end:claim.end } : null
    if (gallery) {
      if (!publisherClaim && !reasons.includes('publisher-check-required')) reasons.push('publisher-check-required')
      if (publisherClaim && (publisherClaim.start !== start || publisherClaim.end !== row.end) &&
          !reasons.includes('publisher-time-conflict')) reasons.push('publisher-time-conflict')
    }
    // Group matching facts even when only one reminder carries an interval warning.
    const slot = invalidClockRange ? null : slotKey(row)
    const canceled = reasons.includes('canceled')
    const linkedProviderId = source === 'scu-engineering-newsletter' && typeof row.linkedProviderId === 'string' &&
      /^[1-9]\d{0,14}$/.test(row.linkedProviderId) && scuCalendarId(row.linkedProviderId) ? row.linkedProviderId : null
    const occurrence = !gallery && typeof row.occurrenceKey === 'string' && row.occurrenceKey
      ? JSON.stringify([source, row.occurrenceKey]) : linkedProviderId ? JSON.stringify([source, 'linked', linkedProviderId]) : null
    // Untimed notices without an ID cannot safely be grouped across issues.
    const organizer = row.listedCalendar ?? row.organizer ?? null
    const startEpochSeconds = row.startEpochSeconds ?? null
    const endEpochSeconds = row.endEpochSeconds ?? null
    const unique = JSON.stringify([source, occurrence, isPresentsSource(source) || (!occurrence && !slot) ? url : null, key(row.title),
      key(organizer), startEpochSeconds, endEpochSeconds, key(row.location), row.date, row.start, row.end ?? null, canceled, publisherClaim])
    const prior = evidence.get(unique)
    if (prior) {
      if (!prior.evidenceUrls.includes(url)) prior.evidenceUrls.push(url)
      prior.reasons = [...new Set([...prior.reasons, ...reasons])]
      continue
    }
    evidence.set(unique, { row, source, url, occurrence, organizer, startEpochSeconds, endEpochSeconds,
      date, start, publisherClaim, slot, canceled, linkedProviderId, reasons, evidenceUrls: [url] })
  }

  // A later reminder can change the review priority or rule out a same-day match.
  // Classify only after collecting all warnings for the same facts.
  const results = []
  const byOccurrence = new Map()
  for (const { row, source, url, occurrence, organizer, startEpochSeconds, endEpochSeconds,
    date, start, publisherClaim, slot, canceled, linkedProviderId, reasons, evidenceUrls } of evidence.values()) {
    const invalidInterval = reasons.includes('invalid-interval')
    const end = timed(row.end) && !invalidInterval ? row.end : null
    const eligibleStart = !invalidInterval && !reasons.includes('outside-same-day-contract') && date && start &&
      (row.date > today.date || (row.date === today.date && row.start > today.time))
    const exact = eligibleStart && slot ? bySlot.get(slot) ?? [] : []
    const sameTime = eligibleStart && slot ? byTime.get(row.date + 'T' + row.start) ?? [] : []
    const similar = exact.length ? exact : sameTime.filter(event => relatedListing(row, event))
    const performances = isPresentsTicket(source, url) ? sameTime.filter(event => relatedPerformance(row, event)) : []
    const linked = eligibleStart && linkedProviderId ? byId.get(scuCalendarId(linkedProviderId)) : null
    const ticketMatches = eligibleStart ? ticketCatalogEvidence(ticketIndex, source, url) : []
    const matches = [...similar, ...performances, ...(linked ? [linked] : []), ...ticketMatches]
    const candidates = [...new Map(matches.map(event => [event.id.toLowerCase(), event])).values()]
    const existing = candidates.length === 1 ? candidates[0] : null
    const match = canceled ? 'cancellation-review'
      : reasons.some(reason => ['superseded-page-review', 'publisher-time-conflict', 'publisher-check-required', 'reception-conflict', 'source-record-conflict', 'status-review'].includes(reason)) ? 'correction-review'
      : !eligibleStart || !key(row.location) ? 'schedule-review'
      : !candidates.length && reasons.includes('outside-runtime-window') ? 'schedule-review'
      : !candidates.length ? 'unmatched'
      : !existing ? 'ambiguous'
      : !exact.some(event => event.id === existing.id) || key(existing.title) !== key(row.title) || (timed(row.end) && (existing.endAssumed || row.end !== existing.end))
        ? 'detail-review' : 'possible-duplicate'
    const result = {
      source, sourceUrl: url, occurrenceKey: source === 'scu-gallery-receptions' ? null : row.occurrenceKey ?? null,
      organizer, startEpochSeconds, endEpochSeconds, evidenceUrls,
      title: row.title, location: row.location ?? null, date, start, end,
      ...(publisherClaim ? { publisherClaim } : {}),
      ...(linkedProviderId ? { linkedProviderId, linkedCatalogId: linked?.id ?? null } : {}),
      ...(ticketMatches.length ? { ticketCatalogIds: ticketMatches.map(event => event.id) } : {}),
      reviewState: 'held', match, reasons,
      candidates: candidates.map(event => ({
        id: event.id, title: event.title, location: event.location, host: event.hostName ?? null, end: event.endAssumed ? null : event.end ?? null,
      })),
    }
    results.push(result)
    if (occurrence) {
      if (!byOccurrence.has(occurrence)) byOccurrence.set(occurrence, [])
      byOccurrence.get(occurrence).push(result)
    }
  }
  for (const versions of byOccurrence.values()) {
    if (versions.length < 2) continue
    // Carry the old slot to a correction that moved or canceled the same source occurrence.
    const related = [...new Map(versions.flatMap(row => row.candidates).map(event => [event.id, event])).values()]
    for (const version of versions) {
      version.reasons = [...new Set([...version.reasons, 'source-record-conflict'])]
      version.relatedCandidates = related
      if (version.match !== 'cancellation-review') version.match = 'correction-review'
    }
  }
  const priority = ['cancellation-review', 'correction-review', 'ambiguous', 'detail-review', 'unmatched', 'schedule-review', 'possible-duplicate']
  const ordered = results.sort((a, b) => priority.indexOf(a.match) - priority.indexOf(b.match) ||
    (a.date ?? '').localeCompare(b.date ?? '') || (a.start ?? '').localeCompare(b.start ?? ''))
  const counts = Object.fromEntries(priority.map(match => [match, ordered.filter(row => row.match === match).length]))
  return { catalogSize: catalog.length, published: 0, counts, records: ordered }
}
