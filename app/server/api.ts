// HTTP Controller. Shared validation and persistence remain in Model.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { clientIp } from './clientIp'
import { EventCatalogError, BASE_FIELD_ORDER, DRAFT_FIELD_ORDER, EDITING_OFF_ERROR, NOT_YOUR_EVENT_ERROR, isCatalogId, isEditKey, type EventCatalogPort, type EventDraft } from '../src/model/eventCatalog'
import { readCatalogWithDeadline, CatalogReadTimeoutError } from '../src/controller/catalogReads'
import type { CatalogPublisherPort } from '../src/model/catalogChanged'

export const MAX_POST_BYTES = 16_384
export const POSTS_PER_MINUTE = 20
/** The poster's edit key travels in this header, never in the URL, so it stays out of access logs. */
export const EDIT_KEY_HEADER = 'x-sidequest-edit-key'
class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

export function createCatalogApi(catalog: EventCatalogPort | null, clock: () => number = Date.now, publisher?: CatalogPublisherPort) {
  const limits = new Map<string, { count: number; until: number }>()
  const reply = (res: ServerResponse, status: number, value: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
    res.end(JSON.stringify(value))
  }
  async function draftFrom(req: IncomingMessage): Promise<EventDraft> {
    if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Send event details as JSON.')
    let size = 0
    const chunks: Buffer[] = []
    for await (const chunk of req) {
      size += Buffer.byteLength(chunk)
      if (size <= MAX_POST_BYTES) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    if (size > MAX_POST_BYTES) throw new HttpError(413, 'This event submission is too large.')
    let value: unknown
    try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw new HttpError(400, 'Event details must be valid JSON.') }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Provide an event object.')
    const data = value as Record<string, unknown>
    // The seven base fields are always text. Organizer, contact and the space confirmation may be
    // left out here; the catalog's posting rule then refuses the post with a readable message.
    // The access statement is never accepted from a client: the catalog builds it word for word.
    if (Object.keys(data).some(key => !(DRAFT_FIELD_ORDER as readonly string[]).includes(key)) ||
        BASE_FIELD_ORDER.some(key => typeof data[key] !== 'string') ||
        (['organizer', 'contact', 'hostKind'] as const).some(key => data[key] !== undefined && typeof data[key] !== 'string') ||
        (data.spaceConfirmed !== undefined && typeof data.spaceConfirmed !== 'boolean')) {
      throw new HttpError(400, 'Provide only the supported event fields. Event IDs are assigned by the catalog.')
    }
    return Object.fromEntries(DRAFT_FIELD_ORDER.filter(key => data[key] !== undefined).map(key => [key, data[key]])) as EventDraft
  }
  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    let url: URL
    try { url = new URL(req.url ?? '/', 'http://sidequest.local') } catch { reply(res, 400, { error: 'Invalid request URL.' }); return true }
    if (!url.pathname.startsWith('/api/')) return false
    try {
      if (url.pathname === '/api/catalog' && req.method === 'GET') { reply(res, 200, { shared: catalog !== null }); return true }
      if (url.pathname !== '/api/events') throw new HttpError(404, 'Unknown catalog endpoint.')
      if (!['GET', 'POST', 'PATCH'].includes(req.method ?? '')) throw new HttpError(405, 'Only reading, posting and editing events are supported.')
      if (!catalog) throw new HttpError(503, 'The shared catalog is not configured on this server.')
      if (req.method === 'GET') {
        if ([...url.searchParams.keys()].some(key => key !== 'id')) throw new HttpError(400, 'Unsupported catalog query.')
        const id = url.searchParams.get('id')
        const data = id === null ? await readCatalogWithDeadline(() => catalog.listUpcoming()) : await readCatalogWithDeadline(() => catalog.getById(id))
        reply(res, 200, data)
      } else {
        const origin = req.headers.origin
        if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, req.method === 'PATCH' ? 'Edit events from the SideQuest site.' : 'Post events from the SideQuest site.')
        const now = clock(), ip = clientIp(req)
        for (const [key, value] of limits) if (value.until <= now) limits.delete(key)
        if (limits.size >= 10_000 && !limits.has(ip)) throw new HttpError(429, 'The catalog is busy. Please try again later.')
        const limit = limits.get(ip) ?? { count: 0, until: now + 60_000 }
        if (limit.count >= POSTS_PER_MINUTE) throw new HttpError(429, 'Too many event submissions. Wait a minute before trying again.')
        limit.count++; limits.set(ip, limit)
        if (req.method === 'PATCH') {
          if ([...url.searchParams.keys()].some(key => key !== 'id')) throw new HttpError(400, 'Unsupported catalog query.')
          const id = url.searchParams.get('id') ?? ''
          const key = req.headers[EDIT_KEY_HEADER]
          if (!catalog.update) throw new HttpError(501, EDITING_OFF_ERROR)
          if (!isCatalogId(id) || !isEditKey(key)) throw new HttpError(403, NOT_YOUR_EVENT_ERROR)
          const updated = await catalog.update(id, await draftFrom(req), key)
          reply(res, 200, updated)
          try { publisher?.publish(updated.id) } catch { /* A manual refresh remains available. */ }
          return true
        }
        const created = catalog.createWithEditKey ? await catalog.createWithEditKey(await draftFrom(req)) : await catalog.create(await draftFrom(req))
        reply(res, 201, created)
        // Notifications are best-effort; confirmed writes are authoritative.
        try { publisher?.publish(created.id) } catch { /* A manual refresh remains available. */ }
      }
    } catch (error) {
      if (error instanceof HttpError) reply(res, error.status, { error: error.message })
      else if (error instanceof CatalogReadTimeoutError) reply(res, 504, { error: error.message })
      else if (error instanceof EventCatalogError) reply(res, error.message === NOT_YOUR_EVENT_ERROR ? 403 : error.kind === 'invalid' ? 400 : 503, { error: error.message })
      else reply(res, 503, { error: 'The catalog is unavailable. Please try again.' })
    }
    return true
  }
}
