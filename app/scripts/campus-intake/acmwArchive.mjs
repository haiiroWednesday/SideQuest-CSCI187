import { readPublic } from './independentSources.mjs'
import { maxBytes, readCampaignArchive } from './campaignArchive.mjs'
import { isoDate, parseTimeRange } from './newsletter.mjs'

export const ACMW_FEED = 'https://us17.campaign-archive.com/feed?u=fdde31514ee30327007146546&id=e3ac79e8a9'
const source = 'scu-acmw-archive'
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const dateLine = /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),?\s+([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:,\s*(20\d{2}))?(?:\s*,\s*(.+))?$/i
const campusRoom = /^(?:Kenna|Bergin|Heafey|SCDI|Lucas|O'Connor|Daly Science|Dowd)\s+[A-Z]?\d{2,4}[A-Z]?$/i
const reviewOnly = /\b(?:cancelled|canceled|postponed|members only|invite only|private event)\b/i
const calendarMarker = /^(?:📅|📆|🗓️?)\s*/
const clockMarker = /^(?:⏰|🕐|🕑|🕒|🕓|🕔|🕕|🕖|🕗|🕘|🕙|🕚|🕛|🕜|🕝|🕞|🕟|🕠|🕡|🕢|🕣|🕤|🕥|🕦|🕧)\s*/

function textLines(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\b[^>]*>|<\/p\s*>|<\/div\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&ndash;|&#8211;/gi, '–').replace(/&mdash;|&#8212;/gi, '—')
    .replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"')
    .split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

function campaignRecords(html, url, published) {
  const start = /<hr\b[^>]*>\s*ACM-W Events(?:&nbsp;|\s)*<hr\b[^>]*>/i.exec(html)
  if (!start) return { recognized: false, cards: 0, records: [] }
  const tail = html.slice(start.index + start[0].length)
  const end = /<hr\b[^>]*>\s*Other Opportunities(?:&nbsp;|\s)*<hr\b[^>]*>/i.exec(tail)
  if (!end) return { recognized: false, cards: 0, records: [] }
  const blocks = tail.slice(0, end.index).split(/<table\b[^>]*\bclass="mcnTextBlock"[^>]*>/i).slice(1)
  if (!blocks.length && tail.slice(0, end.index).trim()) throw Error('Unknown ACM-W card layout')
  const records = []
  for (const block of blocks) {
    const [title, ...lines] = textLines(block)
    if (!title || title.length > 120 || /[<>@]/.test(title) || reviewOnly.test([title, ...lines].join(' '))) continue
    const dates = lines.filter(line => calendarMarker.test(line))
    const rooms = lines.filter(line => line.startsWith('📍'))
    const clocks = lines.filter(line => clockMarker.test(line))
    if (dates.length !== 1 || rooms.length !== 1) continue
    const dateText = dates[0].replace(calendarMarker, '')
    const match = dateLine.exec(dateText)
    const location = rooms[0].slice('📍'.length).trim()
    if (!match || !campusRoom.test(location) || clocks.length !== (match[5] ? 0 : 1)) continue
    const [, weekday, month, day, year, inlineTime] = match
    const date = isoDate(month, Number(day), published)
    if (!date || (year && !date.startsWith(year))) continue
    const dateObject = new Date(date + 'T12:00:00Z')
    if (
        weekdays[dateObject.getUTCDay()]?.toLowerCase() !== weekday.toLowerCase() ||
        Math.abs(dateObject - new Date(published + 'T12:00:00Z')) > 14 * 86_400_000) continue
    const clock = (inlineTime ?? clocks[0].replace(clockMarker, '')).trim()
    const time = parseTimeRange(clock)
    if (!time || time.passage !== clock) continue
    records.push({
      source, issueUrl: url, organizer: 'SCU ACM-W', title, date, start: time.start, end: time.end, location,
      reviewState: 'held',
      reasons: ['announcement-authority-review', 'source-identity-review', 'duplicate-review-required',
        ...(!time.end ? ['end-unavailable'] : [])],
    })
  }
  return { recognized: true, cards: blocks.length, records }
}

export function readAcmwArchive(xml, now) {
  return readCampaignArchive(xml, now, { source, label: 'ACM-W', campaignRecords })
}

export async function collectAcmwArchive({ approvedRead = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead) throw Error('Public ACM-W archive read approval required')
  return readAcmwArchive(await readPublic(ACMW_FEED, 'xml', fetchImpl, maxBytes), now)
}
