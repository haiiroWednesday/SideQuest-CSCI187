// Public issue URLs verified via the publisher's "Read it online" links.
// Never follow registration forms, infer rooms or publish newsletter evidence.
import { readPublic } from './independentSources.mjs'
import { campusParts } from './normalize.mjs'
import { parseTimeRange } from './newsletter.mjs'

const source = 'scu-bewell'
const root = 'https://www.scu.edu/email/bewell/'
const issues = ['fall-2026/november-2026', 'fall-2026/december-2026']
const months = 'January February March April May June July August September October November December'.split(' ')
const pad = n => String(n).padStart(2, '0')
const plain = value => value.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim()
// The student digest flyer and both public issues disagree on these end times.
// Retain the issue's own time solely as evidence for a reviewer.
const disputed = new Set(['QPR/2027-01-12/14:30', 'QPR/2027-02-24/09:00'])

function session(text, type, issueUrl) {
  const match = /^([A-Za-z]+) (\d{1,2}), (20\d\d)(?: from |,? )(\d{1,2}(?::\d{2})?[ap]m\s*[-–]\s*\d{1,2}(?::\d{2})?[ap]m)(?:\. Register now! Lunch will be provided\.)?$/i.exec(text)
  if (!match) throw Error('Unsupported training notice')
  const [, month, day, year, clock] = match
  const date = year + '-' + pad(months.indexOf(month) + 1) + '-' + pad(Number(day))
  const time = parseTimeRange(clock)
  const instant = new Date(date + 'T12:00:00Z')
  if (!Number.isFinite(+instant) || !instant.toISOString().startsWith(date) ||
      !time?.end || time.passage !== clock || time.start >= time.end) throw Error('Unverified training schedule')
  const occurrenceKey = [type, date, time.start].join('/')
  return { source, issueUrl, occurrenceKey, title: type === 'QPR' ? 'QPR Training' : 'Mental Health First Aid',
    date, start: time.start, end: time.end, location: null, reviewState: 'held',
    reasons: ['location-unavailable', 'duplicate-review-required', 'source-identity-review',
      ...(disputed.has(occurrenceKey) ? ['flyer-end-conflict'] : [])] }
}

export function parseBeWell(html, issue, now) {
  if (!issues.includes(issue)) throw Error('Unknown BeWell issue')
  const issueUrl = root + issue + '/'
  const [month, year] = issue.split('/')[1].split('-')
  if (!html.includes('<title>' + month[0].toUpperCase() + month.slice(1) + ' ' + year + '</title>') ||
      !html.includes('href="' + new URL(issueUrl).pathname + '"') || !html.includes('</html>')) {
    throw Error('Unrecognized BeWell issue')
  }
  const sections = html.split(/<h4\b[^>]*>/i).slice(1).filter(block => plain(block.split('</h4>')[0]) === 'MHFA/QPR Training - Winter Term')
  if (sections.length !== 1 || /\b(cancelled|canceled|postponed|rescheduled|correction|private|members only|deadline)\b/i.test(plain(sections[0].replace(/<[^>]*>/g, ' ')))) {
    throw Error('Training section needs review')
  }
  const blocks = sections[0].split(/<ul\b[^>]*>/i)
  if (blocks.length !== 3 || !plain(blocks[0]).includes('Mental Health First Aid') ||
      !plain(blocks[1].split('</ul>')[1] ?? '').includes('QPR')) throw Error('Ambiguous training lists')
  // Both pinned issues advertise the same winter schedule. Re-review changes
  // before silently accepting a partial list or moving an occurrence.
  const expected = new Set([...disputed, 'QPR/2027-02-11/13:00', 'MHFA/2027-01-29/09:00'])
  const today = campusParts(now)
  const records = []
  let historical = 0
  for (const [index, part] of blocks.slice(1).entries()) {
    const [list, tail] = part.split('</ul>')
    const entries = [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
    if (tail === undefined || entries.length !== (index ? 3 : 1) || entries.length !== (list.match(/<li\b/gi) ?? []).length) {
      throw Error('Incomplete training list')
    }
    for (const entry of entries) {
      const row = session(plain(entry[1]), index ? 'QPR' : 'MHFA', issueUrl)
      if (!expected.delete(row.occurrenceKey)) throw Error('Unexpected winter session')
      if (row.date < today.date || (row.date === today.date && row.start <= today.time)) historical++
      else records.push(row)
    }
  }
  return { records, historical }
}

export async function collectBeWell({ approvedRead = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!approvedRead) throw Error('Public issue approval required')
  const records = [], received = [], failures = []
  for (const issue of issues) {
    const url = root + issue + '/'
    try {
      const result = parseBeWell(await readPublic(url, 'text/html', fetchImpl), issue, now)
      records.push(...result.records)
      received.push({ url, historical: result.historical, upcoming: result.records.length })
    } catch {
      failures.push(url)
    }
  }
  if (!received.length) throw Error('No readable training issues')
  return { source, complete: false, records, issues: received, failures }
}
