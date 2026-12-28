import { readPublic } from './independentSources.mjs'
import { campusParts } from './normalize.mjs'
import { parseTimeRange } from './newsletter.mjs'

const source = 'scu-inclusive-newsletter'
const months = 'January February March April May June July August September October November December'.split(' ')
const weekdays = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')
const root = 'https://www.scu.edu/email/inclusive-excellence-division/'
const pad = n => String(n).padStart(2, '0')

function issueUrl(year, month) {
  return root + months[month - 1].toLowerCase() + '-' + year + '-newsletter/'
}

// Match complete list entries. Never borrow a time from another item or its sublist.
function parseItem(text, year, month) {
  if (/@|https?:|\b(?:cancelled|canceled|postponed|private|deadline|members only|invite only|registration|doors open)\b/i.test(text)) return
  let title, weekday, day, clock, location
  const listing = /^([^:|]{2,100}): ([A-Za-z]+), (\d{1,2}) ([A-Za-z]+) \| ([^|]{3,40}) \| ([^|]{2,80})$/.exec(text)
  const notice = /^SAVE THE DATE! - ([A-Za-z]{3})\. (\d{1,2})\/(\d{1,2})\/(\d{2}) ([0-9: –-]{1,12}[ap]m) (.{2,90}?) - /i.exec(text)
  if (listing) {
    if (![months[month - 1], months[month - 1].slice(0, 3)].includes(listing[4])) return
    title = listing[1]
    weekday = listing[2]
    day = listing[3]
    clock = listing[5]
    location = listing[6]
  } else if (notice) {
    weekday = notice[1]
    month = Number(notice[2])
    day = notice[3]
    const noticeYear = 2000 + Number(notice[4])
    if (noticeYear < year || noticeYear > year + 1) return
    year = noticeYear
    clock = notice[5]
    title = notice[6]
    if (/^(?:or|and|to|[0-9]|[A-Z]{1,2}[SD]?T)\b/i.test(title)) return
    location = null
  } else return
  const date = year + '-' + pad(month) + '-' + pad(Number(day))
  const instant = new Date(date + 'T12:00:00Z')
  if (!Number.isFinite(+instant) || !instant.toISOString().startsWith(date)) return
  const expected = weekdays[instant.getUTCDay()]
  if (weekday !== (notice ? expected.slice(0, 3) : expected)) return
  const time = parseTimeRange(clock)
  if (!time?.end || time.passage !== clock) return
  return { title, date, start: time.start, end: time.end, location }
}

export function parseInclusiveIssue(html, year, month, now) {
  const url = issueUrl(year, month)
  if (!html.includes('<title>' + months[month - 1] + ' ' + year + ' Newsletter</title>') ||
      !html.includes(new URL(url).pathname) || !html.includes('Inclusive Excellence') ||
      !html.includes('</html>')) throw Error('Unrecognized SCU newsletter')
  const today = campusParts(now)
  const records = []
  let historical = 0
  const blocks = html.split(/<li\b[^>]*>/i).slice(1)
  if (!blocks.length) throw Error('Missing SCU newsletter list')
  for (const block of blocks) {
    const text = block.split(/<\/li>|<ul\b|<ol\b/i, 1)[0].replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&ndash;/g, '–').replace(/\s+/g, ' ').trim()
    const item = parseItem(text, year, month)
    if (!item) continue
    if (item.date < today.date || (item.date === today.date && item.start <= today.time)) {
      historical++
      continue
    }
    records.push({ ...item, source, issueUrl: url, reviewState: 'held',
      reasons: ['organizer-unverified', 'source-identity-review', 'duplicate-review-required',
        ...(!item.location ? ['location-unavailable'] : [])] })
  }
  return { records, historical, items: blocks.length }
}

export async function collectInclusiveNewsletters({ approvedRead = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead) throw Error('Public newsletter read approval required')
  const [year, month] = campusParts(now).date.split('-').map(Number)
  const records = [], issues = [], failures = []
  for (const [y, m] of [[year, month], month === 1 ? [year - 1, 12] : [year, month - 1]]) {
    const url = issueUrl(y, m)
    try {
      const html = await readPublic(url, 'text/html', fetchImpl)
      const result = parseInclusiveIssue(html, y, m, now)
      records.push(...result.records)
      issues.push({ url, items: result.items, historical: result.historical, upcoming: result.records.length })
    } catch {
      failures.push(url)
    }
  }
  if (!issues.length) throw Error('No readable SCU newsletters')
  return { source, complete: false, issues, failures, records }
}
