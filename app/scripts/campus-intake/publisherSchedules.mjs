// Only the reviewed fields below leave the reader. Do not copy profile text or contact links.
import { readPublic } from './independentSources.mjs'
import { parseTimeRange } from './newsletter.mjs'
import { campusParts } from './normalize.mjs'

// Manual transcription of the undated poster, kept separate from live claims.
// A new image needs fresh visual review. Never fill profile gaps from this table.
const poster = {
  observed: '2026-12-15',
  page: 'https://www.mccscu.com/calendar-events',
  image: 'https://images.squarespace-cdn.com/content/v1/602d60bdf31b0e49a2be2094/97a5989e-9445-41af-9b20-9983d7c5755b/Club+Meeting+Times.png',
  sha256: '23f57aec1541e42a3787dfcb51cd8cdf08fe0510ea99541f187e70cfb9870db6',
  claims: {
    asa: ['Wednesday', '17:00', '18:00'],
    apsu: ['Monday', '19:10', '20:10'],
    barkada: ['Tuesday', '19:10', '20:10'],
    csa: ['Monday', '18:05', '19:05'],
    hermanas: ['Thursday', '19:10', '20:10'],
    igwe: ['Wednesday', '18:05', '19:05'],
    intandesh: ['Wednesday', '19:10', '20:10'],
    jsa: ['Monday', '17:00', '18:00'],
    hawaii: ['Wednesday', '20:20', '21:20'],
    ksa: ['Tuesday', '20:20', '21:20'],
    lsu: ['Tuesday', '18:05', '19:05'],
    qpoca: ['Tuesday', '17:00', '18:00'],
    togetherladiesincolor: ['Thursday', '20:20', '21:20'],
    vsa: ['Tuesday', '18:30', '19:30', 'Graham Commons'],
    'usaa-undocumented-student-allies-association': ['Thursday', '18:05', '19:05'],
    'mena-middle-eastern-north-african': ['Monday', '20:20', '21:20'],
  },
}
const clubs = Object.keys(poster.claims)
// Some MCC profiles exceed 1 MB after decompression. Keep the larger cap local to these pages.
const MCC_PROFILE_MAX_BYTES = 2_000_000
const gallery = [
  ['mayuko-ono-gray', 'Mayuko Ono Gray', 458168, 'Jan. 4 to Feb. 19', 'Feb. 18', '02-18'],
  ['looking-closely-observation--practice', 'Looking Closely: Observation & Practice', 506163, 'March 8 to April 16', 'April 8', '04-08'],
  ['senior-art-exhibition', 'Senior Art Exhibition and Digital Design Showcase', 506164, 'May 11 to June 11', 'May 14', '05-14'],
]
const paragraphs = html => [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
  .map(m => m[1].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim())

function claim(line) {
  const match = /^(?:Every )?(Monday|Tuesday|Wednesday|Thursday|Friday)s?,? (?:at |@\s*)?(.+)$/.exec(line)
  const clock = match?.[2].replace(/\s+/g, ' ')
  const time = clock && parseTimeRange(clock)
  if (time && time.start < '12:00' && time.end >= '12:00' && !/a\.?m/i.test(clock)) {
    throw Error('Ambiguous morning start')
  }
  if (!time || time.passage !== clock || (time.end && time.end <= time.start)) throw Error('Unsupported clock')
  return { weekday: match[1], start: time.start, end: time.end ?? null }
}

export function parseProfile(html, slug) {
  const lines = paragraphs(html)
  const label = 'Meeting Day(s) & Time(s): '
  if (/\b(?:cancell?ed|postponed|rescheduled|no meetings?)\b/i.test(lines.join(' '))) throw Error('Review exception')
  const fields = lines.filter(line => line.startsWith(label))
  const first = lines.indexOf(fields[0])
  const last = lines.indexOf('Meeting Location: Shapell Lounge')
  if (!clubs.includes(slug) || fields.length !== 1 || ![1,2].includes(last - first) ||
      lines.filter(line => line.startsWith('Meeting Location:')).length !== 1) throw Error('Check meeting fields')
  const claims = [claim(fields[0].slice(label.length))]
  if (last === first + 2) {
    const after = /^\(After Week 6\): (.+)$/.exec(lines[first + 1])
    if (!after) throw Error('Unknown schedule condition')
    claims.push({ ...claim(after[1]), afterWeek: 6 })
  }
  const [weekday, start, end, venue] = poster.claims[slug]
  const conflicts = claims.some(c => c.weekday !== weekday || c.start !== start ||
    (c.end !== null && c.end !== end)) || (venue && venue !== 'Shapell Lounge')
  return { slug, sourceUrl: 'https://www.mccscu.com/cultural-clubs/' + slug, claims,
    location: 'Shapell Lounge', reviewState: 'held', reasons: ['term-and-exceptions-unverified',
      'eligibility-review', ...(conflicts ? ['poster-conflict'] : []), ...(claims.length > 1 ? ['conditional-schedule'] : []),
      ...(claims.some(c => !c.end) ? ['end-unavailable'] : []), ...(slug === 'ksa' ? ['publisher-conflict'] : []),
      ...(slug === 'csa' ? ['linked-calendar-ownership-unverified'] : [])] }
}

// Compare only successfully parsed profiles. Missing pages cannot cancel meetings.
export function changedProfiles(previous, current) {
  function index(rows) {
    const result = new Map()
    if (!Array.isArray(rows) || rows.length > clubs.length) throw Error('Invalid profile count')
    for (const row of rows) {
      if (!clubs.includes(row.slug) || result.has(row.slug) || row.reviewState !== 'held' ||
          row.sourceUrl !== 'https://www.mccscu.com/cultural-clubs/' + row.slug ||
          row.location !== 'Shapell Lounge' || !Array.isArray(row.claims) || ![1,2].includes(row.claims.length)) {
        throw Error('Invalid profile identity')
      }
      const required = ['term-and-exceptions-unverified','eligibility-review']
      if (row.claims.length > 1) required.push('conditional-schedule')
      if (row.claims.some(c => c.end === null)) required.push('end-unavailable')
      if (row.slug === 'ksa') required.push('publisher-conflict')
      if (row.slug === 'csa') required.push('linked-calendar-ownership-unverified')
      if (Object.keys(row).some(k => !['slug','sourceUrl','claims','location','reviewState','reasons'].includes(k)) ||
          !Array.isArray(row.reasons) || new Set(row.reasons).size !== row.reasons.length ||
          required.some(reason => !row.reasons.includes(reason)) ||
          row.reasons.some(reason => !required.includes(reason) && reason !== 'poster-conflict')) {
        throw Error('Invalid profile review fields')
      }
      const keys = row.claims.map(c => {
        if (Object.keys(c).some(k => !['start','end','weekday','afterWeek'].includes(k))) throw Error('Unknown field')
        const clock = v => typeof v === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)
        if (!clock(c.start) || (c.end !== null && (!clock(c.end) || c.end <= c.start)) ||
            !['Monday','Tuesday','Wednesday','Thursday','Friday'].includes(c.weekday) ||
            ![undefined,6].includes(c.afterWeek)) throw Error('Invalid schedule')
        return JSON.stringify([c.weekday,c.start,c.end,c.afterWeek])
      })
      if (row.claims.filter(c => c.afterWeek === undefined).length !== 1) throw Error('Ambiguous schedule')
      result.set(row.slug, keys.sort().join('|'))
    }
    return result
  }
  const old = index(previous)
  return [...index(current)].filter(([slug, key]) => old.has(slug) && old.get(slug) !== key).map(([slug]) => slug).sort()
}

const galleryRoot = 'https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/'

function receptionField(html, day) {
  const lines = paragraphs(html)
  const receptions = lines.filter(line => /^Reception(?: Date)?:/.test(line))
  const exhibitions = lines.filter(line => line.startsWith('Exhibition Dates: '))
  if (receptions.length !== 1 || exhibitions.length !== 1 ||
      /\b(?:cancell?ed|postponed|rescheduled|private reception)\b/i.test(lines.join(' '))) throw Error('Check exhibition')
  const match = /^Reception(?: Date)?: (.+?),? (\d(?::\d\d)?(?:-\d(?::\d\d)?)? p\.m\.),? Dowd Lobby$/.exec(receptions[0])
  if (!match || ![day,day + ', 2027'].includes(match[1])) throw Error('Check reception date')
  const time = parseTimeRange(match[2])
  if (!time || time.passage !== match[2] || time.start < '12:00' ||
      (time.end && time.start >= time.end)) throw Error('Check reception time')
  return { exhibition:exhibitions[0], start:time.start, end:time.end ?? null }
}

export function parseReception(html, slug, overview, today) {
  const [, name, parent, interval, day, date] = gallery.find(entry => entry[0] === slug)
  const item = receptionField(html, day)
  const expected = 'Exhibition Dates: ' + interval + ', 2027'
  const parentPrefix = 'https://events.scu.edu/arts-and-sciences/event/' + parent + '-'
  const links = [...html.matchAll(/\bhref="(https:\/\/events\.scu\.edu\/arts-and-sciences\/event\/[a-z0-9-]+)"/g)]
  if (!item.exhibition.startsWith(expected) || !links.some(m => m[1].startsWith(parentPrefix))) {
    throw Error('Check calendar parent')
  }
  const path = new URL(galleryRoot).pathname + slug + '/'
  const sections = overview.split(/<h2\b/i).filter(part => part.includes('href="' + path + '#'))
  if (sections.length !== 1) throw Error('Check annual listing')
  const summary = receptionField(sections[0], day)
  const reasons = ['source-identity-review','duplicate-review-required']
  if (!summary.exhibition.startsWith(expected)) {
    if (slug !== 'senior-art-exhibition' || summary.exhibition !== 'Exhibition Dates: May 10 to June 11, 2027') {
      throw Error('Review changed exhibition dates')
    }
    reasons.push('exhibition-date-conflict')
  }
  if (!item.end) reasons.push('end-unavailable')
  if (summary.start !== item.start || (summary.end && summary.end !== item.end)) reasons.push('reception-conflict')
  else if (!summary.end && item.end) reasons.push('detail-supplies-missing-end')
  const receptionDate = '2027-' + date
  const inWindow = receptionDate >= today && Date.parse(receptionDate) <= Date.parse(today) + 90 * 86400000
  if (!inWindow) reasons.push('outside-review-window')
  return { source:'scu-gallery-receptions', issueUrl:galleryRoot + slug + '/', exhibitionId:parent,
    overviewUrl:galleryRoot, overviewStart:summary.start, overviewEnd:summary.end, inWindow,
    title:name + ' Reception', date:receptionDate, location:'Dowd Lobby', start:item.start, end:item.end,
    reviewState:'held', reasons }
}

export async function collectSchedules(source, { approvedRead, now = new Date(), fetchImpl = fetch } = {}) {
  const mcc = source === 'scu-mcc-profiles'
  if (approvedRead !== true || (!mcc && source !== 'scu-gallery-receptions')) throw Error('Unapproved reader')
  const records = [], profiles = [], failures = [], malformed = []
  const today = campusParts(now)
  const overview = mcc ? null : await readPublic(galleryRoot, 'text/html', fetchImpl)
  if (!mcc && !/<\/html>/i.test(overview)) throw Error('Incomplete overview')
  const deferred = []
  for (const slug of mcc ? clubs : gallery.map(entry => entry[0])) {
    const url = (mcc ? 'https://www.mccscu.com/cultural-clubs/' : galleryRoot) + slug + '/'
    let html
    try {
      html = mcc
        ? await readPublic(url.slice(0, -1), 'text/html', fetchImpl, MCC_PROFILE_MAX_BYTES)
        : await readPublic(url, 'text/html', fetchImpl)
      if (!/<\/html>/i.test(html)) throw Error('Incomplete page')
      if (mcc) profiles.push(parseProfile(html, slug))
      else {
        const row = parseReception(html, slug, overview, today.date)
        if (row.date > today.date && !row.inWindow) {
          deferred.push(row)
          continue
        }
        if (row.date > today.date || (row.date === today.date && row.start > today.time)) records.push(row)
      }
    } catch {
      failures.push(slug)
      if (html !== undefined) malformed.push(slug)
    }
  }
  return { source, records, profiles, failures, malformed, complete:false,
    ...(mcc ? { historicalPoster:poster } : { deferred }) }
}

export function compareProfileReceipts(previous, current) {
  function profiles(receipt) {
    const matches = receipt.results.filter(r => r.id === 'scu-mcc-profiles')
    const stamp = new Date(receipt.checkedAt)
    if (receipt.version !== 1 || receipt.published !== 0 || matches.length !== 1 ||
        stamp.toISOString() !== receipt.checkedAt) throw Error('Invalid MCC receipt')
    const [result] = matches
    if (result.status === 'failed' && !result.snapshot) return []
    const { source, profiles, failures, records, complete } = result.snapshot
    if (source !== result.id || complete !== false || !Array.isArray(records) || records.length ||
        !Array.isArray(failures) || result.status !== (failures.length ? 'partial' : 'received')) {
      throw Error('Inconsistent MCC status')
    }
    const ids = [...profiles.map(r => r.slug), ...failures]
    if (ids.length !== clubs.length || !clubs.every(slug => ids.includes(slug))) throw Error('Incomplete MCC roster')
    return profiles
  }
  const before = profiles(previous)
  const after = profiles(current)
  if (previous.checkedAt >= current.checkedAt) throw Error('Expected chronological snapshots')
  const changed = changedProfiles(before, after)
  return clubs.map(slug => {
    const past = before.find(r => r.slug === slug)
    const present = after.find(r => r.slug === slug)
    const status = !present ? 'source-unverified' : !past ? 'newly-readable'
      : changed.includes(slug) ? 'schedule-change-review'
      : past.reasons.slice().sort().join() !== present.reasons.slice().sort().join() ? 'review-reasons-changed'
      : 'unchanged'
    return { slug, status }
  })
}
