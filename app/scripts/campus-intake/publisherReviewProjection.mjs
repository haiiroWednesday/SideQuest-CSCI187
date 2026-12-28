// Project existing public publisher receipts into the held-only review contract.
// Never copy raw newsletter passages, contact fields, ticket metadata or private URLs.
export const PROJECTED_PUBLISHERS = ['scu-engineering-newsletter', 'sjsu-concerts-scu', 'scu-presents-dance', 'scu-presents-theatre-music']
const clock = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
const plain = value => typeof value === 'string' && value.length <= 500 &&
  !/[<>\u0000-\u001f]/.test(value) && !/https?:\/\/|\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b/i.test(value) ? value.trim() || null : null
const stamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value

function publicUrl(value, origin, path) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.origin === origin && !url.username && !url.password && !url.search && !url.hash &&
      path.test(url.pathname) ? url.href : null
  } catch { return null }
}

const engineeringPath = /^\/email\/engineering\/graduate-programs\/weekly-newsletters\/[fwspu]\d{2}-?w\d{1,2}\/?$/i
const officialPath = /^\/(?:event|live\/events)\/([1-9]\d{0,14})(?:[-/]|$)/
const officialId = link => {
  const url = publicUrl(link, 'https://events.scu.edu', officialPath)
  const id = url && officialPath.exec(new URL(url).pathname)?.[1]
  return id && Number(id) <= 0xffffffffffff ? id : null
}

// Newsletter prose and calendar cards can disagree even without an official
// occurrence link. Compare only matching titles within the same issue and date;
// mark a possible conflict without assigning a shared identity or selecting a time.
function newsletterTitle(value) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/\s*[-:–—]\s*(?:register|rsvp|apply)\s+by\b.*$/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+ceremony$/, '')
}

function reviewNewsletterSlots(groups) {
  for (const group of groups.values()) {
    const announcement = new Set(group.filter(row => row.part === 'announcement').map(row => row.record.start))
    const calendar = new Set(group.filter(row => row.part === 'calendar').map(row => row.record.start))
    if (!announcement.size || !calendar.size) continue
    for (const { part, record } of group) {
      if (!(part === 'announcement' ? calendar : announcement).has(record.start)) {
        record.reasons.push('publisher-time-conflict')
      }
    }
  }
}

export function projectPublisherRecords(provider, snapshot, checkedAt) {
  if (!PROJECTED_PUBLISHERS.includes(provider) || !stamp(checkedAt) || snapshot?.provider !== provider ||
      snapshot.checkedAt !== checkedAt || !Array.isArray(snapshot.records) || snapshot.records.length > 1000) {
    throw Error('Invalid publisher receipt')
  }
  const records = [], newsletterGroups = new Map()
  let rejected = 0
  for (const row of snapshot.records) {
    const engineering = provider === 'scu-engineering-newsletter', concert = provider === 'sjsu-concerts-scu'
    const state = engineering ? 'awaiting-review' : 'held'
    if (!row || (row.provider ?? row.source) !== provider || row.checkedAt !== checkedAt || row.reviewState !== state ||
        !date(row.date) || !clock(row.start) || !plain(row.title)) { rejected++; continue }
    const sourceUrl = engineering ? publicUrl(row.issueUrl, 'https://www.scu.edu', engineeringPath)
      : concert ? publicUrl(row.sourceUrl, 'https://events.sjsu.edu', /^\/event\/[a-z0-9_-]+$/)
      : publicUrl(row.sourceUrl, 'https://scupresents.scu.edu', /^\/event\/[a-z0-9-]{1,120}$/)
    if (!sourceUrl) { rejected++; continue }
    const reasons = ['source-identity-review', 'eligibility-review', 'duplicate-review-required']
    const location = plain(row.location)
    if (!location) reasons.push('location-unavailable')
    let end = row.end == null ? null : clock(row.end) && row.end > row.start ? row.end : null
    if (row.end != null && end === null) reasons.push('invalid-interval')
    let occurrenceKey = null, linkedProviderId = null
    if (engineering) {
      // Only a unique explicit public official link is corroboration; no ID is invented.
      const ids = Array.isArray(row.links) && row.links.length <= 100 ? [...new Set(row.links.map(officialId).filter(Boolean))] : []
      if (ids.length === 1 && row.linkedProviderId === ids[0]) linkedProviderId = ids[0]
    } else if (concert) {
      if (typeof row.providerId !== 'string' || !/^[1-9]\d{0,19}$/.test(row.providerId) ||
          row.occurrenceKey !== provider + ':' + row.providerId || !Array.isArray(row.reasons)) { rejected++; continue }
      occurrenceKey = row.occurrenceKey
      for (const reason of ['outside-same-day-contract', 'source-record-conflict', 'possible-duplicate', 'canceled', 'status-review']) {
        if (row.reasons.includes(reason)) reasons.push(reason)
      }
      if (reasons.includes('outside-same-day-contract')) end = null
    } else {
      // A ticket page is evidence of a showtime, not proof of an attendance end.
      end = null
      reasons.push('verify-performance-end')
      if (Array.isArray(row.reasons) && row.reasons.includes('outside-runtime-window')) reasons.push('outside-runtime-window')
    }
    if (end === null) reasons.push('end-unavailable')
    const record = { source: provider, sourceUrl, occurrenceKey, linkedProviderId, title: plain(row.title), location,
      date: row.date, start: row.start, end, reviewState: 'held', reasons }
    records.push(record)
    if (engineering && ['announcement', 'calendar'].includes(row.part)) {
      const title = newsletterTitle(record.title)
      if (title.split(' ').length >= 3) {
        const key = JSON.stringify([sourceUrl, row.date, title])
        const group = newsletterGroups.get(key) ?? []
        group.push({ part: row.part, record })
        newsletterGroups.set(key, group)
      }
    }
  }
  reviewNewsletterSlots(newsletterGroups)
  return { records, rejected }
}
