import { verifyWeekendReceipt } from './clubSchedule.mjs'

// One collection receipt uses a single clock for every source. Reject stale,
// contradictory or duplicated evidence before it can generate current leads.
const MAX_AGE = 6 * 3600000
const stamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value

export function inspectAnnouncementReceipt(receipt, registry, now = new Date()) {
  if (receipt?.version !== 1 || (receipt.published !== undefined && receipt.published !== 0) ||
      !stamp(receipt.checkedAt) || !Number.isFinite(+now) || Date.parse(receipt.checkedAt) > +now ||
      !Array.isArray(receipt.results) || !receipt.results.length || receipt.results.length > 20 ||
      !Array.isArray(registry?.sources)) throw Error('Invalid independent intake snapshot')
  const known = new Set()
  for (const source of registry.sources) {
    if (typeof source?.id !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(source.id) || known.has(source.id)) throw Error('Invalid registry')
    known.add(source.id)
  }
  const counts = new Map()
  for (const result of receipt.results) {
    if (known.has(result?.id)) counts.set(result.id, (counts.get(result.id) ?? 0) + 1)
  }
  const age = +now - Date.parse(receipt.checkedAt)
  return receipt.results.map(result => {
    const source = known.has(result?.id) ? result.id : 'unknown'
    const base = { source, compared: false, checkedAt: receipt.checkedAt, ageMinutes: Math.floor(age / 60000), candidates: null }
    const rejected = status => ({ result, health: { ...base, status }, usable: false })
    if (source === 'unknown') return rejected('unavailable')
    if (counts.get(source) !== 1) return rejected('duplicate-receipt')
    if ((result.checkedAt !== undefined && result.checkedAt !== receipt.checkedAt) ||
        (result.snapshot?.checkedAt !== undefined && result.snapshot.checkedAt !== receipt.checkedAt)) return rejected('invalid-receipt')
    if (age > MAX_AGE) return rejected('stale-receipt')
    if (result.status === 'failed') return rejected('unavailable')
    if (!['received', 'partial'].includes(result.status) || !Array.isArray(result.snapshot?.records) ||
        result.snapshot.records.length > 1000) return rejected('invalid-receipt')
    if (source === 'scu-family-weekend-schedule' &&
        (result.status !== 'received' || !verifyWeekendReceipt(result.snapshot, receipt.checkedAt))) {
      return rejected('invalid-receipt')
    }
    return { result, health: { ...base, status: result.status, candidates: result.snapshot.records.length }, usable: true }
  })
}
