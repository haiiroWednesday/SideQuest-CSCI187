// Only the reviewed fields below leave the reader. Do not copy profile text or contact links.
import { readPublic } from './independentSources.mjs'
import { parseTimeRange } from './newsletter.mjs'
import { campusParts } from './normalize.mjs'

const clubs = [
  'asa', 'apsu', 'barkada', 'csa', 'hermanas', 'igwe', 'intandesh', 'jsa', 'hawaii', 'ksa',
  'lsu', 'qpoca', 'togetherladiesincolor', 'vsa', 'usaa-undocumented-student-allies-association',
  'mena-middle-eastern-north-african',
]
const gallery = [
  ['mayuko-ono-gray', 'Mayuko Ono Gray', 458168, 'Jan. 4 to Feb. 19', 'Feb. 18', '02-18'],
  ['looking-closely-observation--practice', 'Looking Closely', 506163, 'March 8 to April 16', 'April 8', '04-08'],
  ['senior-art-exhibition', 'Senior Art Exhibition', 506164, 'May 11 to June 11', 'May 14', '05-14'],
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
  return { slug, sourceUrl: 'https://www.mccscu.com/cultural-clubs/' + slug, claims,
    location: 'Shapell Lounge', reviewState: 'held', reasons: ['term-and-exceptions-unverified',
      'eligibility-review', ...(claims.length > 1 ? ['conditional-schedule'] : []),
      ...(claims.some(c => !c.end) ? ['end-unavailable'] : []), ...(slug === 'ksa' ? ['publisher-conflict'] : [])] }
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
      const keys = row.claims.map(c => {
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

export function parseReception(html, slug) {
  const [, name, parent, interval, day, date] = gallery.find(entry => entry[0] === slug)
  const lines = paragraphs(html)
  const receptions = lines.filter(line => /^Reception(?: Date)?:/.test(line))
  if (receptions.length !== 1 || !lines.some(line => line.startsWith('Exhibition Dates: ' + interval + ', 2027')) ||
      !html.includes('https://events.scu.edu/arts-and-sciences/event/' + parent + '-') ||
      /\b(?:cancell?ed|postponed|rescheduled|private reception)\b/i.test(lines.join(' '))) throw Error('Check exhibition')
  const match = /^Reception(?: Date)?: (.+?), (\d(?::\d\d)?-\d(?::\d\d)? p\.m\.),? Dowd Lobby$/.exec(receptions[0])
  if (!match || ![day,day + ', 2027'].includes(match[1])) throw Error('Check reception date')
  const time = parseTimeRange(match[2])
  if (!time?.end || time.start < '12:00' || time.start >= time.end) throw Error('Check reception time')
  return { source:'scu-gallery-receptions', issueUrl: galleryRoot + slug + '/', exhibitionId:parent,
    title:name + ' Reception', date:'2027-' + date, location:'Dowd Lobby', start:time.start, end:time.end,
    reviewState:'held', reasons:['source-identity-review','duplicate-review-required'] }
}

const galleryRoot = 'https://www.scu.edu/cas/art/gallery-exhibitions/gallery-exhibition-schedule/2026-2027/'
export async function collectSchedules(source, { approvedRead, now = new Date(), fetchImpl = fetch } = {}) {
  const mcc = source === 'scu-mcc-profiles'
  if (approvedRead !== true || (!mcc && source !== 'scu-gallery-receptions')) throw Error('Unapproved reader')
  const records = [], profiles = [], failures = [], malformed = []
  const today = campusParts(now)
  for (const slug of mcc ? clubs : gallery.map(entry => entry[0])) {
    const url = (mcc ? 'https://www.mccscu.com/cultural-clubs/' : galleryRoot) + slug + '/'
    let html
    try {
      html = await readPublic(mcc ? url.slice(0,-1) : url, 'text/html', fetchImpl)
      if (!/<\/html>/i.test(html)) throw Error('Incomplete page')
      if (mcc) profiles.push(parseProfile(html, slug))
      else {
        const row = parseReception(html, slug)
        if (row.date > today.date || (row.date === today.date && row.start > today.time)) records.push(row)
      }
    } catch {
      failures.push(slug)
      if (html !== undefined) malformed.push(slug)
    }
  }
  return { source, records, profiles, failures, malformed, complete:false }
}
