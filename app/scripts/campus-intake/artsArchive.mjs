import { maxBytes, readCampaignArchive } from './campaignArchive.mjs'
import { readPublic } from './independentSources.mjs'
import { isoDate, parseTimeRange } from './newsletter.mjs'

const source = 'scu-cah-archive'
const label = 'Center for the Arts and Humanities'
const feed = 'https://us6.campaign-archive.com/feed?u=ebea52bf09292745c0b4b713c&id=81ffaaa43c'
const dateLine = /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:st|nd|rd|th)?(?:, (20\d\d))?(?:,\s*(.+))?$/
const excluded = /\b(?:cancell?ed|postponed|rescheduled|invite[- ]only|members[- ]only|registration deadline|private event)\b/i
const logistical = /\b(?:doors?[- ]open|check[- ]?in|registration|register|rsvp|deadline|arrival|sign[- ]?in|tickets? on sale|ends? at)\b/i
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function clean(value) {
  return value.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&mdash;|&#8212;/g, '—').replace(/&ndash;|&#8211;/g, '–').replace(/\s+/g, ' ').trim()
}

// The May 19 issue printed 12:10 in a heading and 12:15 in the invitation.
// Reject conflicting restatements without treating a separate RSVP deadline as a start.
function contradicts(text, month, day, time) {
  const restated = /\b([A-Za-z]+) (\d{1,2})(?:st|nd|rd|th)?(?:,? 20\d{2})?,? (?:from|at) (\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s*(?:[-–—]|to)\s*\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?)/gi
  for (const [, word, number, range] of text.matchAll(restated)) {
    if (word.toLowerCase() !== month.toLowerCase() || Number(number) !== Number(day)) continue
    const repeat = parseTimeRange(range)
    if (!repeat || repeat.start !== time.start || repeat.end !== time.end) return true
  }
  return false
}

function venue(text) {
  const room = /\b(?:will be held in|join us in the) (Learning Commons \d{2,3}(?: \/ Viewing and Production Room [A-Z])?)(?=\.| and | on |$)/i.exec(text)
  if (room) return room[1]
  if (/will be held at the de Saisset\b/i.test(text)) return 'de Saisset Museum'
  if (/come out to the Benson California Mission Room\b/i.test(text)) return 'California Mission Room, Benson'
  return null
}

function campaignRecords(html, issueUrl, published) {
  const blocks = [...html.matchAll(/<td\b[^>]*class="mcnTextContent"[^>]*>([\s\S]*?)<\/td>/gi)]
    .map(match => match[1])
  const records = []
  let cards = 0
  for (let i = 0; i + 1 < blocks.length; i++) {
    const lines = blocks[i].split(/<br\s*\/?>/i).map(clean).filter(Boolean)
    const header = dateLine.exec(lines.pop() ?? '')
    const title = lines.join(' ')
    if (!header || !title || title.length > 140 || /[<>@]|https?:/i.test(title)) continue
    const [, weekday, month, day, year, inline] = header
    const date = isoDate(month, Number(day), published)
    const body = blocks[i + 1]
    const text = clean(body)
    if (!date || (year && !date.startsWith(year)) || weekdays[new Date(date).getUTCDay()] !== weekday ||
        excluded.test(title + ' ' + text) || /<br\s*\/?>\s*\w+day, /i.test(body)) continue

    function add(name, clock, location) {
      cards++
      const time = parseTimeRange(clock)
      if (logistical.test(name) || !time?.end || time.passage !== clock || /[<>@]|https?:/i.test(name + location)) return
      if (inline && contradicts(text, month, day, time)) return
      records.push({ source, issueUrl, title: name, date, start: time.start, end: time.end, location,
        reviewState: 'held', reasons: ['announcement-authority-review', 'source-identity-review',
          'duplicate-review-required', ...(!location ? ['location-unavailable'] : [])] })
    }

    if (inline) {
      add(title, inline, venue(text))
      continue
    }
    // Date-only headings can introduce multiple sessions with different rooms.
    for (const [, item] of body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
      const session = /^([^—]{2,80}) — (.{3,36}?) (?:at|in) (?:the )?(de Saisset Museum|St\. Clare Room, Learning Commons|California Mission Room, Benson|Recital Hall)$/.exec(clean(item))
      if (session) add(title + ' / ' + session[1], session[2], session[3])
    }
    // A second date in the invitation must agree with the heading.
    const invitation = /come out to the California Mission Room in Benson on (\w+), (\w+) (\d{1,2})(?:st|nd|rd|th)? from (.{3,32}?) for /i.exec(text)
    if (invitation && invitation[1] === weekday && invitation[2] === month && invitation[3] === day) {
      add(title, invitation[4], 'California Mission Room, Benson')
    }
  }
  return { recognized: cards > 0, cards, records }
}

export function readArtsArchive(xml, now) {
  return readCampaignArchive(xml, now, { source, label, campaignRecords })
}

export async function collectArtsArchive({ approvedRead = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead) throw Error('Public arts archive read approval required')
  return readArtsArchive(await readPublic(feed, 'xml', fetchImpl, maxBytes), now)
}
