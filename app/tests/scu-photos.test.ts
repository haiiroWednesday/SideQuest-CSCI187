import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createScuCalendarCatalog, scuPhotoFrom } from '../server/scuCalendar'
import { createEventPhotoApi } from '../server/eventPhotos'
import { scuCalendarId } from '../src/model/scuCalendarId'
import type { EventCatalogPort } from '../src/model/eventCatalog'

// SCU listings carry their host's picture (Nov 30). The server keeps only SCU's own image service,
// asks for a 480px square, and serves it from our origin so the page's image policy stays 'self'.
const THUMB = 'https://events.scu.edu/live/image/gid/20/width/150/height/150/crop/1/src_region/0,0,1365,1365/9978_Ofrenda_square.jpg'
const BIG = 'https://events.scu.edu/live/image/gid/20/width/480/height/480/crop/1/src_region/0,0,1365,1365/9978_Ofrenda_square.jpg'
const startClock = Date.parse('2026-11-24T18:00:00Z')

function row(id: number, extra: Record<string, unknown> = {}) {
  return {
    id, status: 1, title: 'Ofrenda', location: 'Mission Church', group_title: 'Campus Ministry',
    url: `https://events.scu.edu/ministry/event/${id}-ofrenda`,
    date_iso: '2026-12-02T20:00:00Z', date2_iso: '2026-12-02T20:50:00Z', ...extra,
  }
}
const page = (data: unknown[]) => Response.json({ meta: { type: 'events', page: 1, total_pages: 1, total_results: data.length, per_page: 100 }, data })

function fakeRes() {
  const out: { status?: number; headers?: Record<string, string>; body?: unknown } = {}
  const res = { writeHead: (status: number, headers: Record<string, string>) => { out.status = status; out.headers = headers }, end: (body?: unknown) => { out.body = body } } as unknown as ServerResponse
  return { res, out }
}
const req = (url: string, method = 'GET') => ({ url, method }) as IncomingMessage

afterEach(() => vi.restoreAllMocks())

describe('SCU listing pictures', () => {
  it('keeps only SCU image URLs and asks for the 480px square', () => {
    expect(scuPhotoFrom({ thumbnail: THUMB, thumbnail_alt: 'An <b>ofrenda</b> &amp; candles' })).toEqual({ url: BIG, alt: 'An ofrenda & candles' })
    expect(scuPhotoFrom({ thumbnail: THUMB })).toEqual({ url: BIG, alt: '' })
    for (const bad of [
      THUMB.replace('https:', 'http:'), THUMB.replace('events.scu.edu', 'evil.example'),
      THUMB.replace('events.scu.edu', 'events.scu.edu.evil.example'), `${THUMB}?x=1`,
      'https://events.scu.edu/live/files/123-flyer.pdf', 'not a url', 42, null,
    ]) expect(scuPhotoFrom({ thumbnail: bad })).toBeNull()
  })

  it('lists pictures only for listings in the current snapshot, and drops them when it goes stale', async () => {
    const posted: EventCatalogPort = { listUpcoming: async () => [], getById: async () => null, create: vi.fn() }
    const fetcher = vi.fn<typeof fetch>()
    let now = startClock
    const feed = createScuCalendarCatalog(posted, { publish: vi.fn() }, { fetcher, clock: () => now })
    fetcher.mockResolvedValueOnce(page([
      row(1, { thumbnail: THUMB, thumbnail_alt: 'Candles' }),
      row(2),
      row(3, { thumbnail: THUMB, is_canceled: 1 }),
      row(4, { thumbnail: 'https://elsewhere.example/a.jpg' }),
    ]))
    await feed.refresh()
    expect(feed.photos.list()).toEqual({ [scuCalendarId(1)]: 'Candles' })
    expect(feed.photos.photoFor(scuCalendarId(1).toUpperCase())).toEqual({ url: BIG, alt: 'Candles' })
    expect(feed.photos.photoFor(scuCalendarId(2))).toBeNull()
    now += 6 * 60 * 60_000 + 60_000
    expect(feed.photos.list()).toEqual({})
    expect(feed.photos.photoFor(scuCalendarId(1))).toBeNull()
  })
})

describe('picture routes', () => {
  const id = scuCalendarId(1)
  const source = { list: () => ({ [id]: 'Candles' }), photoFor: (key: string) => key.toLowerCase() === id ? { url: BIG, alt: 'Candles' } : null }

  it('lists which events have a picture', async () => {
    const { res, out } = fakeRes()
    expect(await createEventPhotoApi(source)(req('/api/events/photos'), res)).toBe(true)
    expect(out.status).toBe(200)
    expect(JSON.parse(String(out.body))).toEqual({ photos: { [id]: 'Candles' } })
  })

  it('serves the picture from our origin, cached, sandboxed and without following redirects', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }))
    const api = createEventPhotoApi(source, { fetcher })
    const first = fakeRes(), second = fakeRes()
    await api(req(`/api/events/photo/${id}`), first.res)
    await api(req(`/api/events/photo/${id.toUpperCase()}`), second.res)
    expect(first.out.status).toBe(200)
    expect(first.out.headers).toMatchObject({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' })
    expect(first.out.headers?.['Content-Security-Policy']).toContain('sandbox')
    expect(Buffer.from(first.out.body as Buffer)).toEqual(Buffer.from([1, 2, 3]))
    expect(second.out.status).toBe(200)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0][0]).toBe(BIG)
    expect(fetcher.mock.calls[0][1]).toMatchObject({ redirect: 'error' })
  })

  it('refuses unknown events, other methods, queries, and anything that is not a picture', async () => {
    const svg = vi.fn<typeof fetch>(async () => new Response('<svg onload=alert(1)>', { headers: { 'content-type': 'image/svg+xml' } }))
    const api = createEventPhotoApi(source, { fetcher: svg })
    const cases: [string, string, number][] = [
      [`/api/events/photo/${scuCalendarId(2)}`, 'GET', 404], ['/api/events/photo/not-an-id', 'GET', 404],
      [`/api/events/photo/${id}`, 'POST', 405], [`/api/events/photo/${id}?size=9999`, 'GET', 400],
      [`/api/events/photo/${id}`, 'GET', 502],
    ]
    for (const [url, method, status] of cases) {
      const { res, out } = fakeRes()
      expect(await api(req(url, method), res)).toBe(true)
      expect([url, out.status]).toEqual([url, status])
    }
  })

  it('leaves every other path to the next handler, and lists nothing with the SCU feed off', async () => {
    const { res } = fakeRes()
    expect(await createEventPhotoApi(source)(req('/api/events'), res)).toBe(false)
    const off = fakeRes()
    await createEventPhotoApi(undefined)(req('/api/events/photos'), off.res)
    expect(JSON.parse(String(off.out.body))).toEqual({ photos: {} })
  })
})
