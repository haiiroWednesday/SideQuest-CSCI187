import { afterEach, describe, expect, it, vi } from 'vitest'
import { createScuCalendarCatalog, SCU_CALENDAR_FEED, withScuCalendar } from '../server/scuCalendar'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'
import { scuCalendarId } from '../src/model/scuCalendarId'
import { assessEventFit } from '../src/model/fitAssessment'

const startClock = Date.parse('2026-11-24T18:00:00Z')
const postedEvent: CampusEvent = {
  id: '11111111-1111-4111-8111-111111111111', title: 'Student post', hostName: 'Club',
  description: 'A workshop.', location: 'Library', date: '2026-12-02', start: '09:00', end: '10:00',
}

function row(id = 510149) {
  return {
    id, status: 1, title: 'Music@Noon &amp; Student Recitals',
    location: 'Music Recital Hall', group_title: 'Arts &amp; Sciences',
    url: `https://events.scu.edu/arts-and-sciences/event/${id}-student-recital`,
    date_iso: '2026-12-02T20:00:00Z', date2_iso: '2026-12-02T20:50:00Z',
  }
}

function page(data: unknown[], number = 1, { total = data.length, perPage = 100 } = {}) {
  return Response.json({
    meta: { type: 'events', page: number, total_pages: Math.ceil(total / perPage), total_results: total, per_page: perPage },
    data,
  })
}

function setup() {
  const posted: EventCatalogPort = {
    listUpcoming: vi.fn(async () => [postedEvent]),
    getById: vi.fn(async id => id === postedEvent.id ? postedEvent : null),
    create: vi.fn(async () => postedEvent),
  }
  const publish = vi.fn()
  const fetcher = vi.fn<typeof fetch>()
  let now = startClock
  const feed = createScuCalendarCatalog(posted, { publish }, { fetcher, clock: () => now })
  return { ...feed, posted, publish, fetcher, advance: (ms: number) => { now += ms } }
}

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

describe('official SCU calendar', () => {
  it('reports a missing or expired snapshot and clears the warning on a successful empty refresh', async () => {
    const { unavailableSources, fetcher, refresh, advance } = setup()
    expect(unavailableSources()).toEqual(['SCU official calendar'])
    fetcher.mockResolvedValueOnce(page([]))
    await refresh()
    expect(unavailableSources()).toEqual([])
    advance(6 * 60 * 60_000 + 1)
    fetcher.mockRejectedValueOnce(new Error('offline'))
    await refresh()
    expect(unavailableSources()).toEqual(['SCU official calendar'])
    fetcher.mockResolvedValueOnce(page([]))
    await refresh()
    expect(unavailableSources()).toEqual([])
  })
  it('uses the actual Coffee and Donuts wording, keeps stable IDs, and matches 20 but not 19 minutes', async () => {
    const { catalog, fetcher, refresh } = setup()
    const coffee = { ...row(), title: 'Coffee and Donuts', group_title: 'Center for Spirituality & Faith', location: 'Benson Memorial Center',
      summary: 'Come for sweet treats and conversation. Hang out and visit with the Center of Spirituality and Faith staff, student interns, and with each other, or grab a donut and go! All are welcome!' }
    fetcher.mockResolvedValueOnce(page([coffee,
      { ...coffee, ...row(7), title: 'Coffee and Donuts', summary: 'All are welcome!' },
      { ...coffee, id: 8, url: row(8).url, date2_iso: null },
      { ...coffee, id: 9, url: row(9).url, description: 'You must attend the entire session.' },
      { ...coffee, id: 10, url: row(10).url, has_registration: 1 },
    ]))
    await refresh()
    const get = (id: number) => catalog.getById(scuCalendarId(id))
    const event = (await get(coffee.id))!
    expect(event.attend).toBe('dropin')
    expect(event.id).toBe(scuCalendarId(coffee.id))
    for (const id of [7, 8, 9, 10]) {
      const other = await get(id)
      expect(other).not.toBeNull()
      expect(other?.attend).toBeUndefined()
    }
    for (const [end, expected] of [['12:29', 'overlap'], ['12:30', 'fits'], ['12:31', 'fits']] as const) {
      expect(assessEventFit(event, { date: event.date, start: '12:10', end }).kind).toBe(expected)
    }
    fetcher.mockResolvedValueOnce(page([{ ...coffee, summary: 'All are welcome!' }]))
    await refresh()
    expect(await get(coffee.id)).toMatchObject({ id: event.id })
    expect((await get(coffee.id))?.attend).toBeUndefined()
  })
  it('reads all pages, filters incomplete and conflicting entries, and keeps student posts on the existing catalog', async () => {
    const { catalog, fetcher, posted, refresh, publish } = setup()
    const pagination = { total: 12, perPage: 10 }
    fetcher.mockResolvedValueOnce(page([
      row(), { ...row(2), date_ts: null }, { ...row(3), is_all_day: 1 },
      { ...row(4), is_canceled: 1 }, { ...row(5), is_online: 1 },
      { ...row(6), url: 'https://unrelated.test/event/6' }, { ...row(9), url: row(90).url },
      row(7), { ...row(8), date2_iso: '2026-12-03T20:50:00Z' },
      { ...row(10), date_iso: '2027-02-29T20:00:00Z', date2_iso: '2027-02-29T20:50:00Z' },
    ], 1, pagination)).mockResolvedValueOnce(page([
      { ...row(14), status: 0 }, { ...row(7), date_iso: '2026-12-01T20:00:00Z', date2_iso: '2026-12-01T20:50:00Z' },
    ], 2, pagination))
    await refresh()
    const [post, event] = await catalog.listUpcoming()
    expect(await catalog.listUpcoming()).toHaveLength(2)
    expect(post).toEqual(postedEvent)
    expect(event).toMatchObject({ title: 'Music@Noon & Student Recitals', hostName: 'Arts & Sciences', date: '2026-12-02', start: '12:00', end: '12:50' })
    expect(event.description).toContain(row().url)
    expect(publish).toHaveBeenCalledExactlyOnceWith(event.id)
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([`${SCU_CALENDAR_FEED}?page=1`, `${SCU_CALENDAR_FEED}?page=2`])
    expect(fetcher.mock.calls[0][1]).toMatchObject({ redirect: 'error' })
    expect(await catalog.getById(post.id)).toEqual(postedEvent)
    expect(await catalog.create(postedEvent)).toEqual(postedEvent)
    expect(posted.create).toHaveBeenCalledExactlyOnceWith(postedEvent)
  })

  it('refreshes automatically, preserves saved IDs across reschedules, and removes cancellations', async () => {
    vi.useFakeTimers()
    const { catalog, fetcher, publish, start } = setup()
    fetcher.mockResolvedValueOnce(page([row()]))
      .mockResolvedValueOnce(page([{ ...row(), date_iso: '2026-12-03T23:00:00Z', date2_iso: '2026-12-03T23:50:00Z' }]))
      .mockResolvedValueOnce(page([{ ...row(), is_canceled: 1 }]))
    const stop = start()
    try {
      const [original] = (await catalog.listUpcoming()).filter(event => event.id !== postedEvent.id)
      await vi.advanceTimersByTimeAsync(5 * 60_000)
      expect(await catalog.getById(original.id)).toMatchObject({ date: '2026-12-03', start: '15:00', id: original.id })
      await vi.advanceTimersByTimeAsync(5 * 60_000)
      expect(await catalog.getById(original.id)).toBeNull()
      expect(await catalog.listUpcoming()).toEqual([postedEvent])
      expect(publish.mock.calls).toEqual([[original.id], [original.id], [original.id]])
    } finally { stop() }
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('honors a private tag even when the calendar publishes a public copy or a thumbnail', async () => {
    const { catalog, fetcher, refresh, photos, publish } = setup()
    const listing = { ...row(11), title: 'Class Visit: CTW 2', group_title: 'Archives &amp; Special Collections',
      thumbnail: 'https://events.scu.edu/live/image/width/100/height/100/photo.jpg' }
    const id = scuCalendarId(listing.id)
    fetcher.mockResolvedValueOnce(page([listing]))
    await refresh()
    expect(photos.photoFor(id)).not.toBeNull()
    fetcher.mockResolvedValueOnce(page([
      listing, { ...listing, tags: ['private'] },
      { ...row(12), group_title: 'School of Law', tags: ['Bar Success', ' Private '] },
      { ...row(13), group_title: 'School of Law', title: 'Private Equity Panel', tags: ['Private Equity'] },
      { ...row(14), group_title: listing.group_title, tags: null },
    ]))
    await refresh()
    expect(new URL(String(fetcher.mock.calls[0][0])).pathname.split('/').at(-1)?.split(',')).toContain('tags')
    expect((await catalog.listUpcoming()).map(event => event.id)).toEqual([postedEvent.id, scuCalendarId(13), scuCalendarId(14)])
    expect(await catalog.getById(id)).toBeNull()
    expect(photos.photoFor(id)).toBeNull()
    expect(photos.list()).toEqual({})
    expect(publish.mock.calls).toEqual([[id], [id]])
  })

  it('keeps cached details but cannot confirm a missing ID after a failed refresh', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { catalog, fetcher, refresh, unavailableSources } = setup()
    fetcher.mockResolvedValueOnce(page([row(11)]))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(page([]))
    await refresh()
    await refresh()
    expect(unavailableSources()).toEqual([])
    expect(await catalog.getById(scuCalendarId(11))).toMatchObject({ id: scuCalendarId(11) })
    expect(await catalog.getById(postedEvent.id)).toEqual(postedEvent)
    await expect(catalog.getById(scuCalendarId(12))).rejects.toMatchObject({ kind: 'unavailable' })
    await refresh()
    expect(await catalog.getById(scuCalendarId(12))).toBeNull()
  })

  it('serves known details while a refresh is adding an official listing', async () => {
    const { catalog, fetcher, refresh } = setup()
    let finish!: (response: Response) => void
    fetcher.mockResolvedValueOnce(page([row(11)]))
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    await refresh()
    const refreshing = refresh()
    expect(await catalog.getById(scuCalendarId(11))).toMatchObject({ id: scuCalendarId(11) })
    await expect(catalog.getById(scuCalendarId(12))).rejects.toMatchObject({ kind: 'unavailable' })
    finish(page([row(11), row(12)]))
    await refreshing
    expect(await catalog.getById(scuCalendarId(12))).toMatchObject({ id: scuCalendarId(12) })
  })

  it('retains a recent snapshot when a page fails and expires it without treating an outage as a missing event', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { catalog, fetcher, refresh, advance } = setup()
    fetcher.mockResolvedValueOnce(page([row()])).mockResolvedValueOnce(page([row()], 1, { total: 2, perPage: 1 }))
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(page([]))
    await Promise.all([refresh(), refresh()])
    expect(fetcher).toHaveBeenCalledTimes(1)
    const id = (await catalog.listUpcoming())[1].id
    await refresh()
    expect(await catalog.getById(id)).toMatchObject({ id })
    advance(5 * 60 * 60_000)
    expect((await catalog.listUpcoming()).length).toBeGreaterThan(1)
    advance(60 * 60_000)
    expect(await catalog.listUpcoming()).toEqual([postedEvent])
    await expect(catalog.getById(id)).rejects.toMatchObject({ kind: 'unavailable' })
    await refresh()
    expect(await catalog.getById(id)).toBeNull()
  })

  it.each([
    ['a short page', () => page([], 2, { total: 4, perPage: 2 })],
    ['a total that moved by more than a page', () => page([row(13)], 2, { total: 7, perPage: 2 })],
    ['a repeated occurrence on two full pages', () => page([row(11), row(13)], 2, { total: 4, perPage: 2 })],
    ['an oversized response', () => new Response(' '.repeat(2_000_001))],
  ])('keeps the last complete snapshot after receiving %s', async (_reason, secondPage) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { catalog, fetcher, publish, refresh } = setup()
    fetcher.mockResolvedValueOnce(page([row()]))
      .mockResolvedValueOnce(page([row(11), row(12)], 1, { total: 4, perPage: 2 }))
      .mockResolvedValueOnce(secondPage())
    await refresh()
    const previous = await catalog.listUpcoming()
    await refresh()
    expect(await catalog.listUpcoming()).toEqual(previous)
    expect(publish).toHaveBeenCalledTimes(1)
  })

  // The left page ends on Dec 2 at 11 pm campus time (Dec 3 in UTC).
  // A fresher right page starts on Dec 4. Both retain valid pagination.
  function separatedPages() {
    const left = { ...row(11), date_iso: '2026-12-03T07:00:00Z', date2_iso: '2026-12-03T07:30:00Z' }
    const right = { ...row(13), date_iso: '2026-12-04T20:00:00Z', date2_iso: '2026-12-04T21:00:00Z' }
    return [
      page([...Array.from({ length: 9 }, (_, i) => row(i + 1)), left], 1, { total: 12, perPage: 10 }),
      page([right], 2, { total: 11, perPage: 10 }),
    ]
  }

  it('recovers a skipped campus date from a single live window and honors later cancellations', async () => {
    const { catalog, fetcher, refresh, photos } = setup()
    const between = (id: number) => ({ ...row(id), date_iso: '2026-12-03T20:00:00Z', date2_iso: '2026-12-03T21:00:00Z' })
    const event = { ...between(12), thumbnail: 'https://events.scu.edu/live/image/width/100/height/100/photo.jpg' }
    for (const canceled of [false, true]) {
      const [left, right] = separatedPages()
      fetcher.mockResolvedValueOnce(left).mockResolvedValueOnce(right).mockResolvedValueOnce(page([
        event, { ...between(14), tags: ['Private'] }, { ...between(15), date_ts: null },
        { ...between(16), url: row(17).url }, row(18), { ...between(19), is_all_day: true },
        { ...between(20), date_iso: '2026-12-05T21:00:00Z', date2_iso: '2026-12-05T22:00:00Z' },
        ...(canceled ? [{ ...event, is_canceled: true }] : []),
      ], 1, { perPage: 10 }))
      await refresh()
      const ids = (await catalog.listUpcoming()).map(item => item.id)
      expect(ids).toHaveLength(canceled ? 12 : 13)
      expect(ids).toContain(scuCalendarId(13))
      expect(ids.includes(scuCalendarId(12))).toBe(!canceled)
      expect(Boolean(photos.photoFor(scuCalendarId(12)))).toBe(!canceled)
      expect(await catalog.getById(scuCalendarId(12))).toEqual(canceled ? null : expect.objectContaining({ date: '2026-12-03' }))
    }
    expect(fetcher).toHaveBeenCalledTimes(6)
    expect(fetcher.mock.calls[2][0]).toBe(SCU_CALENDAR_FEED.replace('end_date/%2B90%20days', 'start_date/2026-12-02/end_date/2026-12-04') + '?page=1')
    expect(fetcher.mock.calls[2][1]?.signal).toBe(fetcher.mock.calls[0][1]?.signal)
  })

  it('accepts an empty date window without resurrecting an earlier event', async () => {
    const { catalog, fetcher, refresh } = setup()
    const [left, right] = separatedPages()
    fetcher.mockResolvedValueOnce(page([row(50)])).mockResolvedValueOnce(left)
      .mockResolvedValueOnce(right).mockResolvedValueOnce(page([], 1, { perPage: 10 }))
    await refresh()
    await refresh()
    expect(await catalog.getById(scuCalendarId(50))).toBeNull()
    expect(await catalog.getById(scuCalendarId(13))).toMatchObject({ date: '2026-12-04' })
    expect(fetcher).toHaveBeenCalledTimes(4)
  })

  it.each([
    ['unavailable', () => new Response(null, { status: 503 })],
    ['multiple pages', () => page(Array.from({ length: 10 }, (_, i) => row(31 + i)), 1, { total: 12, perPage: 10 })],
    ['truncated', () => page([row(32)], 1, { total: 2, perPage: 10 })],
  ])('retains the previous snapshot when the date check is incomplete (%s)', async (_, result) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { catalog, fetcher, refresh, publish } = setup()
    const [left, right] = separatedPages()
    fetcher.mockResolvedValueOnce(page([row(50)])).mockResolvedValueOnce(left)
      .mockResolvedValueOnce(right).mockResolvedValueOnce(result())
    await refresh()
    const before = await catalog.listUpcoming()
    await refresh()
    expect(await catalog.listUpcoming()).toEqual(before)
    expect(fetcher).toHaveBeenCalledTimes(4)
    expect(publish).toHaveBeenCalledTimes(1)
  })

  it('accepts pages whose cached totals drifted by an event, keeping a row repeated across the seam once', async () => {
    const { catalog, fetcher, refresh } = setup()
    // Page 1 was cached when 4 events were listed; page 2 is fresher after one ended, so row 12 moved onto it.
    fetcher.mockResolvedValueOnce(page([row(11), row(12)], 1, { total: 4, perPage: 2 }))
      .mockResolvedValueOnce(page([row(12)], 2, { total: 3, perPage: 2 }))
    await refresh()
    const ids = (await catalog.listUpcoming()).map(event => event.id)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(ids).toHaveLength(3)
    expect(ids).toEqual(expect.arrayContaining([scuCalendarId(11), scuCalendarId(12), postedEvent.id]))
  })

  it('leaves unconfigured catalogs and the local posting mode alone', () => {
    const { posted } = setup()
    expect(withScuCalendar(posted, 'false', { publish: vi.fn() }).catalog).toBe(posted)
    expect(withScuCalendar(null, 'true', { publish: vi.fn() }).catalog).toBeNull()
  })
})

describe('official SCU calendar: online meetings typed as places', () => {
  it('skips a listing whose place is a meeting link, so no passcode is shown as a room', async () => {
    const { catalog, fetcher, refresh } = setup()
    fetcher.mockResolvedValueOnce(page([
      { ...row(21), location: 'https://scu.zoom.us/j/95500000000?pwd=abc123' },
      { ...row(22), location: 'Join on Microsoft Teams: teams.microsoft.com/l/meetup-join/1' },
      { ...row(23), location: 'www.example.org/stream' },
      { ...row(24), location: 'Benson Center, Williman Room' },
    ]))
    await refresh()
    const places = (await catalog.listUpcoming()).map(event => event.location)
    expect(places).toEqual(['Library', 'Benson Center, Williman Room'])
  })

  it('sets aside staff-only, alumni, applicant and opening-hours listings, so Discover shows campus events for students', async () => {
    const { catalog, fetcher, refresh } = setup()
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    fetcher.mockResolvedValueOnce(page([
      { ...row(31), title: 'UCC Fall QTR Meeting', group_title: 'Governance' },
      { ...row(32), title: 'IN-PERSON ONLY: Science Fiction', group_title: 'Osher' },
      { ...row(33), title: 'Sacramento: Trivia and Networking Night', group_title: 'Alumni Association' },
      { ...row(34), title: 'Reading Room Open', group_title: 'Archives &amp; Special Collections' },
      { ...row(35), title: 'MBA Information Session', group_title: 'Graduate Business', location: 'Lucas Hall' },
      { ...row(36), title: 'New Employee Welcome', group_title: 'Human Resources', location: 'TBD' },
      { ...row(37), title: 'Glean Team', group_title: 'Sustainability', location: 'The Forge Garden' },
    ]))
    await refresh()
    expect((await catalog.listUpcoming()).map(event => event.title)).toEqual(['Student post', 'Glean Team'])
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/1 campus events; set aside .*staff-only.*alumni|alumni.*staff-only/))
  })

  it('keeps a listing with a start and no end, assuming two hours, and says the end is assumed (Nov 30)', async () => {
    const { catalog, fetcher, refresh } = setup()
    fetcher.mockResolvedValueOnce(page([
      { ...row(41), title: 'Christmas Tree Lighting', group_title: 'Mission and Ministry', location: 'Outside the Mission Church', date2_ts: null, date2_iso: null },
      { ...row(42), title: 'Late Concert', group_title: 'Arts &amp; Sciences', location: 'Mission Santa Clara', date_iso: '2026-12-03T06:30:00Z', date2_ts: null, date2_iso: null },
      { ...row(43), title: 'No start either', date_ts: null, date2_ts: null, date2_iso: null },
    ]))
    await refresh()
    const listed = (await catalog.listUpcoming()).filter(event => event.endAssumed)
    expect(listed.map(event => [event.title, event.start, event.end])).toEqual([
      ['Christmas Tree Lighting', '12:00', '14:00'],
      // 10:30pm: two hours would cross midnight, so it is kept to the same day.
      ['Late Concert', '22:30', '23:59'],
    ])
  })
})

describe('extended official calendar planning window',()=>{
  it('requests 90 days and preserves the published occurrence ID for the Winter Internships Fair',async()=>{
    const {catalog,fetcher,refresh}=setup()
    fetcher.mockResolvedValueOnce(page([{...row(506204),title:'Winter Internships Fair',group_title:'Career Center',location:'Locatelli center',url:'https://events.scu.edu/school-of-education-and-counseling/event/506204-winter-internships-fair',date_iso:'2027-02-03T22:00:00Z',date2_iso:'2027-02-04T01:00:00Z',has_registration:1}]))
    await refresh()
    expect(String(fetcher.mock.calls[0][0])).toContain('%2B90%20days')
    expect(await catalog.getById(scuCalendarId(506204))).toMatchObject({id:scuCalendarId(506204),date:'2027-02-03',start:'14:00',end:'17:00'})
  })
})

describe('bounded extended discovery',()=>{
  it('falls back to a complete shorter window only when the page budget is exceeded and reports reduced coverage',async()=>{
    const {catalog,fetcher,refresh,unavailableSources}=setup()
    const tooMany=page([row()],1,{total:13,perPage:1})
    fetcher.mockResolvedValueOnce(tooMany).mockResolvedValueOnce(page([row()]))
    await refresh()
    expect(fetcher.mock.calls.map(([url])=>String(url).match(/%2B(\d+)%20days/)?.[1])).toEqual(['90','60'])
    expect(await catalog.getById(scuCalendarId(510149))).not.toBeNull()
    expect(unavailableSources()).toEqual(['SCU official calendar (beyond 60 days)'])
    await expect(catalog.getById(scuCalendarId(506204))).rejects.toMatchObject({kind:'unavailable'})
    fetcher.mockResolvedValueOnce(page([row()]))
    await refresh()
    expect(unavailableSources()).toEqual([])
    expect(await catalog.getById(scuCalendarId(506204))).toBeNull()
  })
  it('can retain the original 45-day coverage without relaxing response caps',async()=>{
    const {catalog,fetcher,refresh,unavailableSources}=setup()
    fetcher.mockResolvedValueOnce(page([row()],1,{total:13,perPage:1}))
      .mockResolvedValueOnce(page([row()],1,{total:13,perPage:1})).mockResolvedValueOnce(page([row()]))
    await refresh()
    expect(fetcher.mock.calls.map(([url])=>String(url).match(/%2B(\d+)%20days/)?.[1])).toEqual(['90','60','45'])
    expect((await catalog.listUpcoming()).map(e=>e.id)).toContain(scuCalendarId(510149))
    expect(unavailableSources()).toEqual(['SCU official calendar (beyond 45 days)'])
  })
})

describe('department confirmation for one-off SCU mirrors', () => {
  const original = {
    ...row(506204), group_title: 'Career Center', title: 'Winter Internships Fair', location: 'Locatelli center',
    url: 'https://events.scu.edu/career-center/event/506204-winter-internships-fair',
    date_iso: '2027-02-03T14:00:00-08:00', date2_iso: '2027-02-03T17:00:00-08:00',
    date_ts: 1801692000, date2_ts: 1801702800,
  }
  const mirror = { ...original, id: 511674, parent: original.id, url: 'https://events.scu.edu/live/events/506204-winter-internships-fair' }
  const id = scuCalendarId(original.id)

  it('restores only the requested original using its own ID and source, then honors a cancellation', async () => {
    const { catalog, fetcher, refresh, publish } = setup()
    const pagination = { perPage: 1, total: 2 }
    fetcher.mockResolvedValueOnce(page([mirror]))
      .mockResolvedValueOnce(page([row()], 1, pagination)).mockResolvedValueOnce(page([original], 2, pagination))
    await refresh()
    expect(fetcher.mock.calls[1][0]).toBe(SCU_CALENDAR_FEED.replace('/events/', '/events/group/Career%20Center/') + '?page=1')
    expect(await catalog.listUpcoming()).toEqual([postedEvent, expect.objectContaining({
      id, start: '14:00', end: '17:00', description: expect.stringContaining(original.url),
    })])
    expect(await catalog.getById(scuCalendarId(mirror.id))).toBeNull()
    fetcher.mockResolvedValueOnce(page([mirror])).mockResolvedValueOnce(page([{ ...original, is_canceled: 1 }]))
    await refresh()
    expect(await catalog.getById(id)).toBeNull()
    expect(publish.mock.calls).toEqual([[id], [id]])
  })

  it('preserves distinct start times and marks missing ends as estimated', async () => {
    const { catalog, fetcher, refresh } = setup()
    const concerts = [517369, 517226].map((number, index) => ({
      ...row(number), title: 'iSing’s Holiday Concert', group_title: 'Center for Spirituality and Faith',
      location: 'Mission Santa Clara de Asis', date2_iso: null, date2_ts: null,
      date_iso: index ? '2026-12-19T14:00:00-08:00' : '2026-12-18T19:00:00-08:00',
      date_ts: index ? 1797717600 : 1797649200,
      url: `https://events.scu.edu/center-for-spirituality-and-faith/event/${number}-isings-holiday-concert`,
    }))
    fetcher.mockResolvedValueOnce(page(concerts.map(item => ({ ...item, id: item.id + 2, parent: item.id }))))
      .mockResolvedValueOnce(page(concerts))
    await refresh()
    expect((await catalog.listUpcoming()).slice(1)).toMatchObject([
      { id: scuCalendarId(517369), start: '19:00', end: '21:00', endAssumed: true },
      { id: scuCalendarId(517226), start: '14:00', end: '16:00', endAssumed: true },
    ])
  })

  it('does not fetch for unsafe or ambiguous mirrors or override a central cancellation', async () => {
    const { catalog, fetcher, refresh } = setup()
    for (const rows of [
      [{ ...mirror, parent: 123 }], [{ ...mirror, repeats: 'weekly' }], [{ ...mirror, date_ts: null }],
      [{ ...mirror, is_canceled: 1 }], [{ ...mirror, group_title: 'Other group' }],
      [mirror, { ...original, is_canceled: 1 }], [mirror, { ...mirror, id: 123, parent: 124, title: 'Similar title' }],
    ]) {
      fetcher.mockResolvedValueOnce(page(rows))
      await refresh()
      expect(await catalog.listUpcoming()).toEqual([postedEvent])
    }
    expect(fetcher).toHaveBeenCalledTimes(7)
  })

  it('keeps the central event alone when the room or UTC offset is written differently', async () => {
    const { catalog, fetcher, refresh } = setup()
    for (const change of [{ date_iso: '2027-02-03T22:00:00Z' }, { location: 'Locatelli center  ' }]) {
      const existing = { ...original, id: 506205, url: row(506205).url, ...change }
      fetcher.mockResolvedValueOnce(page([mirror, existing]))
      await refresh()
      expect(await catalog.listUpcoming()).toMatchObject([postedEvent, { id: scuCalendarId(existing.id) }])
    }
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('rejects mismatched or conflicting department records', async () => {
    const { catalog, fetcher, refresh } = setup()
    for (const rows of [
      [], [{ ...original, title: 'Different' }], [{ ...original, location: 'Elsewhere' }],
      [{ ...original, group_title: 'Other' }], [{ ...original, date_iso: '2027-02-03T15:00:00-08:00' }],
      [{ ...original, date_ts: 1801692001 }], [{ ...original, date2_iso: null }], [{ ...original, url: row(9).url }], [{ ...original, date_ts: null }],
      [original, { ...original, is_canceled: 1 }], [original, { ...original, id: 999, title: 'Different' }],
    ]) {
      fetcher.mockResolvedValueOnce(page([mirror])).mockResolvedValueOnce(page(rows))
      await refresh()
      expect(await catalog.listUpcoming()).toEqual([postedEvent])
    }
  })

  it('isolates a failed or over-budget department and distinguishes an outage from removal', async () => {
    const { catalog, fetcher, refresh, unavailableSources } = setup()
    for (const failure of [new Response('', { status: 503 }), page([row()], 1, { perPage: 1, total: 3 })]) {
      fetcher.mockResolvedValueOnce(page([row(), mirror])).mockResolvedValueOnce(failure)
      await refresh()
      expect(await catalog.listUpcoming()).toHaveLength(2)
      expect(unavailableSources()).toEqual(['Career Center'])
      await expect(catalog.getById(id)).rejects.toMatchObject({ kind: 'unavailable' })
    }
    expect(fetcher).toHaveBeenCalledTimes(4)
    fetcher.mockResolvedValueOnce(page([mirror])).mockResolvedValueOnce(page([original]))
    await refresh()
    expect(unavailableSources()).toEqual([])
    expect(await catalog.getById(id)).toMatchObject({ id })
  })
})
