// Explicitly approved event slugs only. No personal calendar, email link crawling,
// recipient query parameters or automatic following of replacement notices.
import { readPublic } from './independentSources.mjs'
import { eventPageEvidence } from './publicEventEvidence.mjs'

const source = 'scu-luma'
const state = /<script id="__NEXT_DATA__" type="application\/json"(?:\s+crossorigin="anonymous")?\s*>([\s\S]*?)<\/script>/g
const utc = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.000)?Z$/
function agrees(stamp, seconds) {
  return typeof stamp === 'string' && utc.test(stamp) && Number.isFinite(seconds) &&
    Date.parse(stamp) === 1000 * seconds
}

async function readEvent(slug, now, fetchImpl) {
  const page = 'https://luma.com/' + slug
  const html = await readPublic(page, 'text/html', fetchImpl)
  const matches = [...html.matchAll(state)]
  if (matches.length !== 1) throw Error('Expected one Luma page state')
  const event = JSON.parse(matches[0][1])?.props?.pageProps?.initialData?.data?.event
  if (event?.visibility !== 'public' || event.url !== slug || event.location_type !== 'offline') {
    throw Error('Unverified public event')
  }
  const { records } = eventPageEvidence(html, { id: source, page }, { approvedRead: true, now })
  const [row] = records
  if (records.length !== 1 || !row.title || !row.location || event.name !== row.title ||
      !agrees(event.start_at, row.startEpochSeconds) || !agrees(event.end_at, row.endEpochSeconds) ||
      row.reasons.includes('outside-same-day-contract') || row.reasons.includes('status-review')) {
    throw Error('Missing or conflicting Luma evidence')
  }
  return row
}

export async function collectLumaPages({ approvedRead = false, slugs, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead || !Array.isArray(slugs) || !slugs.length || slugs.length > 12 ||
      slugs.some(slug => typeof slug !== 'string' || !/^[a-zA-Z0-9-]{2,120}$/.test(slug))) {
    throw Error('Expected approved public Luma event slugs')
  }
  const records = [], failures = []
  let historical = 0
  const unique = [...new Set(slugs)]
  for (const slug of unique) {
    try {
      const row = await readEvent(slug, now, fetchImpl)
      if (row.reasons.includes('already-started')) historical++
      else records.push(row)
    } catch {
      // Report only a configuration position for inaccessible or unlisted pages.
      failures.push(slugs.indexOf(slug))
    }
  }
  if (failures.length === unique.length) throw Error('No verified Luma pages')
  return { source, complete: false, received: unique.length, historical, records, failures }
}
