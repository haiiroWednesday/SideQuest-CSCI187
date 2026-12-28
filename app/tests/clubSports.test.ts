import { describe, expect, it, vi } from 'vitest'
import { CLUB_CALENDARS, createCampusCalendarCatalog, type SourceReader } from '../server/campusCalendars'
import { CLUB_SPORTS_SOURCE as sports } from '../server/clubSports'
import { CLUB_SPORTS_PAGE, campusCalendarSourceName, isCampusCalendarId, parseCampusCalendarSource } from '../src/model/campusCalendarId'
import { createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { toStub } from '../src/controller/screenModels'
import registry from '../data/campus-event-sources.json'

const today = new Date('2026-12-28T12:00:00Z')
const start = '2027-01-24 11:00:00', end = '2027-01-24 13:30:00'
const game = {
  id: 17, club_name: "Women's Lacrosse", name: 'Stanford', type: 'game', field: 'Bellomy Field',
  event_start: start, calculated_start: start, event_end: end, calculated_end: end,
  location: 'collage', home_events_off_campus: 0, is_event_in_active_season: 1,
  status: 'event_approved', calculated_status: 'event_approved',
}
const entry = [
  'BEGIN:VEVENT', 'UID:field-1', 'SUMMARY:CS - WLX vs Stanford @ 11am',
  'DTSTART:20270124T173000Z', 'DTEND:20270124T220000Z', 'STATUS:CONFIRMED', 'END:VEVENT',
].join('\n')
const schedule = (data: object[], metadata = {}) => JSON.stringify({
  data, amount: data.length, perPage: 500, currentPage: 1, lastPage: 1, ...metadata,
})
const calendar = (name: string, events: string) => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'METHOD:PUBLISH', 'X-WR-CALNAME:Campus Recreation-' + name + ' Events',
  'X-WR-TIMEZONE:America/Los_Angeles', events, 'END:VCALENDAR',
].join('\n')
const reader = (list: string, field = entry, court = ''): SourceReader => async (url, type) => {
  if (type === 'application/json') return list
  return url.includes('188aee') ? calendar('Bellomy Field', field) : calendar('Malley Center Courts', court)
}
const load = (games: object[], field = entry) => sports.load(reader(schedule(games), field), today)

describe('SCU club games', () => {
  it('follows the public list, preserves its clocks and ignores setup, travel and personal fields', async () => {
    const read = vi.fn(reader(schedule([{ ...game, notes: 'Do not copy', departure_date: '09:30' }])))
    const [event] = await sports.load(read, today)
    expect(CLUB_CALENDARS).toContain(sports)
    expect(registry.sources.find(s => s.id === sports.id)?.page).toBe(CLUB_SPORTS_PAGE)
    const url = new URL(read.mock.calls[0][0])
    expect(url.origin + url.pathname).toBe('https://scu.dserec.com/api/clubsports/online/events/list')
    expect(url.searchParams.get('filter[0]')).toBe('date:12/28/2026,3/28/2027')
    expect(read.mock.calls.filter(c => c[1] === 'text/calendar' && c[2] === 2_000_000)).toHaveLength(2)
    expect(event).toMatchObject({ title: "Women's Lacrosse vs Stanford", hostName: 'SCU Club Sports',
      date: '2027-01-24', start: '11:00', end: '13:30', location: 'Bellomy Field' })
    expect(event.endAssumed).toBeUndefined()
    expect(event.description).not.toMatch(/09:30|Do not copy|api\//)
    expect(event.description.endsWith(CLUB_SPORTS_PAGE)).toBe(true)
    expect(isCampusCalendarId(event.id)).toBe(true)
    const stub = toStub(event, today, new Set(), null)
    expect(stub).toMatchObject({ sourceUrl: CLUB_SPORTS_PAGE, sourceName: 'SCU Club Sports schedule' })
    expect(stub.description).not.toContain('Calendar:')
    expect(stub.description).toContain('Jan 24')
    expect((await load([{ ...game, id: 22, type: 'event' }, game]))[0].id).toBe(event.id)
    expect(await sports.load(read, new Date('2027-01-24T21:30:00Z'))).toEqual([])
  })

  it('accepts only the exact public link', () => {
    expect(parseCampusCalendarSource(CLUB_SPORTS_PAGE)).toBe(CLUB_SPORTS_PAGE)
    expect(campusCalendarSourceName(CLUB_SPORTS_PAGE)).toBe('SCU Club Sports schedule')
    for (const suffix of ['?token=other', '/admin', '#other']) expect(parseCampusCalendarSource(CLUB_SPORTS_PAGE + suffix)).toBeNull()
    expect(parseCampusCalendarSource(CLUB_SPORTS_PAGE.replace('scu.', 'example.'))).toBeNull()
  })

  it('requires approved same-day home games with exact matching local clocks', async () => {
    for (const change of [
      { status: 'event_canceled' }, { calculated_status: 'travel_approved' }, { status: 'event_pending' },
      { status: 'event_disapproved' }, { type: 'tournament' }, { location: 'away' },
      { home_events_off_campus: 1 }, { is_event_in_active_season: 0 }, { field: 'Fremont' },
      { event_end: null }, { event_start: end }, { calculated_end: start }, { field: '' },
      ...['2028-01-24 13:30:00', '2027-01-24 25:00:00', '2027-01-24 14:01:00', '2027-01-24 13:30:01', start]
        .map(value => ({ event_end: value, calculated_end: value })),
    ]) expect(await load([{ ...game, ...change }]), JSON.stringify(change)).toEqual([])
    expect(await load([{ ...game, name: 'TBD Team' }], entry.replace('Stanford', 'TBD Team'))).toEqual([])
  })

  it('rejects mismatched, ambiguous and withdrawn venue claims, even under a matching date', async () => {
    for (const field of [
      '', entry.replace('WLX', 'MLX'), entry.replace('Stanford', 'UCLA'), entry.replace('11am', '10am'),
      entry.replace('11am', '11am/1pm'), entry.replace('CONFIRMED', 'CANCELLED'),
      entry.replace('STATUS', 'class;VALUE=TEXT:PRIVATE\nSTATUS'), entry.replace('STATUS', 'CLASS:PRIVATE\nSTATUS'), entry.replace('DTSTART', 'RRULE:FREQ=WEEKLY\nDTSTART'),
      entry.replace('173000Z', '193000Z'), entry.replace('173000Z', '173000'),
      entry.replace('DTSTART', 'DTSTART:20270124T173000Z\nDTSTART'),
      entry + '\n' + entry.replace('field-1', 'field-2'), entry + '\n' + entry.replace('CONFIRMED', 'CANCELLED'),
    ]) expect(await load([game], field), field).toEqual([])
    expect(await load([game, { ...game, id: 42 }])).toEqual([])
    const clash = { ...game, id: 40, name: 'Another team' }
    expect(await load([clash, game])).toEqual([])
    expect(await load([game, clash])).toEqual([])
    expect((await load([{ ...game, event_end: '2027-01-24 14:00:00', calculated_end: '2027-01-24 14:00:00' }]))[0].end).toBe('14:00')
    expect(await sports.load(reader(schedule([game]), '', entry), today)).toEqual([])
  })

  it('checks a second venue after the daylight saving change and excludes day 90', async () => {
    const row = { ...game, club_name: "Men's Volleyball", field: 'Malley Center Court',
      event_start: '2027-03-28 16:00:00', calculated_start: '2027-03-28 16:00:00',
      event_end: '2027-03-28 18:00:00', calculated_end: '2027-03-28 18:00:00' }
    const match = entry.replace('WLX', 'MVB').replace('11am', '4 PM')
      .replace('20270124T173000Z', '20270328T223000Z').replace('20270124T220000Z', '20270329T020000Z')
    const read = reader(schedule([row]), '', match)
    expect(await sports.load(read, today)).toEqual([])
    expect((await sports.load(read, new Date('2026-12-29T08:00Z')))[0]).toMatchObject({ start: '16:00', end: '18:00' })
  })

  it('fails a partial response rather than replacing a good calendar with it', async () => {
    for (const bad of [schedule([game, game]), schedule([game], { lastPage: 2 }),
      schedule([game], { amount: 2 }), schedule([{ ...game, id: 0 }]), schedule([{ ...game, club_name: undefined }]), '{}', '']) {
      await expect(sports.load(reader(bad), today)).rejects.toThrow()
    }
    await expect(sports.load(async (url, type) => type === 'text/calendar' ? 'BEGIN:VCALENDAR' : reader('[]')(url, type), today)).rejects.toThrow(/venue/)
  })

  it('keeps the last complete read over a failure, then drops a canceled game on refresh', async () => {
    let clock = +today, data = schedule([game])
    const fetcher = vi.fn(async (url: unknown) => {
      const type = String(url).endsWith('.ics') ? 'text/calendar' : 'application/json'
      return new Response(await reader(data)(String(url), type), { headers: { 'Content-Type': type } })
    })
    const base = createEventCatalog(createInMemoryEventTable(), () => today)
    const live = createCampusCalendarCatalog(base, { publish: vi.fn() }, {
      sources: [sports], clock: () => clock, fetcher, log: () => {},
    })
    expect(await live.refresh()).toBe(true)
    const [saved] = await live.catalog.listUpcoming()
    await live.refresh()
    expect(fetcher).toHaveBeenCalledTimes(3)
    clock += 3_600_000
    data = schedule([], { amount: 100 })
    expect(await live.refresh()).toBe(false)
    expect(await live.catalog.getById(saved.id)).toEqual(saved)
    data = schedule([{ ...game, status: 'event_canceled' }])
    expect(await live.refresh()).toBe(true)
    expect(await live.catalog.listUpcoming()).toEqual([])
    expect(await live.catalog.getById(saved.id)).toBeNull()
  })
})
