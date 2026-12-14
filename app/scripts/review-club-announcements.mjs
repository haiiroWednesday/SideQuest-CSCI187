import { open } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { createAnnouncementReview } from './campus-intake/announcementReview.mjs'
import { compareAnnouncements } from './campus-intake/announcementComparison.mjs'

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

async function main() {
  const { values } = parseArgs({ options: Object.fromEntries(
    ['catalog', 'snapshot', 'gateway', 'sources'].map(option => [option, { type: 'string' }]),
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
  const now = new Date()
  const records = []
  const sourceHealth = []
  if (snapshot) {
    if (snapshot.version !== 1 || !Array.isArray(snapshot.results)) throw Error('Invalid independent intake snapshot')
    for (const result of snapshot.results) {
      if (!['scu-bewell', 'scu-acmw-archive', 'scu-inclusive-newsletter', 'scu-cah-archive', 'scu-club-sports-newsletter', 'scu-luma'].includes(result.id)) continue
      const received = ['received', 'partial'].includes(result.status) && Array.isArray(result.snapshot?.records)
      const checkedAt = result.checkedAt ?? snapshot.checkedAt
      const checked = Date.parse(checkedAt)
      if (!Number.isFinite(checked) || checked > now.getTime()) throw Error('Invalid source snapshot timestamp')
      sourceHealth.push({ source: result.id, status: received ? result.status : 'unavailable',
        checkedAt, ageMinutes: Math.floor((now.getTime() - checked) / 60_000),
        candidates: received ? result.snapshot.records.length : null })
      if (received) records.push(...result.snapshot.records)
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
  const report = compareAnnouncements(records, catalog, now)
  console.log(JSON.stringify({ ...report, sourceHealth, rejected }, null, 2))
}

try {
  await main()
} catch {
  console.error('Announcement review failed. Check the input files, configured sources, and gateway signature.')
  process.exitCode = 1
}
