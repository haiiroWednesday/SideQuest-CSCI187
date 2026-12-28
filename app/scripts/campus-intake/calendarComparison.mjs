// Review public calendar evidence against an existing Discover snapshot. Never publish.
import { createHash } from 'node:crypto'
import { registeredCalendarUrl } from './googlePublicCalendar.mjs'
import { campusParts } from './normalize.mjs'

// Mirrors the Google sources in server/campusCalendars.ts, not source approval status.
const RUNTIME_IDS = new Set([
  'scu-ecp-clubs-calendar', 'scu-engineering-clubs-calendar', 'scu-disc-calendar',
  'scu-forge-garden-calendar', 'scu-acm-calendar', 'scu-ai-kitchen-calendar', 'scu-xr-calendar',
])
const HORIZON = 45 * 86400000
// A current comparison uses the same six-hour freshness bound as the live cache.
const MAX_AGE = 6 * 3600000
const UID = /^[A-Za-z0-9._:@-]{1,160}$/
const API_ID = /^[A-Za-z0-9_-]{1,160}$/
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const REASONS = new Set(['title-unavailable', 'location-unavailable', 'organizer-unverified',
  'event-link-unavailable', 'start-unavailable', 'end-unavailable', 'status-review', 'canceled',
  'eligibility-review', 'already-started', 'outside-same-day-contract', 'source-record-conflict',
  'possible-duplicate', 'attendance-and-host-review', 'source-identity-review'])
const plain = value => typeof value === 'string' && value.length <= 500 &&
  !/[<>\u0000-\u001f]/.test(value) && !/https?:\/\/|\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b/i.test(value) ? value.trim() : ''
const key = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const stamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
const local = value => Number.isSafeInteger(value) && value >= 946684800 && value < 4102444800
  ? campusParts(new Date(value * 1000)) : null
const slot = row => JSON.stringify([row.date, row.start, key(row.title)])

export function expectedIcsRuntimeId(sourceId, uid, seconds) {
  if (typeof sourceId !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(sourceId) ||
      typeof uid !== 'string' || !UID.test(uid) || !local(seconds)) throw Error('Invalid lookup identity')
  const hash = createHash('sha256').update(`${sourceId}\n${uid}\n${new Date(seconds * 1000).toISOString()}`).digest('hex')
  return 'da2f880c-2a83-8d1a-8c05-' + hash.slice(0, 12)
}

function catalogIndex(catalog) {
  if (!Array.isArray(catalog) || !catalog.length || catalog.length > 10000) throw Error('Invalid catalog')
  const byId = new Map(), bySlot = new Map()
  for (const event of catalog) {
    if (!event || typeof event.id !== 'string' || !event.id.trim() || byId.has(event.id.toLowerCase()) ||
        typeof event.title !== 'string' || !event.title.trim() || typeof event.location !== 'string' || !event.location.trim() ||
        typeof event.date !== 'string' || !stamp(event.date + 'T00:00:00.000Z') || typeof event.start !== 'string' || !CLOCK.test(event.start) ||
        typeof event.end !== 'string' || !CLOCK.test(event.end) || event.end <= event.start) throw Error('Invalid catalog row')
    byId.set(event.id.toLowerCase(), event)
    const rows = bySlot.get(slot(event)) ?? []
    rows.push(event)
    bySlot.set(slot(event), rows)
  }
  return { byId, bySlot }
}

function differences(row, event) {
  return ['title', 'date', 'start', 'location', 'end'].filter(field =>
    field === 'end' && event.endAssumed === true || row[field] === null ||
    (['title', 'location'].includes(field) ? key(row[field]) !== key(event[field]) : row[field] !== event[field]))
}

function count(value) { return Number.isInteger(value) && value >= 0 && value <= 1000 }
function sourceReview(source, result, checkedAt, indices, now) {
  const id = source.id, empty = status => ({ source: id, status, records: [] })
  if (!['received', 'partial'].includes(result.status)) return empty('unavailable')
  if (id === 'scu-recreation-mpr') return empty('room-bookings-excluded')
  if (+now - Date.parse(checkedAt) > MAX_AGE) return empty('stale-receipt')
  const s = result.snapshot, url = registeredCalendarUrl(source)
  const ics = s?.transport === 'public-ics' && s.complete === false
  const api = s?.transport === undefined && s?.complete === true && Number.isInteger(s.pages) && s.pages >= 1 && s.pages <= 10
  if ((!ics && !api) || s.version !== 1 || s.provider !== id || s.checkedAt !== checkedAt ||
      !Array.isArray(s.records) || !count(s.received) || s.records.length > s.received) throw Error('Invalid calendar receipt')
  if (ics && s.feedUrl !== 'https://calendar.google.com/calendar/ical/' + encodeURIComponent(source.calendarId) + '/public/basic.ics') throw Error('Invalid feed provenance')
  const omissions = ics ? s.omitted : { unverifiedStart: s.excludedMissingStart, other: s.excludedOther, canceled: s.cancellations?.length }
  const fields = ics ? ['seriesOrRepeatedUid', 'unverifiedStart', 'outsideWindow', 'other'] : ['unverifiedStart', 'other', 'canceled']
  if (!omissions || fields.some(field => !count(omissions[field])) || Object.keys(omissions).length !== fields.length ||
      s.records.length + fields.reduce((sum, field) => sum + omissions[field], 0) !== s.received) throw Error('Invalid receipt accounting')
  const seen = new Set(), records = []
  for (const row of s.records) {
    if (!row || typeof row.providerId !== 'string' || !(ics ? UID : API_ID).test(row.providerId) || seen.has(row.providerId) ||
        row.provider !== id || row.sourceUrl !== url || row.checkedAt !== checkedAt || row.reviewState !== 'held' ||
        row.occurrenceKey !== id + (ics ? ':ical:' : ':') + row.providerId || !Array.isArray(row.reasons) ||
        !row.reasons.includes('attendance-and-host-review') || (ics && !row.reasons.includes('source-identity-review')) ||
        row.reasons.some(reason => !REASONS.has(reason))) throw Error('Invalid source identity')
    seen.add(row.providerId)
    const start = local(row.startEpochSeconds), end = local(row.endEpochSeconds)
    if (!start || start.date !== row.date || start.time !== row.start ||
        (row.endEpochSeconds !== null ? !end || end.time !== row.end : row.end !== null)) throw Error('Inconsistent calendar time')
    const validEnd = end && end.date === start.date && end.time > start.time && row.endEpochSeconds > row.startEpochSeconds
    const evidence = { title: plain(row.title) || null, location: plain(row.location) || null,
      date: start.date, start: start.time, end: validEnd ? end.time : null }
    const expected = ics && RUNTIME_IDS.has(id) ? expectedIcsRuntimeId(id, row.providerId, row.startEpochSeconds) : null
    const existing = expected ? indices.byId.get(expected) : null
    const candidates = existing ? [existing] : evidence.title ? indices.bySlot.get(slot(evidence)) ?? [] : []
    const reasons = [...new Set(row.reasons)]
    if (!evidence.title && !reasons.includes('title-unavailable')) reasons.push('title-unavailable')
    if (!evidence.location && !reasons.includes('location-unavailable')) reasons.push('location-unavailable')
    const incomplete = !evidence.title || !evidence.location || !validEnd || reasons.some(r => ['outside-same-day-contract', 'status-review', 'source-record-conflict'].includes(r))
    const match = reasons.includes('canceled') ? 'cancellation-review' : incomplete ? 'schedule-review'
      : reasons.includes('possible-duplicate') ? 'duplicate-evidence-review'
      : existing ? differences(evidence, existing).length ? 'runtime-id-detail-review' : 'runtime-id-match'
      : candidates.length > 1 ? 'ambiguous-title-slot' : candidates.length === 1 ? 'possible-title-slot-match'
      : row.startEpochSeconds * 1000 <= +now ? 'already-started'
      : row.startEpochSeconds * 1000 >= +now + HORIZON ? 'beyond-runtime-window'
      : source.access === 'verified-public-review-only' ? 'review-only-unmatched'
      : RUNTIME_IDS.has(id) ? 'unmatched-within-window' : 'not-in-runtime'
    records.push({ ...evidence, occurrenceKey: row.occurrenceKey, startEpochSeconds: row.startEpochSeconds,
      endEpochSeconds: row.endEpochSeconds, reviewState: 'held', match, reasons,
      existingId: existing?.id ?? null, candidates: candidates.map(event => ({ id: event.id, differingFields: differences(evidence, event) })) })
  }
  if (api && (!Array.isArray(s.cancellations) || new Set(s.cancellations).size !== s.cancellations.length ||
      s.cancellations.some(id => typeof id !== 'string' || !API_ID.test(id) || seen.has(id)))) throw Error('Invalid cancellation receipt')
  return { source: id, status: result.status, sourceUrl: url, transport: ics ? 'public-ics' : 'google-api',
    runtimeConfigured: RUNTIME_IDS.has(id), received: s.received, omitted: Object.fromEntries(fields.map(f => [f, omissions[f]])), records }
}

export function comparePublicCalendars(receipt, catalog, registry, now = new Date()) {
  if (receipt?.version !== 1 || receipt.published !== 0 || !stamp(receipt.checkedAt) || !Number.isFinite(+now) ||
      Date.parse(receipt.checkedAt) > +now || !Array.isArray(receipt.results) || receipt.results.length > 20 ||
      !Array.isArray(registry?.sources)) throw Error('Invalid collection receipt')
  const indices = catalogIndex(catalog), sources = new Map(), seen = new Set(), reports = []
  for (const source of registry.sources) {
    if (typeof source?.id !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(source.id) || sources.has(source.id)) throw Error('Invalid registry')
    sources.set(source.id, source)
  }
  for (const result of receipt.results) {
    const source = sources.get(result?.id)
    if (source?.adapter !== 'google-public-calendar') continue
    if (seen.has(source.id)) throw Error('Duplicate calendar receipt')
    seen.add(source.id)
    try { reports.push(sourceReview(source, result, receipt.checkedAt, indices, now)) }
    catch { reports.push({ source: source.id, status: 'invalid-receipt', records: [] }) }
  }
  const counts = {}
  for (const report of reports) for (const row of report.records) counts[row.match] = (counts[row.match] ?? 0) + 1
  return { version: 1, checkedAt: receipt.checkedAt, catalogSize: catalog.length, published: 0, complete: false, counts, sources: reports }
}

// Compare only validated, chronological receipts in the same transport namespace.
// A moved ICS instance may have a different runtime hash; expose only IDs that
// actually exist in the supplied current catalog. Absence never means cancellation.
export function compareCalendarHistory(previous, current, catalog, registry, now = new Date()) {
  if (!stamp(previous?.checkedAt) || !stamp(current?.checkedAt) || previous.checkedAt >= current.checkedAt ||
      Date.parse(current.checkedAt) - Date.parse(previous.checkedAt) > 7 * 86400000) throw Error('Invalid baseline chronology')
  const before = comparePublicCalendars(previous, catalog, registry, new Date(previous.checkedAt))
  const after = comparePublicCalendars(current, catalog, registry, now)
  const oldSources = new Map(before.sources.map(source => [source.source, source]))
  const usable = source => ['received', 'partial'].includes(source?.status)
  const sources = []
  for (const next of after.sources) {
    const old = oldSources.get(next.source)
    const status = !usable(next) ? 'source-unavailable' : !usable(old) ? 'baseline-unavailable'
      : old.transport !== next.transport ? 'transport-changed' : 'compared'
    if (status !== 'compared') { sources.push({ source: next.source, status, changes: [] }); continue }
    const oldRows = new Map(old.records.map(row => [row.occurrenceKey, row]))
    const newRows = new Map(next.records.map(row => [row.occurrenceKey, row]))
    const cancellations = new Set(next.transport === 'google-api' ? current.results.find(row => row.id === next.source).snapshot.cancellations : [])
    const changes = [], fields = ['date', 'start', 'end', 'startEpochSeconds', 'endEpochSeconds', 'title', 'location']
    let unchanged = 0
    for (const row of next.records) {
      const prior = oldRows.get(row.occurrenceKey)
      if (!prior) { changes.push({ occurrenceKey: row.occurrenceKey, status: 'newly-observed', existingId: row.existingId }); continue }
      const differingFields = fields.filter(field => row[field] !== prior[field])
      if (prior.reasons.slice().sort().join('|') !== row.reasons.slice().sort().join('|')) differingFields.push('reasons')
      if (!differingFields.length) { unchanged++; continue }
      changes.push({ occurrenceKey: row.occurrenceKey, status: 'change-review', differingFields,
        previous: Object.fromEntries(differingFields.map(field => [field, prior[field]])),
        current: Object.fromEntries(differingFields.map(field => [field, row[field]])),
        catalogEvidence: { previousSlotExistingId: prior.existingId, currentSlotExistingId: row.existingId } })
    }
    for (const row of old.records) {
      if (newRows.has(row.occurrenceKey)) continue
      const explicit = next.transport === 'google-api' && cancellations.has(row.occurrenceKey.slice(next.source.length + 1))
      changes.push({ occurrenceKey: row.occurrenceKey, status: explicit ? 'cancellation-evidence-review' : 'not-observed',
        existingId: row.existingId })
    }
    changes.sort((a, b) => a.occurrenceKey.localeCompare(b.occurrenceKey))
    sources.push({ source: next.source, status, unchanged, changes })
  }
  return { status: 'compared', published: 0, previousCheckedAt: before.checkedAt, currentCheckedAt: after.checkedAt, sources }
}
