import { describe, expect, it, vi } from 'vitest'
import ICAL from 'ical.js'
import { athleticsTitle, CLUB_CALENDARS, createCampusCalendarCatalog, eventsFromIcs, icsUrl, pageUrl, upcomingOnly, type AthleticsCalendarSource, type CampusCalendarSource, type GoogleCalendarSource } from '../server/campusCalendars'
import { createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { isCampusCalendarId, parseCampusCalendarSource } from '../src/model/campusCalendarId'
import { toStub } from '../src/controller/screenModels'

const source = CLUB_CALENDARS[0] as GoogleCalendarSource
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
  it('only labels explicit flexible attendance with a published end', () => {
    const feed = ics(
      ev('UID:drop@x\nSUMMARY:Club gathering\nDESCRIPTION:Feel free to stop by at any time.\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20261203T160000\nDTEND;TZID=America/Los_Angeles:20261203T170000'),
      ev('UID:ambiguous@x\nSUMMARY:Open studio\nDESCRIPTION:All are welcome.\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20261203T160000\nDTEND;TZID=America/Los_Angeles:20261203T170000'),
      ev('UID:unknown@x\nSUMMARY:Open studio\nDESCRIPTION:Drop in anytime.\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20261203T160000')
    )
    const events = eventsFromIcs(feed, source, NOW)
    expect(events).toHaveLength(3)
    expect(events.filter(e => e.attend === 'dropin').map(e => e.title)).toEqual(['Club gathering'])
    expect(events.find(e => e.endAssumed)?.attend).toBeUndefined()
  })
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

  it('moves only the series a moved week belongs to, even when another series meets at the same time (Dec 1)', () => {
    const twin = ics(
      ev('UID:weekly@x\nSUMMARY:Creative Writing Club\nLOCATION:Room 155\nDTSTART;TZID=America/Los_Angeles:20261130T123000\nDTEND;TZID=America/Los_Angeles:20261130T143000\nRRULE:FREQ=WEEKLY;COUNT=2'),
      ev('UID:weekly@x\nRECURRENCE-ID;TZID=America/Los_Angeles:20261207T123000\nSUMMARY:Creative Writing Club\nLOCATION:Library 201\nDTSTART;TZID=America/Los_Angeles:20261207T150000\nDTEND;TZID=America/Los_Angeles:20261207T160000'),
      ev('UID:chess@x\nSUMMARY:Chess Club\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20261130T123000\nDTEND;TZID=America/Los_Angeles:20261130T143000\nRRULE:FREQ=WEEKLY;COUNT=2'),
    )
    const rows = eventsFromIcs(twin, source, NOW).map(e => [e.title, e.date, e.start, e.location]).sort((a, b) => `${a[1]}${a[2]}${a[0]}`.localeCompare(`${b[1]}${b[2]}${b[0]}`))
    expect(rows).toEqual([
      ['Chess Club', '2026-11-30', '12:30', 'Benson'],
      ['Creative Writing Club', '2026-11-30', '12:30', 'Room 155'],
      ['Chess Club', '2026-12-07', '12:30', 'Benson'], // untouched by the writing club's move
      ['Creative Writing Club', '2026-12-07', '15:00', 'Library 201'],
    ])
  })

  it('reads a large room calendar without holding every moved week on every series (Dec 1 staging outage)', () => {
    // The DISC room calendar has about 1,000 series and 560 moved weeks. Each series once kept its own copy of
    // all 560, which ran the 512 MB server out of memory. 300 by 200 is enough to show the copies are gone.
    const series = Array.from({ length: 300 }, (_, i) => ev(`UID:s${i}@x\nSUMMARY:Club ${i}\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20250106T090000\nDTEND;TZID=America/Los_Angeles:20250106T100000\nRRULE:FREQ=WEEKLY;COUNT=2`))
    const moved = Array.from({ length: 200 }, (_, i) => ev(`UID:s${i}@x\nRECURRENCE-ID;TZID=America/Los_Angeles:20250113T090000\nSUMMARY:Club ${i}\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20250113T110000\nDTEND;TZID=America/Los_Angeles:20250113T120000`))
    const related = vi.spyOn(ICAL.Event.prototype, 'relateException')
    try {
      expect(eventsFromIcs(ics(...series, ...moved), source, NOW)).toEqual([]) // all in the past
      expect(related.mock.calls.length).toBeLessThanOrEqual(moved.length)
    } finally { related.mockRestore() }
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

  it('reads a custom source through the same size and type checks, and no more often than it asks', async () => {
    const base = createEventCatalog(createInMemoryEventTable(), () => NOW)
    let at = NOW.getTime()
    const fetcher = vi.fn(async (url: unknown) => String(url).endsWith('.json')
      ? new Response('{"data":[]}', { status: 200, headers: { 'content-type': 'application/vnd.api+json' } })
      : new Response('<p>hi</p>', { status: 200, headers: { 'content-type': 'text/plain' } }))
    const read = vi.fn()
    const custom: CampusCalendarSource = { kind: 'custom', id: 'custom-test', name: 'Custom', everyMs: 60 * 60_000,
      load: async (reader) => { read(await reader('https://example.com/list.json', 'application/json')); return [] } }
    const live = createCampusCalendarCatalog(base, { publish: () => {} }, { sources: [custom], fetcher: fetcher as unknown as typeof fetch, clock: () => at, log: () => {} })
    expect(await live.refresh()).toBe(true)
    expect(read).toHaveBeenCalledWith('{"data":[]}')
    at += 10 * 60_000
    await live.refresh()
    expect(fetcher).toHaveBeenCalledTimes(1)
    at += 60 * 60_000
    await live.refresh()
    expect(fetcher).toHaveBeenCalledTimes(2)
    const log = vi.fn()
    const wrongType: CampusCalendarSource = { kind: 'custom', id: 'custom-html', name: 'Wrong type',
      load: async (reader) => { await reader('https://example.com/page', 'text/html'); return [] } }
    const strict = createCampusCalendarCatalog(base, { publish: () => {} }, { sources: [wrongType], fetcher: fetcher as unknown as typeof fetch, clock: () => at, log })
    expect(await strict.refresh()).toBe(false)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Wrong type'))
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

// Nov 30, Cyn: "we need to connect a lot more sources". Bronco Athletics publishes every sport's schedule as one
// .ics feed. Home games are kept, under a plain title, with the game's own page linked.
describe('Bronco Athletics home games', () => {
  const athletics = CLUB_CALENDARS.find((s): s is AthleticsCalendarSource => s.kind === 'athletics')!
  const advance = (id: number, start = '20270201T190000Z', end = '20270201T220000Z') => [
    `UID:vcal_${id}-santaclarabroncos.com`,
    'SUMMARY:Santa Clara University Tennis vs Visiting Team',
    'LOCATION:Santa Clara\\, Calif., Degheri Tennis Center',
    'DTSTART:' + start, 'DTEND:' + end,
    `URL:https://santaclarabroncos.com/calendar.aspx?game_id=${id}&amp;sport_id=17`,
  ].join('\n')

  it('keeps a verified home game under the same ID when it enters the normal 45-day window', () => {
    const feed = ics(ev(advance(91)))
    const early = eventsFromIcs(feed, athletics, NOW)
    expect(early).toHaveLength(1)
    expect(early[0]).toMatchObject({ date: '2027-02-01', start: '11:00', end: '14:00', location: 'Degheri Tennis Center' })
    expect(early[0]!.endAssumed).toBeUndefined()
    expect(early[0]!.description).toContain('calendar.aspx?game_id=91&sport_id=17')
    expect(eventsFromIcs(feed, athletics, new Date('2027-01-09T08:00:00Z'))).toEqual(early)
    expect(eventsFromIcs(feed, source, NOW)).toEqual([])
  })

  it('uses an exclusive 90-day limit even when a game is present in the same feed', () => {
    const start = '20270228T190000Z'
    const feed = ics(ev(advance(92, start, '20270228T210000Z')))
    const boundary = Date.parse('2027-02-28T19:00:00Z') - 90 * 86_400_000
    expect(eventsFromIcs(feed, athletics, new Date(boundary))).toEqual([])
    expect(eventsFromIcs(feed, athletics, new Date(boundary + 1000))).toHaveLength(1)
  })

  it('does not extend unconfirmed games, series, away trips or games without a linked interval', () => {
    const original = advance(93)
    for (const game of [
      original.replace('Santa Clara\\, Calif.', 'Oakland'),
      original.replace('game_id=93', 'game_id=22'),
      original.replace('https://santaclarabroncos.com', 'https://example.org'),
      original.replace(/DTEND:.+\n/, ''), original.replace('220000Z', '190000Z'),
      original.replace('190000Z', '190000'), original.replace('220000Z', '220000'),
      original.replace('190000Z', '190030Z'), original.replace('220000Z', '220059Z'),
      original.replaceAll('20270201', '20270230'),
      original.replace('20270201T220000Z', '20270202T220000Z'),
      original + '\nSTATUS:CANCELLED', original + '\nCLASS:PRIVATE', original + '\nSTATUS:TENTATIVE',
      original + '\nRRULE:FREQ=WEEKLY;COUNT=2', original + '\nDTSTART:20270201T200000Z',
      original.replace('Tennis vs', 'Postponed: Tennis vs'),
    ]) expect(eventsFromIcs(ics(ev(game)), athletics, NOW), game).toEqual([])
    expect(eventsFromIcs(ics(ev(original + '\nSTATUS:CANCELLED'), ev(original)), athletics, NOW)).toEqual([])
  })

  it('withdraws a cancelled advance game on the next successful read', async () => {
    let feed = ics(ev(advance(94)))
    const base = createEventCatalog(createInMemoryEventTable(), () => NOW)
    const live = createCampusCalendarCatalog(base, { publish: vi.fn() }, {
      sources: [athletics], clock: () => +NOW,
      fetcher: async () => new Response(feed, { headers: { 'content-type': 'text/calendar' } }),
    })
    await live.refresh()
    const [game] = await live.catalog.listUpcoming()
    expect(game).toBeDefined()
    feed = ics(ev(advance(94) + '\nSTATUS:CANCELLED'))
    await live.refresh()
    expect(await live.catalog.listUpcoming()).toEqual([])
    expect(await live.catalog.getById(game!.id)).toBeNull()
  })

  it('preserves the earlier window at capacity even when later games come first', () => {
    const crowded = ics(...Array.from({ length: 400 }, (_, i) => ev(advance(i + 100))),
      ev(advance(95, '20261208T190000Z', '20261208T220000Z')))
    const games = eventsFromIcs(crowded, athletics, NOW)
    expect(games).toHaveLength(400)
    expect(games.some(event => event.date === '2026-12-08')).toBe(true)
  })

  const GAMES = ics(
    ev('UID:vcal_1-santaclarabroncos.com\nSUMMARY:Santa Clara University Men\'s Basketball vs Fresno State\nLOCATION:Santa Clara\\, Calif., Leavey Center\nDTSTART:20261203T030000Z\nDTEND:20261203T050000Z\nURL:https://santaclarabroncos.com/calendar.aspx?game_id=11201&amp;sport_id=3\nDESCRIPTION:Free pizza for the first 100 fans\\nTickets: https://example.com/t'),
    ev('UID:vcal_2-santaclarabroncos.com\nSUMMARY:Santa Clara University Men\'s Basketball at GCU\nLOCATION:Phoenix\nDTSTART:20261206T010000Z\nDTEND:20261206T030000Z'),
    ev('UID:vcal_3-santaclarabroncos.com\nSUMMARY:[W] Santa Clara University Women\'s Soccer vs Denver - Senior Night\nLOCATION:Santa Clara\\, Calif., Stevens Stadium - Buck Shaw Field\nDTSTART:20261201T020000Z\nDTEND:20261201T040000Z\nURL:https://evil.example/calendar.aspx?game_id=5'),
    ev('UID:vcal_4-santaclarabroncos.com\nSUMMARY:Santa Clara University Men\'s Tennis vs Pacific Invitational\nLOCATION:Stockton\\, Calif.\nDTSTART;VALUE=DATE:20261205\nDTEND;VALUE=DATE:20261206'),
  )

  it('keeps home games only, with a plain title, the venue, and the game page', () => {
    const events = eventsFromIcs(GAMES, athletics, NOW).sort((a, b) => a.date.localeCompare(b.date))
    expect(events.map(e => [e.title, e.location, e.date, e.start, e.end])).toEqual([
      ['Women\'s Soccer vs Denver - Senior Night', 'Stevens Stadium - Buck Shaw Field', '2026-11-30', '18:00', '20:00'],
      ['Men\'s Basketball vs Fresno State', 'Leavey Center', '2026-12-02', '19:00', '21:00'],
    ])
    expect(events.every(e => e.hostName === 'Bronco Athletics' && e.tags === undefined)).toBe(true) // a game's text never sets a tag
    const basketball = toStub(events[1], NOW, new Set(), null)
    expect(basketball.sourceName).toBe('Bronco Athletics game page')
    expect(basketball.sourceUrl).toBe('https://santaclarabroncos.com/calendar.aspx?game_id=11201&sport_id=3')
    // Only the numbers of a feed's link are kept, on the athletics site itself.
    expect(toStub(events[0], NOW, new Set(), null).sourceUrl).toBe('https://santaclarabroncos.com/calendar.aspx?game_id=5')
  })

  it('accepts only the schedule or a game page as an athletics link', () => {
    expect(parseCampusCalendarSource('https://santaclarabroncos.com/calendar')).toBe('https://santaclarabroncos.com/calendar')
    expect(parseCampusCalendarSource('https://santaclarabroncos.com/calendar.aspx?game_id=1&sport_id=2')).not.toBeNull()
    for (const bad of ['https://santaclarabroncos.com/calendar.aspx?game_id=1&next=https://x.example', 'http://santaclarabroncos.com/calendar',
      'https://santaclarabroncos.com/news', 'https://santaclarabroncos.com.evil.example/calendar', 'https://santaclarabroncos.com/calendar.aspx?game_id=x']) {
      expect(parseCampusCalendarSource(bad), bad).toBeNull()
    }
  })

  it('shortens a long promotion only when the title would not fit', () => {
    expect(athleticsTitle('[L] Santa Clara University Women\'s Volleyball vs Pacific')).toBe('Women\'s Volleyball vs Pacific')
    const long = `Santa Clara University Women's Basketball vs Seattle - ${'Giveaway '.repeat(14)}`
    expect(athleticsTitle(long)).toBe('Women\'s Basketball vs Seattle')
  })

  it('does not list a game twice when the SCU calendar already lists it under its own title', async () => {
    const base = createEventCatalog(createInMemoryEventTable(), () => NOW)
    await base.create({ title: 'Bronco Men\'s Basketball vs. Fresno State', hostName: 'SCU Athletics', description: 'x', location: 'Leavey Event Center', date: '2026-12-02', start: '19:00', end: '21:00' })
    // A club meeting in Benson at the same hour as a game elsewhere stays.
    await base.create({ title: 'Chess Club', hostName: 'Chess', description: 'x', location: 'Benson', date: '2026-11-30', start: '18:00', end: '19:00' })
    const fetcher = vi.fn(async () => new Response(GAMES, { status: 200, headers: { 'content-type': 'text/calendar' } }))
    const live = createCampusCalendarCatalog(base, { publish: () => {} }, { sources: [athletics], fetcher: fetcher as unknown as typeof fetch, clock: () => NOW.getTime(), log: () => {} })
    await live.refresh()
    expect(fetcher).toHaveBeenCalledWith('https://santaclarabroncos.com/calendar.ashx/calendar.ics?sport_id=0', expect.anything())
    const titles = (await live.catalog.listUpcoming()).map(e => e.title)
    expect(titles.filter(t => /Fresno State/.test(t))).toEqual(['Bronco Men\'s Basketball vs. Fresno State'])
    expect(titles).toContain('Women\'s Soccer vs Denver - Senior Night')
  })
})

describe('a club calendar note that names food or an RSVP', () => {
  it('sets those tags from the listing, marked as from the listing', () => {
    const feed = ics(ev('UID:pizza@x\nSUMMARY:ACM general meeting\nLOCATION:Benson\nDESCRIPTION:Pizza will be provided! Please RSVP on the form.\nDTSTART;TZID=America/Los_Angeles:20261203T190000\nDTEND;TZID=America/Los_Angeles:20261203T200000'))
    const [event] = eventsFromIcs(feed, source, NOW)
    expect(event).toMatchObject({ tags: ['free-food', 'registration'], tagsBy: 'listing' })
  })
})

describe('schedule pages and the new club calendars (Dec 1)', () => {
  it('reads a schedule page through its parser, and a missing optional page does not stop it', async () => {
    const page = { kind: 'page' as const, id: 'p', name: 'Page', pages: [{ url: 'https://example.test/a' }, { url: 'https://example.test/b', optional: true as const }],
      read: ([a, b]: (string | null)[]) => [{ id: 'da2f880c-2a83-8d1a-8c05-000000000001', title: `${a} ${b ?? 'none'}`, hostName: 'Page', description: 'x', location: 'Benson', date: '2026-11-30', start: '20:00', end: '21:00' }] }
    const fetcher = vi.fn(async (url: string) => url.endsWith('/a')
      ? new Response('first', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
      : new Response('gone', { status: 404, headers: { 'content-type': 'text/html' } }))
    const live = createCampusCalendarCatalog(createEventCatalog(createInMemoryEventTable(), () => NOW), { publish: () => {} },
      { sources: [page], fetcher: fetcher as unknown as typeof fetch, clock: () => NOW.getTime(), log: () => {} })
    expect(await live.refresh()).toBe(true)
    expect((await live.catalog.listUpcoming()).map(e => e.title)).toEqual(['first none'])
  })

  it('lists every new source, each with a link the app accepts', () => {
    const ids = CLUB_CALENDARS.map(s => s.id)
    expect(ids).toEqual(expect.arrayContaining(['scu-disc-calendar', 'scu-forge-garden-calendar', 'scu-mba-toastmasters-luma', 'scu-presents', 'scu-fitness-classes', 'scu-leavey-undergrad-news', 'ieee-vtools-scu']))
    for (const s of CLUB_CALENDARS) if (s.kind !== 'page' && s.kind !== 'custom') expect(parseCampusCalendarSource(pageUrl(s)), s.id).not.toBeNull()
  })

  it('knows the Forge Garden by its street address, so its volunteer hours are not called off campus', () => {
    const forge = CLUB_CALENDARS.find((s): s is GoogleCalendarSource => s.id === 'scu-forge-garden-calendar')!
    const [event] = eventsFromIcs(ics(ev('UID:glean@x\nSUMMARY:Glean Team Volunteering\nLOCATION:1051 Sherman St\\, Santa Clara\\, CA 95050\\, USA\nDTSTART;TZID=America/Los_Angeles:20261203T130000\nDTEND;TZID=America/Los_Angeles:20261203T140000')), forge, NOW)
    expect(event).toMatchObject({ title: 'Glean Team Volunteering', hostName: 'Forge Garden' })
    expect(event!.tags).toBeUndefined()
  })
})

// Dec 1, Cyn: imports should carry their own real descriptions, read live like SCU's, never typed in by hand.
describe("a club calendar listing shows the club's own description", () => {
  const one = (description: string) => eventsFromIcs(ics(ev(`UID:d@x\nSUMMARY:BMES: Gingerbread House Competition\nLOCATION:DISC - SCDI 2306\nDTSTART:20261202T023000Z\nDTEND:20261202T033000Z${description}`)), source, NOW)[0]!
  it('removes Google Calendar conference details without changing the host note, tags, room or link', () => {
    const note = '\nDESCRIPTION:Bring a laptop. Pizza will be provided! Please RSVP on the form.'
    const footer = '\\n\\nJoin with Google Meet: https://meet.google.com/example\\nOr dial: [removed]\\nMore phone numbers: [removed]\\n\\nLearn more about Meet at: [removed]'
    const clean = one(note)
    expect(clean).toMatchObject({ tags: ['free-food', 'registration'], location: 'DISC - SCDI 2306' })
    expect(one(note + footer)).toEqual(clean)
    expect(one('\nDESCRIPTION:' + footer)).toEqual(one(''))
    expect(one(note + footer + '\\nUse the side entrance.')).toEqual(one(note + ' Use the side entrance.'))
  })
  it('keeps ordinary references to Meet in organizer instructions', () => {
    const note = 'Learn how to join with Google Meet: bring your laptop.'
    expect(one('\nDESCRIPTION:' + note).description).toBe(note + '\nCalendar: ' + pageUrl(source))
  })
  it('as plain text, before the calendar link', () => {
    const event = one('\nDESCRIPTION:<b>Build a gingerbread house</b> with BMES!<br>Kits &amp; icing provided.')
    expect(event.description).toBe(`Build a gingerbread house with BMES! Kits & icing provided.\nCalendar: ${pageUrl(source)}`)
  })
  it('shortened to 600 characters at a word', () => {
    const intro = one(`\nDESCRIPTION:${'Gingerbread '.repeat(80)}`).description.split('\nCalendar: ')[0]!
    expect(intro.length).toBeLessThanOrEqual(601)
    expect(intro.endsWith('Gingerbread…')).toBe(true)
  })
  it('with the plain pointer line when the calendar entry has no description', () => {
    expect(one('').description).toMatch(/^From the ECP student clubs public calendar\. Check with the club before you go\./)
  })
})

// Dec 1: DISC's feed keeps 1,565 entries back to 2019 and ran the free server out of memory. Only entries that
// can still be listed reach ical.js.
describe('a long-lived club calendar is trimmed to what can still be listed', () => {
  const feed = ics(
    ev('UID:old@x\nSUMMARY:Old one-off\nLOCATION:Benson\nDTSTART:20210105T020000Z\nDTEND:20210105T030000Z'),
    ev('UID:ended@x\nSUMMARY:Ended series\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20221006T180000\nDTEND;TZID=America/Los_Angeles:20221006T190000\nRRULE:FREQ=WEEKLY;BYDAY=TH;\n UNTIL=20230601T065959Z'),
    ev('UID:live@x\nSUMMARY:Club meeting\nLOCATION:Benson\nDTSTART;TZID=America/Los_Angeles:20250904T180000\nDTEND;TZID=America/Los_Angeles:20250904T190000\nRRULE:FREQ=WEEKLY;BYDAY=TH'),
    ev('UID:live@x\nRECURRENCE-ID;TZID=America/Los_Angeles:20261203T180000\nSUMMARY:Club meeting (moved)\nLOCATION:Shapell Lounge\nDTSTART;TZID=America/Los_Angeles:20261203T200000\nDTEND;TZID=America/Los_Angeles:20261203T210000'),
    ev('UID:soon@x\nSUMMARY:Gingerbread night\nLOCATION:Benson\nDTSTART:20261202T023000Z\nDTEND:20261202T033000Z'),
    ev('UID:far@x\nSUMMARY:Next spring\nLOCATION:Benson\nDTSTART:20270410T020000Z\nDTEND:20270410T030000Z'),
  )

  it('keeps upcoming one-offs, series still running and their moved dates, and drops the rest before parsing', () => {
    const trimmed = upcomingOnly(feed, NOW)
    expect(trimmed).not.toMatch(/Old one-off|Ended series|Next spring/)
    expect(trimmed).toMatch(/Club meeting\r?\n/)
    expect(trimmed).toContain('Club meeting (moved)')
    expect(trimmed).toContain('Gingerbread night')
    expect(trimmed.trimEnd().endsWith('END:VCALENDAR')).toBe(true)
  })

  it('lists the same events as before trimming', () => {
    const titles = eventsFromIcs(feed, source, NOW).map(e => `${e.date} ${e.start} ${e.title}`).sort()
    expect(titles).toContain('2026-12-03 20:00 Club meeting (moved)')
    expect(titles).toContain('2026-12-01 18:30 Gingerbread night')
    expect(titles.some(t => /Old one-off|Ended series|Next spring/.test(t))).toBe(false)
  })
})

// Dec 1: live staging listed SCU's "Glean Team" and the Forge Garden calendar's "Glean Team Volunteering", both at
// the Forge Garden at 1pm. A club entry at the same place and start that shares a title word is shown once.
describe('a club calendar entry SCU already lists is shown once', () => {
  it('drops the second copy, and keeps a different event in the same place at the same hour', async () => {
    const base = createEventCatalog(createInMemoryEventTable(), () => NOW)
    await base.create({ title: 'Glean Team', hostName: 'Sustainability', description: 'x', location: 'The Forge Garden', date: '2026-12-03', start: '13:00', end: '14:00' })
    const forge = CLUB_CALENDARS.find((s): s is GoogleCalendarSource => s.id === 'scu-forge-garden-calendar')!
    const feed = ics(
      ev('UID:g@x\nSUMMARY:Glean Team Volunteering\nLOCATION:1051 Sherman St\\, Santa Clara\\, CA 95050\\, USA\nDTSTART;TZID=America/Los_Angeles:20261203T130000\nDTEND;TZID=America/Los_Angeles:20261203T140000'),
      ev('UID:c@x\nSUMMARY:Compost Workshop\nLOCATION:1051 Sherman St\\, Santa Clara\\, CA 95050\\, USA\nDTSTART;TZID=America/Los_Angeles:20261203T130000\nDTEND;TZID=America/Los_Angeles:20261203T140000'),
    )
    const fetcher = vi.fn(async () => new Response(feed, { status: 200, headers: { 'content-type': 'text/calendar' } }))
    const live = createCampusCalendarCatalog(base, { publish: () => {} }, { sources: [forge], fetcher: fetcher as unknown as typeof fetch, clock: () => NOW.getTime(), log: () => {} })
    await live.refresh()
    expect((await live.catalog.listUpcoming()).map(e => e.title).sort()).toEqual(['Compost Workshop', 'Glean Team'])
  })
})

describe('public source availability', () => {
  it('distinguishes an empty successful feed from missing and expired snapshots, retaining other catalog events', async () => {
    const base = createEventCatalog(createInMemoryEventTable(), () => NOW)
    await base.create({ title: 'Student post', hostName: 'Club', description: 'x', location: 'Benson', date: '2026-12-03', start: '13:00', end: '14:00' })
    let time = NOW.getTime()
    let fails = true
    const fetcher = vi.fn(async () => fails
      ? new Response('offline', { status: 503 })
      : new Response(ics(), { status: 200, headers: { 'content-type': 'text/calendar' } }))
    const live = createCampusCalendarCatalog(base, { publish: () => {} }, { sources: [source], fetcher: fetcher as unknown as typeof fetch, clock: () => time, log: () => {} })
    expect(live.unavailableSources()).toEqual([source.name])
    await live.refresh()
    expect(live.unavailableSources()).toEqual([source.name])
    expect((await live.catalog.listUpcoming()).map(e => e.title)).toEqual(['Student post'])
    fails = false
    await live.refresh()
    expect(live.unavailableSources()).toEqual([])
    fails = true
    time += 60_000
    await live.refresh()
    expect(live.unavailableSources()).toEqual([])
    time += 6 * 60 * 60 * 1000
    await live.refresh()
    expect(live.unavailableSources()).toEqual([source.name])
    expect((await live.catalog.listUpcoming()).map(e => e.title)).toEqual(['Student post'])
    fails = false
    await live.refresh()
    expect(live.unavailableSources()).toEqual([])
  })
})
