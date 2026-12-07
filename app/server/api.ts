// HTTP Controller. Shared validation and persistence remain in Model.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { clientIp } from './clientIp'
import { AuthCheckLimitError, createVerifiedTokenGuard } from './verifiedTokens'
import { EventCatalogError, BASE_FIELD_ORDER, DRAFT_FIELD_ORDER, EDITING_OFF_ERROR, NOT_OWNED_ERROR, NOT_YOUR_EVENT_ERROR, isCatalogId, isEditKey, type EventCatalogPort, type EventDraft } from '../src/model/eventCatalog'
import { readCatalogWithDeadline, CatalogReadTimeoutError } from '../src/controller/catalogReads'
import type { CatalogPublisherPort } from '../src/model/catalogChanged'
import { isOfficialListing, isReportReason } from '../src/model/postTrust'
import type { ReportGateway } from './eventReports'

export const MAX_POST_BYTES = 16_384
export const POSTS_PER_MINUTE = 20
/** Reports one connection may send a minute: enough to flag a few fakes, too few to flood. */
export const REPORTS_PER_MINUTE = 10
/** The poster's edit key travels in this header, never in the URL, so it stays out of access logs. */
export const EDIT_KEY_HEADER = 'x-sidequest-edit-key'
class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

/** A verified actor is checked before constructing a per-request write catalog. */
export type PostingGateway = {
  userFor(token: string): Promise<string | null>
  catalogFor(token: string): EventCatalogPort
}
/** The Git commit this server was built from, so anyone can check the live site runs the tested release.
 *  Render sets RENDER_GIT_COMMIT; anywhere else it is null. Only a plain commit hash is ever echoed. */
export function releaseCommit(env: Record<string, string | undefined> = process.env): string | null {
  const commit = (env.RENDER_GIT_COMMIT ?? env.SIDEQUEST_RELEASE_COMMIT ?? '').trim().toLowerCase()
  return /^[0-9a-f]{7,40}$/.test(commit) ? commit : null
}

export function createCatalogApi(catalog: EventCatalogPort | null, clock: () => number = Date.now, publisher?: CatalogPublisherPort, posting?: { gateway: PostingGateway | null; reports?: ReportGateway | null }, unavailableSources: () => string[] = () => []) {
  const sessions = createVerifiedTokenGuard(clock, { ttlMs: 0 })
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
    // The seven base fields are always text. Legacy policy fields are optional for compatibility.
    // The access statement is never accepted from a client: the catalog builds it word for word.
    if (Object.keys(data).some(key => !(DRAFT_FIELD_ORDER as readonly string[]).includes(key)) ||
        BASE_FIELD_ORDER.some(key => typeof data[key] !== 'string') ||
        (['organizer', 'contact', 'hostKind'] as const).some(key => data[key] !== undefined && typeof data[key] !== 'string') ||
        (data.spaceConfirmed !== undefined && typeof data.spaceConfirmed !== 'boolean')) {
      throw new HttpError(400, 'Provide only the supported event fields. Event IDs are assigned by the catalog.')
    }
    return Object.fromEntries(DRAFT_FIELD_ORDER.filter(key => data[key] !== undefined).map(key => [key, data[key]])) as EventDraft
  }
  /** A small JSON object body (a report). An empty body reads as {}. */
  async function smallJson(req: IncomingMessage): Promise<Record<string, unknown>> {
    let size = 0
    const chunks: Buffer[] = []
    for await (const chunk of req) {
      size += Buffer.byteLength(chunk)
      if (size > 1024) throw new HttpError(413, 'This report is too large.')
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    if (!size) return {}
    let value: unknown
    try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw new HttpError(400, 'Unsupported report.') }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Unsupported report.')
    return value as Record<string, unknown>
  }
  /** The caller's verified SCU session token, checked against Supabase Auth. Throws an HttpError otherwise. */
  async function verifiedToken(req: IncomingMessage, action: string): Promise<string> {
    if (!posting?.gateway) throw new HttpError(503, 'Verified posting is not configured on this server.')
    const header = req.headers.authorization
    const token = typeof header === 'string' ? /^Bearer ([A-Za-z0-9._~-]{20,8192})$/.exec(header)?.[1] : undefined
    if (!token) throw new HttpError(401, `Sign in with your SCU account to ${action}.`)
    const gateway = posting.gateway
    let actor: string | null
    try { actor = await sessions.check(req, token, value => gateway.userFor(value)) }
    catch (error) {
      if (error instanceof AuthCheckLimitError) throw new HttpError(429, error.message)
      throw new HttpError(503, 'The sign-in service is unavailable. Try again.')
    }
    if (!actor) throw new HttpError(401, `Your session ended. Sign in again to ${action}.`)
    return token
  }
  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    let url: URL
    try { url = new URL(req.url ?? '/', 'http://sidequest.local') } catch { reply(res, 400, { error: 'Invalid request URL.' }); return true }
    if (!url.pathname.startsWith('/api/')) return false
    try {
      if (url.pathname === '/api/version' && req.method === 'GET') { reply(res, 200, { commit: releaseCommit() }); return true }
      if (url.pathname === '/api/catalog/availability') {
        if (req.method !== 'GET') throw new HttpError(405, 'Only reading calendar availability is supported here.')
        reply(res, 200, { unavailable: unavailableSources() }); return true
      }
      if (url.pathname === '/api/catalog' && req.method === 'GET') { reply(res, 200, { shared: catalog !== null, ...(posting ? { postingRequiresSignIn: true } : {}), ...(posting?.reports && posting.gateway ? { reporting: true } : {}) }); return true }
      if (url.pathname === '/api/events/report') {
        // A signed-in student reports a post. The database records the reporter from the session and weighs
        // the reports; this server never says who reported or how many reports a post has.
        if (req.method !== 'POST') throw new HttpError(405, 'Only sending a report is supported here.')
        if (!catalog || !posting?.reports) throw new HttpError(404, 'Reporting is not turned on.')
        const origin = req.headers.origin
        if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, 'Report events from the SideQuest site.')
        const id = url.searchParams.get('id') ?? ''
        if ([...url.searchParams.keys()].some(key => key !== 'id') || !isCatalogId(id)) throw new HttpError(400, 'Unsupported report.')
        const token = await verifiedToken(req, 'report an event')
        const body = await smallJson(req)
        const reason = body.reason === undefined ? 'not_real' : body.reason
        if (!isReportReason(reason) || Object.keys(body).some(key => key !== 'reason')) throw new HttpError(400, 'Unsupported report.')
        const now = clock(), key = `report:${clientIp(req)}`
        const limit = limits.get(key) ?? { count: 0, until: now + 60_000 }
        if (limit.until <= now) { limit.count = 0; limit.until = now + 60_000 }
        if (limit.count >= REPORTS_PER_MINUTE) throw new HttpError(429, 'Too many reports. Wait a minute before trying again.')
        limit.count++; limits.set(key, limit)
        const event = await readCatalogWithDeadline(() => catalog.getById(id))
        if (!event || isOfficialListing(event)) throw new HttpError(404, 'Only students’ posts can be reported.')
        await posting.reports.report(token, id, reason)
        reply(res, 200, { reported: id })
        try { publisher?.publish(id) } catch { /* Open browsers catch up on their next refresh. */ }
        return true
      }
      if (url.pathname === '/api/events/mine') {
        // Which upcoming events the signed-in account posted, so the app can offer Edit and Delete.
        if (req.method !== 'GET') throw new HttpError(405, 'Only reading your events is supported here.')
        if (!catalog || !posting) throw new HttpError(404, 'Your events are not available on this server.')
        if ([...url.searchParams.keys()].length) throw new HttpError(400, 'Unsupported catalog query.')
        const own = posting.gateway?.catalogFor(await verifiedToken(req, 'see your events'))
        if (!own?.ownIds) throw new HttpError(501, EDITING_OFF_ERROR)
        reply(res, 200, { ids: await readCatalogWithDeadline(() => own.ownIds!()) })
        return true
      }
      if (url.pathname !== '/api/events') throw new HttpError(404, 'Unknown catalog endpoint.')
      // DELETE exists only with verified posting: a server without sign-in never forwards one.
      if (!['GET', 'POST', 'PATCH', ...(posting ? ['DELETE'] : [])].includes(req.method ?? '')) throw new HttpError(405, posting ? 'Only reading, posting, editing and deleting events are supported.' : 'Only reading, posting and editing events are supported.')
      if (!catalog) throw new HttpError(503, 'The shared catalog is not configured on this server.')
      if (req.method === 'GET') {
        if ([...url.searchParams.keys()].some(key => key !== 'id')) throw new HttpError(400, 'Unsupported catalog query.')
        const id = url.searchParams.get('id')
        const data = id === null ? await readCatalogWithDeadline(() => catalog.listUpcoming()) : await readCatalogWithDeadline(() => catalog.getById(id))
        reply(res, 200, data)
      } else {
        const origin = req.headers.origin
        if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, req.method === 'PATCH' ? 'Edit events from the SideQuest site.' : req.method === 'DELETE' ? 'Delete events from the SideQuest site.' : 'Post events from the SideQuest site.')
        const now = clock(), ip = clientIp(req)
        for (const [key, value] of limits) if (value.until <= now) limits.delete(key)
        if (limits.size >= 10_000 && !limits.has(ip)) throw new HttpError(429, 'The catalog is busy. Please try again later.')
        const limit = limits.get(ip) ?? { count: 0, until: now + 60_000 }
        if (limit.count >= POSTS_PER_MINUTE) throw new HttpError(429, 'Too many event submissions. Wait a minute before trying again.')
        limit.count++; limits.set(ip, limit)
        if (req.method === 'PATCH' || req.method === 'DELETE') {
          if ([...url.searchParams.keys()].some(key => key !== 'id')) throw new HttpError(400, 'Unsupported catalog query.')
          const id = url.searchParams.get('id') ?? ''
          if (posting) {
            // Signed-in owners only. The request runs with the caller's own token, so Postgres
            // row security decides whose event it is; the server never trusts a client claim.
            const token = await verifiedToken(req, req.method === 'DELETE' ? 'delete your event' : 'edit your event')
            if (!isCatalogId(id)) throw new HttpError(403, NOT_OWNED_ERROR)
            const own = posting.gateway!.catalogFor(token)
            if (req.method === 'DELETE') {
              if (!own.deleteOwn) throw new HttpError(501, EDITING_OFF_ERROR)
              await own.deleteOwn(id)
              reply(res, 200, { deleted: id })
              try { publisher?.publish(id) } catch { /* A manual refresh remains available. */ }
              return true
            }
            if (!own.updateOwn) throw new HttpError(501, EDITING_OFF_ERROR)
            const updated = await own.updateOwn(id, await draftFrom(req))
            reply(res, 200, updated)
            try { publisher?.publish(updated.id) } catch { /* A manual refresh remains available. */ }
            return true
          }
          const key = req.headers[EDIT_KEY_HEADER]
          if (!catalog.update) throw new HttpError(501, EDITING_OFF_ERROR)
          if (!isCatalogId(id) || !isEditKey(key)) throw new HttpError(403, NOT_YOUR_EVENT_ERROR)
          const updated = await catalog.update(id, await draftFrom(req), key)
          reply(res, 200, updated)
          try { publisher?.publish(updated.id) } catch { /* A manual refresh remains available. */ }
          return true
        }
        let created
        if (posting) {
          const token = await verifiedToken(req, 'post an event')
          // Forward the original verified session; the database must independently enforce RLS
          // and records this account as the event's owner. Never fall back to an anonymous insert
          // and never issue a post-hoc edit key.
          created = await posting.gateway!.catalogFor(token).create(await draftFrom(req))
        } else {
          created = catalog.createWithEditKey ? await catalog.createWithEditKey(await draftFrom(req)) : await catalog.create(await draftFrom(req))
        }
        reply(res, 201, created)
        // Notifications are best-effort; confirmed writes are authoritative.
        try { publisher?.publish(created.id) } catch { /* A manual refresh remains available. */ }
      }
    } catch (error) {
      if (error instanceof HttpError) reply(res, error.status, { error: error.message })
      else if (error instanceof CatalogReadTimeoutError) reply(res, 504, { error: error.message })
      else if (error instanceof EventCatalogError) reply(res, error.message === NOT_YOUR_EVENT_ERROR || error.message === NOT_OWNED_ERROR ? 403 : error.kind === 'invalid' ? 400 : 503, { error: error.message })
      else reply(res, 503, { error: 'The catalog is unavailable. Please try again.' })
    }
    return true
  }
}
