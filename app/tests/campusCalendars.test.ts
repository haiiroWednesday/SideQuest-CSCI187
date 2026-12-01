import { describe, expect, it, vi } from 'vitest'
import { CLUB_CALENDARS, createCampusCalendarCatalog, eventsFromIcs, icsUrl } from '../server/campusCalendars'
import { createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { isCampusCalendarId, parseCampusCalendarSource } from '../src/model/campusCalendarId'
import { toStub } from '../src/controller/screenModels'

const source = CLUB_CALENDARS[0]
const NOW = new Date('2026-11-30T08:00:00Z') // Nov 30, midnight in Santa Clara
const TZ = `BEGIN:VTIMEZONE
TZID:America/Los_Angeles
BEGIN:DAYLIGHT
TZOFFSETFROM:-0800
TZOFFSETTO:-0700
TZNAME:PDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0700
TZOFFSETTO:-0800
TZNAME:PST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE`
const ev = (lines: string) => `BEGIN:VEVENT\n${lines}\nEND:VEVENT`
const ics = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'METHOD:PUBLISH', TZ, ...events, 'END:VCALENDAR'].join('\n')

const FEED = ics(
  ev('UID:one@x\nSUMMARY:Latiné/x Club: Sweater night\nLOCATION:Guadalupe Hall\nDTSTART;TZID=America/Los_Angeles:20261203T160000\nDTEND;TZID=America/Los_Angeles:20261203T170000\nSTATUS:CONFIRMED'),
  ev('UID:weekly@x\nSUMMARY:Creative Writing Club\nLOCATION:Room 155\nDTSTART;TZID=America/Los_Angeles:20261130T123000\nDTEND;TZID=America/Los_Angeles:20261130T143000\nRRULE:FREQ=WEEKLY;COUNT=4\nEXDATE;TZID=America/Los_Angeles:20261214T123000\nSTATUS:CONFIRMED'),
  ev('UID:weekly@x\nRECURRENCE-ID;TZID=America/Los_Angeles:20261207T123000\nSUMMARY:Creative Writing Club\nLOCATION:Library 201\nDTSTART;TZID=America/Los_Angeles:20261207T150000\nDTEND;TZID=America/Los_Angeles:20261207T160000\nSTATUS:CONFIRMED'),
  ev('UID:break@x\nSUMMARY:Student Club Holiday Break\nDTSTART;VALUE=DATE:20261214\nDTEND;VALUE=DATE:20261215'),
  ev('UID:hack@x\nSUMMARY:Hack weekend\nLOCATION:Heafey\nDTSTART;TZID=America/Los_Angeles:20261205T090000\nDTEND;TZID=America/Los_Angeles:20261206T140000'),
  ev('UID:noplace@x\nSUMMARY:Officer meeting\nDTSTART;TZID=America/Los_Angeles:20261202T100000\nDTEND;TZID=America/Los_Angeles:20261202T110000'),
  ev('UID:gone@x\nSUMMARY:Cancelled mixer\nLOCATION:Benson\nSTATUS:CANCELLED\nDTSTART;TZID=America/Los_Angeles:20261204T180000\nDTEND;TZID=America/Los_Angeles:20261204T190000'),
  ev('UID:private@x\nSUMMARY:Board only\nLOCATION:Benson\nCLASS:PRIVATE\nDTSTART;TZID=America/Los_Angeles:20261204T180000\nDTEND;TZID=America/Los_Angeles:20261204T190000'),
  ev('UID:later@x\nSUMMARY:Spring kickoff\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20270301T180000\nDTEND;TZID=America/Los_Angeles:20270301T190000'),
)

describe('club calendar listings', () => {
  it('keeps real same-day events with a place, in Santa Clara time, and follows the organizer’s own weekly rule', () => {
    const events = eventsFromIcs(FEED, source, NOW)
    const rows = events.map(e => [e.title, e.date, e.start, e.end, e.location]).sort((a, b) => `${a[1]}${a[2]}`.localeCompare(`${b[1]}${b[2]}`))
    expect(rows).toEqual([
      ['Creative Writing Club', '2026-11-30', '12:30', '14:30', 'Room 155'],
      ['Latiné/x Club: Sweater night', '2026-12-03', '16:00', '17:00', 'Guadalupe Hall'],
      ['Creative Writing Club', '2026-12-07', '15:00', '16:00', 'Library 201'], // the moved week
      ['Creative Writing Club', '2026-12-21', '12:30', '14:30', 'Room 155'], // Dec 14 was cancelled by EXDATE
    ])
    expect(events.every(e => isCampusCalendarId(e.id) && e.hostName === source.name)).toBe(true)
    expect(new Set(events.map(e => e.id)).size).toBe(events.length)
    expect(eventsFromIcs(FEED, source, NOW).map(e => e.id)).toEqual(events.map(e => e.id)) // stable between reads
  })

  it('refuses a cut-off feed rather than showing part of it', () => {
    expect(() => eventsFromIcs(FEED.replace(/END:VCALENDAR\s*$/, ''), source, NOW)).toThrow('Incomplete')
  })

  it('links the club calendar on the ticket, not the SCU listing', () => {
    const [event] = eventsFromIcs(FEED, source, NOW)
    const stub = toStub(event, NOW, new Set(), null)
    expect(stub.sourceName).toBe('Club calendar')
    expect(parseCampusCalendarSource(stub.sourceUrl!)).toBe(stub.sourceUrl)
    expect(stub.description).toBe('From the ECP student clubs public calendar. Check with the club before you go.')
  })
})

describe('club calendars in the catalog', () => {
  const okFetch = (body: string) => vi.fn(async (_url: unknown) => new Response(body, { status: 200, headers: { 'content-type': 'text/calendar; charset=utf-8' } }))

  it('adds club listings next to posted ones, skips one the SCU calendar already lists, and finds each by ID', async () => {
    const base = createEventCatalog(createInMemoryEventTable(), () => NOW)
    await base.create({ title: 'Creative Writing Club', hostName: 'ECP', description: 'x', location: 'Room 155', date: '2026-11-30', start: '12:30', end: '14:30' })
    const publish = vi.fn()
    const fetcher = okFetch(FEED)
    const live = createCampusCalendarCatalog(base, { publish }, { sources: [source], fetcher: fetcher as unknown as typeof fetch, clock: () => NOW.getTime(), log: () => {} })
    expect(await live.refresh()).toBe(true)
    expect(fetcher).toHaveBeenCalledWith(icsUrl(source), expect.anything())
    const list = await live.catalog.listUpcoming()
    expect(list.filter(e => e.title === 'Creative Writing Club' && e.date === '2026-11-30')).toHaveLength(1)
    expect(list.filter(e => isCampusCalendarId(e.id))).toHaveLength(3)
    const club = list.find(e => isCampusCalendarId(e.id))!
    expect(await live.catalog.getById(club.id)).toEqual(club)
    expect(publish).toHaveBeenCalledOnce()
    await live.refresh()
    expect(publish).toHaveBeenCalledOnce() // nothing changed, nobody is told
  })

  it('keeps the last good read when a later read fails, and reports the failure', async () => {
    const base = createEventCatalog(createInMemoryEventTable(), () => NOW)
    let fail = false
    const log = vi.fn()
    const fetcher = vi.fn(async () => fail ? new Response('nope', { status: 503 }) : new Response(FEED, { status: 200, headers: { 'content-type': 'text/calendar' } }))
    const live = createCampusCalendarCatalog(base, { publish: () => {} }, { sources: [source], fetcher: fetcher as unknown as typeof fetch, clock: () => NOW.getTime(), log })
    await live.refresh()
    fail = true
    expect(await live.refresh()).toBe(false)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('ECP student clubs'))
    expect((await live.catalog.listUpcoming()).length).toBe(4)
  })
})

describe('a club listing with a start and no end (Nov 30)', () => {
  it('is kept with two hours assumed, marked so screens say "end not given"', () => {
    const feed = ics(ev('UID:open@x\nSUMMARY:Open Mic\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20261203T190000'))
    const [event] = eventsFromIcs(feed, source, NOW)
    expect(event).toMatchObject({ title: 'Open Mic', start: '19:00', end: '21:00', endAssumed: true })
    const stub = toStub(event, NOW, new Set(), null)
    expect(stub).toMatchObject({ endAssumed: true, durationText: 'about 2 hr' })
  })
})
