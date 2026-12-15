import { compareProfileReceipts } from './campus-intake/publisherSchedules.mjs'
import { open } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { createAnnouncementReview } from './campus-intake/announcementReview.mjs'
import { compareAnnouncements } from './campus-intake/announcementComparison.mjs'
import { comparePublicCalendars, compareCalendarHistory } from './campus-intake/calendarComparison.mjs'
import { PROJECTED_PUBLISHERS, projectPublisherRecords } from './campus-intake/publisherReviewProjection.mjs'

async function readJson(path, limit) {
  const file = await open(path, 'r')
  try {
    if (!(await file.stat()).isFile()) throw Error('Expected a regular input file')
    const buffer = Buffer.alloc(limit + 1)
    let size = 0
    while (size <= limit) {
      const { bytesRead } = await file.read(buffer, size, buffer.length - size)
      if (!bytesRead) break
      size += bytesRead
    }
    if (size > limit) throw Error('Review input exceeds size limit')
    return JSON.parse(buffer.subarray(0, size).toString('utf8'))
  } finally {
    await file.close()
  }
}

function validateDiscoverExport(catalog) {
  if (!Array.isArray(catalog) || !catalog.length) throw Error('Empty Discover export')
  const ids = new Set()
  for (const event of catalog) {
    const day = new Date(event?.date + 'T00:00:00Z')
    const id = event?.id?.trim().toLowerCase()
    if (!id || ids.has(id) || !event.title?.trim() || !event.location?.trim() ||
        !Number.isFinite(+day) || day.toISOString().slice(0, 10) !== event.date ||
        typeof event.end !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.end) ||
        typeof event.start !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.start) || event.start >= event.end) throw Error('Invalid Discover export')
    ids.add(id)
  }
}

async function main() {
  const { values } = parseArgs({ options: Object.fromEntries(
    ['catalog', 'snapshot', 'gateway', 'sources', 'availability', 'previous'].map(option => [option, { type: 'string' }]),
  ) })
  if (!values.catalog || (!values.snapshot && !values.gateway) || (values.gateway && !values.sources)) {
    throw Error('Use --catalog FILE with --snapshot FILE or --gateway FILE --sources FILE')
  }
  const [catalog, snapshot, gateway, sources] = await Promise.all([
    readJson(values.catalog, 4_000_000),
    values.snapshot ? readJson(values.snapshot, 4_000_000) : null,
    values.gateway ? readJson(values.gateway, 256_000) : null,
    values.gateway ? readJson(values.sources, 64_000) : null,
  ])
  // A partial or empty Discover response would manufacture unmatched leads.
  // Keep offline signed-delivery replays independent of the scheduled health check.
  if (values.availability) {
    const health = await readJson(values.availability, 64_000)
    if (!Array.isArray(health?.unavailable) || health.unavailable.length) {
      throw Error('Discover sources unavailable')
    }
  }
  if (values.snapshot || values.availability) validateDiscoverExport(catalog)
  const now = new Date()
  const records = []
  const sourceHealth = []
  let calendarReview, registry
  if (values.snapshot) {
    if (snapshot?.version !== 1 || !Array.isArray(snapshot.results) || !snapshot.results.length) throw Error('Invalid independent intake snapshot')
    registry = await readJson(new URL('../data/campus-event-sources.json', import.meta.url), 100_000)
    const known = new Set(registry.sources.map(source => source.id))
    const calendarIds = new Set(registry.sources.filter(source => source.adapter === 'google-public-calendar').map(source => source.id))
    if (snapshot.results.some(result => calendarIds.has(result?.id))) {
      try { calendarReview = comparePublicCalendars(snapshot, catalog, registry, now) }
      catch { calendarReview = { status: 'invalid-receipt', published: 0 } }
    }
    for (const result of snapshot.results) {
      // Unknown configuration keys can contain private text. Never echo them.
      const source = known.has(result.id) ? result.id : 'unknown'
      const compared = ['scu-gallery-receptions', 'scu-bewell', 'scu-acmw-archive', 'scu-inclusive-newsletter', 'scu-cah-archive', 'scu-club-sports-newsletter', 'scu-luma'].includes(source)
      const received = source !== 'unknown' && ['received', 'partial'].includes(result.status) && Array.isArray(result.snapshot?.records)
      const checkedAt = result.checkedAt ?? snapshot.checkedAt
      const checked = Date.parse(checkedAt)
      if (!Number.isFinite(checked) || checked > now.getTime()) throw Error('Invalid source snapshot timestamp')
      sourceHealth.push({ source, compared: compared && received, status: received ? result.status : 'unavailable',
        checkedAt, ageMinutes: Math.floor((now.getTime() - checked) / 60_000),
        candidates: received ? result.snapshot.records.length : null })
      if (compared && received) records.push(...result.snapshot.records)
      if (received && PROJECTED_PUBLISHERS.includes(source)) {
        const health = sourceHealth[sourceHealth.length - 1]
        try {
          const projected = projectPublisherRecords(source, result.snapshot, checkedAt)
          health.compared = true
          health.projected = projected.records.length
          health.projectionRejected = projected.rejected
          records.push(...projected.records)
        } catch { health.projectionStatus = 'invalid-receipt' }
      }
    }
  }
  let rejected = 0
  if (gateway) {
    const review = createAnnouncementReview({
      sources, secret: process.env.SIDEQUEST_ANNOUNCEMENT_GATEWAY_KEY, clock: () => now.getTime(),
    })
    const deliveries = Array.isArray(gateway) ? gateway : [gateway]
    if (!deliveries.length || deliveries.length > 50) throw Error('Invalid number of signed deliveries')
    for (const { envelope, signature } of deliveries) {
      const delivery = review(envelope, signature)
      rejected += delivery.rejected
      records.push(...delivery.records)
    }
  }
  const profileHealth = sourceHealth.find(entry => entry.source === 'scu-mcc-profiles')
  let calendarHistory = calendarReview ? { status: 'baseline-not-supplied', published: 0 } : null
  if (profileHealth) profileHealth.profileReviewStatus = 'baseline-not-supplied'
  if (values.previous && (profileHealth || calendarReview)) {
    let previous, readable = false
    try { previous = await readJson(values.previous, 4_000_000); readable = true } catch {}
    if (profileHealth) {
      profileHealth.profileReviewStatus = readable ? 'baseline-incompatible' : 'baseline-unreadable'
      if (readable) {
        try {
          profileHealth.profileReview = compareProfileReceipts(previous, snapshot)
          profileHealth.profileReviewStatus = 'compared'
        } catch {}
      }
    }
    if (calendarReview) {
      calendarHistory = { status: readable ? 'baseline-incompatible' : 'baseline-unreadable', published: 0 }
      if (readable) {
        try { calendarHistory = compareCalendarHistory(previous, snapshot, catalog, registry, now) } catch {}
      }
    }
  }
  const report = compareAnnouncements(records, catalog, now)
  console.log(JSON.stringify({ ...report, sourceHealth, rejected, ...(calendarReview ? { calendarReview, calendarHistory } : {}) }, null, 2))
}

try {
  await main()
} catch {
  console.error('Announcement review failed. Check the input files, configured sources, and gateway signature.')
  process.exitCode = 1
}
