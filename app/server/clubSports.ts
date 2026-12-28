// SCU's public Club Sports list distinguishes approved home games from requests,
// trips and cancellations. Campus Recreation separately names the opponent and
// start in the venue calendar. Booking bounds include setup and teardown.
import { createHash } from 'node:crypto'
import { campusNow, isUpcoming, validateCatalogDraft, type CampusEvent } from '../src/model/eventCatalog'
import { campusAudience } from '../src/model/campusAudience'
import { CAMPUS_CALENDAR_SOURCE_LABEL, CLUB_SPORTS_PAGE, campusCalendarId } from '../src/model/campusCalendarId'
import type { CustomCalendarSource } from './campusCalendars'

const SOURCE_ID = 'scu-club-sports-dse'
const LIST = 'https://scu.dserec.com/api/clubsports/online/events/list'
const LIMIT = 500
const DAYS = 90
const HOUR = 60 * 60_000
const scheduleDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const spaces = [
  { field: 'Bellomy Field', name: 'Bellomy Field', resource: 'c_188aee7laa89sguenki0a4d2bcr5m' },
  { field: 'Malley Center Court', name: 'Malley Center Courts', resource: 'c_188f50q1dciogjipma1k2ff1ptahi' },
]
const teams = new Map([
  ['WLX', "Women's Lacrosse"], ['MLX', "Men's Lacrosse"],
  ['WRG', "Women's Rugby"], ['MRG', "Men's Rugby"], ['MVB', "Men's Volleyball"],
])
const spaceUrl = (resource: string) =>
  'https://calendar.google.com/calendar/ical/' + resource + '%40resource.calendar.google.com/public/basic.ics'

function listUrl(first: string, last: string): string {
  const local = (date: string) => {
    const [year, month, day] = date.split('-')
    return Number(month) + '/' + Number(day) + '/' + year
  }
  const query = new URLSearchParams({
    search: '', 'order[0]': 'calculated_start:asc', limit: String(LIMIT), page: '1',
    'filter[0]': 'date:' + local(first) + ',' + local(last), 'filter[1]': 'type:game,event,tournament',
  })
  const columns = ['name', 'club_name', 'type', 'field', 'calculated_start', 'calculated_end', 'calculated_status']
  columns.forEach((column, i) => query.set('visible_columns[' + i + ']', column))
  return LIST + '?' + query
}

const gameClock = /^(20\d\d-\d\d-\d\d) ((?:[01]\d|2[0-3]):[0-5]\d):00$/
const opponent = /^[a-zA-Z0-9][a-zA-Z0-9 .'-]{0,54}$/
const unclear = /\b(?:tbd|tba|cancel(?:l?ed)?|postponed|scrimmage|practice|private|tentative|closed|unknown)\b/i
const matchKey = (field: string, team: string, date: string, time: string) => [field, team, date, time].join('|')
const teamName = (name: string) => name === 'San Jose State' ? 'SJSU' : name

// The field calendar can span thousands of past bookings. Read only the few
// scalar fields needed for corroboration. No roster or description is used.
type Booking = { opponent: string; latestEnd: string }

function properties(body: string) {
  const values = new Map<string, string>()
  for (const line of body.split('\n')) {
    const match = /^([A-Z-]+)([:;])(.*)$/i.exec(line)
    if (!match) continue
    const key = match[1].toUpperCase()
    // Only unqualified, unambiguous values are usable for a match.
    values.set(key, values.has(key) || match[2] !== ':' ? '' : match[3])
  }
  return values
}

function venueGames(text: string, space: typeof spaces[number]): Map<string, Booking | null> {
  const raw = text.replace(/\r?\n[ \t]/g, '').replace(/\r\n/g, '\n').trim()
  const [header, ...blocks] = raw.split('\nBEGIN:VEVENT\n')
  const info = properties(header)
  if (!raw.startsWith('BEGIN:VCALENDAR\n') || !raw.endsWith('\nEND:VCALENDAR') ||
      info.get('X-WR-CALNAME') !== 'Campus Recreation-' + space.name + ' Events' ||
      info.get('VERSION') !== '2.0' || info.get('METHOD') !== 'PUBLISH' ||
      info.get('X-WR-TIMEZONE') !== 'America/Los_Angeles' ||
      blocks.length !== raw.split('\nEND:VEVENT\n').length - 1) {
    throw new Error('Unrecognized Club Sports venue calendar')
  }
  const games = new Map<string, Booking | null>()
  const ids = new Set<string>(), duplicate = new Set<string>()
  for (const block of blocks) {
    const id = /^UID:(.+)$/im.exec(block)?.[1]
    if (!id) continue
    if (ids.has(id)) duplicate.add(id)
    ids.add(id)
  }
  for (const block of blocks) {
    if (!block.includes('SUMMARY:CS - ')) continue
    const fields = properties(block.split('\nEND:VEVENT')[0])
    const uid = fields.get('UID')
    if (!uid || duplicate.has(uid) || fields.get('STATUS') !== 'CONFIRMED' ||
        (fields.has('CLASS') && fields.get('CLASS') !== 'PUBLIC') ||
        ['RRULE', 'RDATE', 'EXDATE', 'EXRULE', 'RECURRENCE-ID', 'DURATION'].some(key => fields.has(key))) continue
    const title = /^CS - ([A-Z]+) vs (.+?) @ (1[0-2]|[1-9])(?::([0-5]\d))?\s*([ap]m)$/i.exec(fields.get('SUMMARY') ?? '')
    const team = title && teams.get(title[1])
    if (!title || !team || !opponent.test(title[2]) || unclear.test(title[2])) continue
    const start = utc(fields.get('DTSTART') ?? ''), end = utc(fields.get('DTEND') ?? '')
    if (!start || !end || start >= end) continue
    const from = campusNow(start), to = campusNow(end)
    const hour = Number(title[3]) % 12 + (title[5].toLowerCase() === 'pm' ? 12 : 0)
    const time = String(hour).padStart(2, '0') + ':' + (title[4] ?? '00')
    if (from.date !== to.date || time < from.time || time >= to.time) continue
    const key = matchKey(space.field, team, from.date, time)
    games.set(key, games.has(key) ? null : { opponent: teamName(title[2]), latestEnd: to.time })
  }
  return games
}

function utc(value: string) {
  if (!/^20\d{6}T\d{6}Z$/.test(value)) return null
  const iso = value.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/, '$1-$2-$3T$4:$5:$6.000Z')
  const date = new Date(iso)
  return Number.isFinite(+date) && date.toISOString() === iso ? date : null
}

const requiredColumns = ['club_name', 'name', 'field', 'type', 'status', 'calculated_status', 'location',
  'home_events_off_campus', 'is_event_in_active_season', 'event_start', 'event_end', 'calculated_start', 'calculated_end']

export const CLUB_SPORTS_SOURCE: CustomCalendarSource = {
  kind: 'custom', id: SOURCE_ID, name: 'SCU Club Sports', everyMs: HOUR,
  async load(read, now) {
    const first = campusNow(now).date
    const until = new Date(Date.parse(first + 'T12:00:00Z') + DAYS * 24 * HOUR).toISOString().slice(0, 10)
    const [list, ...checks] = await Promise.all([
      read(listUrl(first, until), 'application/json'),
      ...spaces.map(async space => venueGames(await read(spaceUrl(space.resource), 'text/calendar', 2_000_000), space)),
    ])
    const body = JSON.parse(list)
    if (!Array.isArray(body?.data) || body.amount !== body.data.length || body.amount > LIMIT ||
        body.currentPage !== 1 || body.lastPage !== 1 || body.perPage !== LIMIT) {
      throw new Error('Incomplete Club Sports list')
    }
    const games = new Map(checks.flatMap(check => [...check]))
    const seen = new Set<number>()
    const accepted = new Map<string, CampusEvent | null>()
    for (const row of body.data) {
      if (!Number.isSafeInteger(row?.id) || row.id < 1 || seen.has(row.id)) throw new Error('Invalid Club Sports ID')
      if (!requiredColumns.every(key => Object.hasOwn(row, key))) throw new Error('Unknown Club Sports columns')
      seen.add(row.id)
      // "collage" is the portal's literal value for a home game. Away venues
      // can be called home too, so also require the explicit off-campus flag.
      if (row.type !== 'game' || row.location !== 'collage' || row.home_events_off_campus !== 0 ||
          row.is_event_in_active_season !== 1 || row.status !== 'event_approved' || row.calculated_status !== 'event_approved' ||
          row.event_start !== row.calculated_start || row.event_end !== row.calculated_end ||
          typeof row.name !== 'string' || !opponent.test(row.name) || unclear.test(row.name) ||
          typeof row.field !== 'string' || typeof row.club_name !== 'string' ||
          typeof row.event_start !== 'string' || typeof row.event_end !== 'string') continue
      const from = gameClock.exec(row.event_start), to = gameClock.exec(row.event_end)
      if (!from || !to || from[1] !== to[1] || from[1] < first || from[1] >= until || from[2] >= to[2]) continue
      const key = matchKey(row.field, row.club_name, from[1], from[2])
      const booking = games.get(key)
      if (accepted.has(key) || !booking || booking.opponent !== teamName(row.name) || to[2] > booking.latestEnd) {
        accepted.set(key, null)
        continue
      }
      // The public list has a date filter but no links to individual games.
      const day = scheduleDay.format(Date.parse(from[1] + 'T12:00:00Z'))
      const result = validateCatalogDraft({
        title: row.club_name + ' vs ' + row.name, hostName: 'SCU Club Sports',
        date: from[1], start: from[2], end: to[2], location: row.field,
        description: `Bring your SCU ACCESS card or mobile ID. Check ${day} on the club schedule for changes.` +
          CAMPUS_CALENDAR_SOURCE_LABEL + CLUB_SPORTS_PAGE,
      })
      if (result.error || !result.draft || !isUpcoming(result.draft, now) || !campusAudience(result.draft).keep) continue
      const id = campusCalendarId(createHash('sha256').update(SOURCE_ID + '\n' + row.id + '\n' + row.event_start).digest('hex'))
      accepted.set(key, { ...result.draft, id })
    }
    return [...accepted.values()].filter((row): row is CampusEvent => row !== null)
  },
}
