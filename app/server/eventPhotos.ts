// Host pictures for SCU calendar listings (Nov 30). SCU's feed names a picture for most listings; the
// browser gets it through this server, so the page's image policy stays 'self' and students' browsers
// never contact SCU's image service directly. Only listings in the current snapshot have a picture.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { EventPhotoSource } from './scuCalendar'
import type { ApprovedFlyerSource } from './approvedFlyers'

export const EVENT_PHOTOS_PATH = '/api/events/photos'
const PHOTO_PREFIX = '/api/events/photo/'
const MAX_BYTES = 1_500_000
const CACHE_ENTRIES = 300
const FETCH_TIMEOUT_MS = 8_000
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Cached = { url: string; type: string; body: Buffer }

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  res.end(JSON.stringify(body))
}

async function readImage(response: Response): Promise<Buffer> {
  if (!response.body || Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body?.cancel().catch(() => {})
    throw new Error('Missing or oversized picture')
  }
  const reader = response.body.getReader(), parts: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_BYTES) throw new Error('Oversized picture')
      parts.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  return Buffer.concat(parts)
}

export function createEventPhotoApi(source: EventPhotoSource | undefined, { fetcher = fetch, flyers }: { fetcher?: typeof fetch; flyers?: ApprovedFlyerSource } = {}) {
  // Most recently served last; the oldest is dropped past CACHE_ENTRIES.
  const cache = new Map<string, Cached>()
  const pending = new Map<string, Promise<Cached>>()

  async function load(id: string, url: string): Promise<Cached> {
    const hit = cache.get(id)
    if (hit && hit.url === url) { cache.delete(id); cache.set(id, hit); return hit }
    const running = pending.get(id)
    if (running) return running
    const next = (async () => {
      const response = await fetcher(url, { redirect: 'error', headers: { Accept: 'image/webp,image/jpeg,image/png,image/gif' }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
      const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
      if (!response.ok || !TYPES.has(type)) { await response.body?.cancel().catch(() => {}); throw new Error('Not a picture') }
      const item = { url, type, body: await readImage(response) }
      cache.set(id, item)
      while (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value!)
      return item
    })().finally(() => pending.delete(id))
    pending.set(id, next)
    return next
  }

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    let url: URL
    try { url = new URL(req.url ?? '/', 'http://sidequest.local') } catch { return false }
    const list = url.pathname === EVENT_PHOTOS_PATH
    if (!list && !url.pathname.startsWith(PHOTO_PREFIX)) return false
    if (req.method !== 'GET' && req.method !== 'HEAD') { json(res, 405, { error: 'Only reading pictures is supported.' }); return true }
    if ([...url.searchParams.keys()].length) { json(res, 400, { error: 'Unsupported picture query.' }); return true }
    if (list) {
      let approved = {}
      try { approved = await flyers?.list() ?? {} } catch { /* Fail closed on flyer visibility. */ }
      json(res, 200, { photos: { ...source?.list(), ...approved } }); return true
    }
    const id = url.pathname.slice(PHOTO_PREFIX.length)
    if (ID.test(id) && flyers) {
      try {
        const flyer = await flyers.photoFor(id)
        if (flyer) {
          res.writeHead(200, { 'Content-Type': flyer.type, 'Content-Length': String(flyer.body.length),
            'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" })
          res.end(req.method === 'HEAD' ? undefined : flyer.body); return true
        }
      } catch { json(res, 503, { error: 'Flyer temporarily unavailable.' }); return true }
    }
    const photo = ID.test(id) ? source?.photoFor(id) : null
    if (!photo) { json(res, 404, { error: 'No picture for this event.' }); return true }
    try {
      const item = await load(id.toLowerCase(), photo.url)
      res.writeHead(200, {
        'Content-Type': item.type, 'Content-Length': String(item.body.length),
        'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      })
      res.end(req.method === 'HEAD' ? undefined : item.body)
    } catch {
      json(res, 502, { error: 'The picture could not be loaded from SCU.' })
    }
    return true
  }
}
