// These pages are independent of the club directory. Weekly claims have no
// occurrence date and must never enter the dated announcement comparison.
import { isDeepStrictEqual } from 'node:util'
import { readPublic } from './independentSources.mjs'
import { parseTimeRange } from './newsletter.mjs'
import { campusParts } from './normalize.mjs'

const weekend = 'scu-family-weekend-schedule'
const pages = new Map([
  [weekend, 'https://www.scu.edu/familyweekend/schedule/'],
  ['scu-abide-schedule', 'https://abide.bridgewaysv.org/santaclara/'],
  ['scu-nsbe-schedule', 'https://nsbescu.org/'],
])
// Recognize the host as SCU prints it. Titles, dates, hours and venues are read afresh.
const hosts = [
  'Game Night Club', 'Asian Pacific Islander Student Union (APSU)',
  'Barkada (Filipino Student Association)', 'Speak Easy Improv Student Club',
  "CHAARG Women's Wellness Club", 'SCU A Cappella', 'Santa Clara Review', 'Ballroom Dance Association',
]
const holds = ['source-identity-review', 'eligibility-review', 'registration-review', 'duplicate-review-required']
const changes = /\b(?:cancell?ed|cancell?ation|postponed|rescheduled|moved to|no meetings?)\b/i
const unavailable = /\b(?:tba|tbd|to be (?:announced|determined|confirmed)|unknown|pending|sold out|changed|zoom|online|virtual)\b/i
const contact = /(?:https?:|www\.|\b[\w-]+\.(?:com|org|edu|net)\b|\d[\d ().-]{5,}\d)/i
const hhmm = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const dayLabel = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' })
const text = value => value.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ').trim()

function clock(value) {
  const parsed = parseTimeRange(value)
  if (!parsed || parsed.passage !== value || (parsed.end && parsed.end <= parsed.start) ||
      (parsed.start < '12:00' && !/am/i.test(value))) throw Error('Check published clock')
  return { start: parsed.start, end: parsed.end ?? null }
}

function weekly(html, source) {
  const abide = source.id === 'scu-abide-schedule'
  const headers = [...html.matchAll(/<h2>([^<>]+)<\/h2>\s*<h3>([^<>]+)<\/h3>/gi)]
    .filter(([, label]) => abide
      ? /^Weekly Bible Study and Fellowship starting (Fall|Winter|Spring|Summer) 20\d\d\.$/.test(label)
      : label === 'General Body Meetings')
  if (headers.length !== 1) throw Error('Check meeting heading')
  const [, label, line] = headers[0]
  const match = abide ? /^(\w+)s (.+) @ (Graham \d{3})$/.exec(line)
    : /^(\w+)'s @ (.+) in (Graham \d{3})$/.exec(line)
  if (!match || !/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.test(match[1])) {
    throw Error('Check club schedule')
  }
  const [, weekday, time, location] = match
  const { start, end } = clock(time)
  return { source: source.id, sourceUrl: source.page, weekday, start, end, location,
    startingTerm: abide ? label.split(' starting ')[1].slice(0, -1) : null,
    reviewState: 'held', reasons: ['term-and-exceptions-unverified', 'eligibility-review',
      ...(!end ? ['end-unavailable'] : [])] }
}

function weekendRecord({ organizer, title, date, start, end, location }) {
  if (!hosts.includes(organizer) || ![title, date, start, end, location].every(v => typeof v === 'string') ||
      !/^20\d\d-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date || !hhmm.test(start) || !hhmm.test(end) || start >= end ||
      !/^[\p{L}\d &()'.,:!-]{1,140}$/u.test(title) || !/^[\w ,&()'./-]{1,160}$/.test(location) ||
      [title, location].some(v => !/[a-z]/i.test(v) || unavailable.test(v) || changes.test(v) || contact.test(v))) {
    throw Error('Check student event')
  }
  return { source: weekend, sourceUrl: pages.get(weekend), organizer, title, date, start, end, location,
    reviewState: 'held', reasons: [...holds] }
}

// Receipts can come from disk. Never let a stale or cross-wired source change
// a publisher, drop its review flags or introduce alternative identity fields.
export function verifyWeekendReceipt(snapshot, checkedAt) {
  try {
    const records = snapshot.records.map(weekendRecord)
    if (new Set(records.map(r => r.organizer + '\n' + r.title)).size !== records.length) return false
    return isDeepStrictEqual(snapshot, { source: weekend, checkedAt, complete: false, records, profiles: [] })
  } catch { return false }
}

function eventCard(card, date) {
  const fields = card.split(/<br\s*\/?>/i).map(text).filter(Boolean)
  const organizer = fields[1]?.replace(/^Hosted by (?:the )?/, '')
  if (!hosts.includes(organizer)) {
    if (hosts.some(host => text(card).includes(host))) throw Error('Changed host layout')
    return null
  }
  // Discard only SCU's two known explanations. Other notes may affect entry or timing.
  const details = fields.slice(2)
  if (organizer === "CHAARG Women's Wellness Club" &&
      details[0] === '(Changing Health Attitudes & Actions to Recreate Girls)') details.shift()
  if (organizer === 'Asian Pacific Islander Student Union (APSU)' &&
      details[1] === '(lawn between Benson Memorial Center and University Library)') details.pop()
  const slot = /^([\d:]+[ap]m\s*[-–]\s*[\d:]+[ap]m) @ (.+)$/i.exec(details[0])
  if (/<(?!\/?(?:strong|em|br|span)\s*\/?>)/i.test(card) || !fields[1].startsWith('Hosted by ') ||
      details.length !== 1 || !slot) throw Error('Check club event layout')
  return weekendRecord({ organizer, title: fields[0], date, ...clock(slot[1]), location: slot[2] })
}

function weekendEvents(html, now) {
  const today = campusParts(now)
  const headings = [...html.matchAll(/<h1>Family Weekend (20\d\d)<\/h1>/g)]
  const year = headings[0]?.[1]
  if (headings.length !== 1 || +year < +today.date.slice(0, 4) || +year > +today.date.slice(0, 4) + 1) {
    throw Error('Check schedule edition')
  }
  const rows = new Map()
  const visible = text(html).replaceAll('Hosted by the ', 'Hosted by ')
  const panels = html.split(/<div id="d\.en\.\d+" class="default-accordion accordion-item\s*"/).slice(1)
  let previous = ''
  for (const panel of panels) {
    const label = /href="#(accordion-panel-\d+)".*?>\s*<h[23]\b[^>]*>([^<>]+)<\/h[23]>/.exec(panel)
    const body = /<div id="(accordion-panel-\d+)" class="collapse" role="tabpanel"[^>]*>([\s\S]*?)<\/div>/.exec(panel)
    if (!label || !body || /(?:aria-hidden="true"|display:\s*none|visibility:\s*hidden)/i.test(body[2]) ||
        body[1] !== label[1] || !label[2].endsWith(', ' + year) ||
        /<div\b/i.test(body[2])) throw Error('Check panel association')
    const day = new Date(label[2] + ' 00:00 UTC')
    if (dayLabel.format(day) !== label[2]) throw Error('Check schedule day')
    const date = day.toISOString().slice(0, 10)
    if (date <= previous) throw Error('Check schedule order')
    previous = date
    for (const [, card] of body[2].matchAll(/<p>([\s\S]*?)<\/p>/g)) {
      const row = eventCard(card, date)
      if (!row) continue
      const key = row.organizer + '\n' + row.title
      if (rows.has(key)) throw Error('Repeated or conflicting event')
      rows.set(key, row)
    }
  }
  // Fail closed if a host disappears into a changed panel or paragraph layout.
  const hostCount = hosts.reduce((total, name) => total + visible.split('Hosted by ' + name).length - 1, 0)
  if (!rows.size || rows.size !== hostCount) throw Error('Check student host count')
  return [...rows.values()].filter(row => row.date > today.date || (row.date === today.date && row.start > today.time))
}

export async function collectClubSchedule(source, { approvedRead, now = new Date(), fetchImpl = fetch } = {}) {
  if (approvedRead !== true || !pages.has(source?.id) || pages.get(source.id) !== source.page ||
      source.adapter !== 'club-schedule') throw Error('Unapproved club page')
  const page = await readPublic(source.page, 'text/html', fetchImpl)
  const html = page.replace(/<!--[\s\S]*?-->|<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
  if (!/<\/html>/i.test(html) || changes.test(text(html)) ||
      /<(?:del|s|strike|template)\b|<(?:div|section|article|main|p|span|aside|li)\b[^>]*\shidden\b/i.test(html)) throw Error('Check club page or exception')
  const dated = source.id === weekend
  return { source: source.id, checkedAt: now.toISOString(), complete: false,
    records: dated ? weekendEvents(html, now) : [], profiles: dated ? [] : [weekly(html, source)] }
}
