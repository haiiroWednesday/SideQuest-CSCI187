import { afterEach, describe, expect, it, vi } from 'vitest'
import { createScuCalendarCatalog, SCU_CALENDAR_FEED, withScuCalendar } from '../server/scuCalendar'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'
import { scuCalendarId } from '../src/model/scuCalendarId'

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
  it('reads all pages, filters incomplete and conflicting entries, and keeps student posts on the existing catalog', async () => {
    const { catalog, fetcher, posted, refresh, publish } = setup()
    const pagination = { total: 12, perPage: 10 }
    fetcher.mockResolvedValueOnce(page([
      row(), { ...row(2), date2_ts: null }, { ...row(3), is_all_day: 1 },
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

  it('accepts pages whose cached totals drifted by an event, keeping a row repeated across the seam once', async () => {
    const { catalog, fetcher, refresh } = setup()
    // Page 1 was cached when 4 events were listed; page 2 is fresher after one ended, so row 12 moved onto it.
    fetcher.mockResolvedValueOnce(page([row(11), row(12)], 1, { total: 4, perPage: 2 }))
      .mockResolvedValueOnce(page([row(12)], 2, { total: 3, perPage: 2 }))
    await refresh()
    const ids = (await catalog.listUpcoming()).map(event => event.id)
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
  it('keeps only what students can go to: no staff, faculty, Osher or alumni groups, opening hours, or video-only places', async () => {
    const { catalog, fetcher, refresh } = setup()
    fetcher.mockResolvedValueOnce(page([
      { ...row(31), group_title: 'Alumni Association', title: 'Sacramento: Annual Christmas Reception', location: 'At the Home of Susan Bitar ’91' },
      { ...row(32), group_title: 'Human Resources', title: 'New Employee Welcome' },
      { ...row(33), group_title: 'Osher', title: 'IN-PERSON ONLY: The Civil War', location: 'Guadalupe Hall Room 150/151' },
      { ...row(34), group_title: 'Archives &amp; Special Collections', title: 'Reading Room Open' },
      { ...row(35), group_title: 'Sustainability', title: 'Repair Café', location: 'Virtual via Zoom' },
      { ...row(36), group_title: 'Global Engagement', title: 'Christmas Tree Decorations', location: 'Varsi Hall, Global Engagement' },
      { ...row(37), group_title: 'Library', title: 'Study break', location: 'Zoom or in person: Learning Commons' },
    ]))
    await refresh()
    const titles = (await catalog.listUpcoming()).filter(event => event.id !== postedEvent.id).map(event => event.title)
    expect(titles.sort()).toEqual(['Christmas Tree Decorations', 'Study break'])
  })
})
