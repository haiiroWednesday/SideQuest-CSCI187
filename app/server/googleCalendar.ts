// SERVER CONTROLLER: Google Calendar inside SideQuest.
// OFF unless SIDEQUEST_GOOGLE_CALENDAR_ENABLED=true and every credential is
// present. OAuth runs as a web-server flow with state and PKCE. Google tokens
// stay on this server, sealed with AES-256-GCM; the browser only ever sees
// "connected" or not. Import reads free/busy (start and end, never titles).
// Export writes a plan to Google only after the person turns it on.
// Without an account, Google is a one-time read: the server reads one week of
// free/busy, revokes the token at once and holds the blocks for a single pickup.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  GoogleHttpError, NOT_ENABLED, bearer, createRateLimiter, pathOf, readJson,
  redirectHome, requireSameOrigin, sendError, sendJson, withDeadline, type FetchLike,
} from './googleShared'
import { CAMPUS_TIME_ZONE, addDays, busyToBlocks, campusMidnight, isIsoDate, UnrepresentableBusyTimeError, type BusyBlock } from './googleTime'

export const SCOPE_FREEBUSY = 'https://www.googleapis.com/auth/calendar.freebusy'
export const SCOPE_EVENTS = 'https://www.googleapis.com/auth/calendar.events'
const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN = 'https://oauth2.googleapis.com/token'
const REVOKE = 'https://oauth2.googleapis.com/revoke'
const CALENDAR = 'https://www.googleapis.com/calendar/v3'
const PENDING_MS = 10 * 60_000
const PICKUP_MS = 5 * 60_000
const MAX_IMPORT_DAYS = 14
const PLAN_ID = /^[A-Za-z0-9_-]{1,80}$/
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

export type CalendarConfig = {
  clientId: string
  clientSecret: string
  redirectUri: string
  sealKey: Buffer // 32 bytes
}

export type GoogleConnection = {
  userId: string
  sealedAccess: string
  sealedRefresh: string | null
  accessExpiresAt: number
  scopes: string[]
  exportEnabled: boolean
  connectedAt: number
}
export interface GoogleConnectionStore {
  get(userId: string): Promise<GoogleConnection | null>
  put(connection: GoogleConnection): Promise<void>
  delete(userId: string): Promise<void>
}
export interface PlanLinkStore {
  get(userId: string, planId: string): Promise<string | null>
  put(userId: string, planId: string, googleEventId: string): Promise<void>
  delete(userId: string, planId: string): Promise<void>
  deleteAll(userId: string): Promise<void>
}
/** busy_times rows with source 'calendar', written with the person's own session. */
export interface CalendarBusyStore {
  replace(sessionToken: string, from: string, to: string, blocks: BusyBlock[]): Promise<void>
  removeAll(sessionToken: string): Promise<void>
}
export interface SessionIdentity {
  verify(sessionToken: string): Promise<{ userId: string } | null>
}

export type PlanEvent = { title: string; date: string; start: string; end: string; location?: string }
export type PlanChange =
  | { action: 'upsert'; planId: string; event: PlanEvent }
  | { action: 'remove'; planId: string }

export function memoryConnectionStore(): GoogleConnectionStore & { rows: Map<string, GoogleConnection> } {
  const rows = new Map<string, GoogleConnection>()
  return {
    rows,
    async get(userId) { return rows.get(userId) ?? null },
    async put(connection) { rows.set(connection.userId, { ...connection }) },
    async delete(userId) { rows.delete(userId) },
  }
}
export function memoryPlanLinkStore(): PlanLinkStore & { rows: Map<string, string> } {
  const rows = new Map<string, string>()
  const key = (u: string, p: string) => u + '\0' + p
  return {
    rows,
    async get(u, p) { return rows.get(key(u, p)) ?? null },
    async put(u, p, id) { rows.set(key(u, p), id) },
    async delete(u, p) { rows.delete(key(u, p)) },
    async deleteAll(u) { for (const k of [...rows.keys()]) if (k.startsWith(u + '\0')) rows.delete(k) },
  }
}

const b64url = (buf: Buffer) => buf.toString('base64url')

export function seal(key: Buffer, plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [b64url(iv), b64url(cipher.getAuthTag()), b64url(body)].join('.')
}
export function unseal(key: Buffer, sealed: string): string {
  const [iv, tag, body] = sealed.split('.').map(part => Buffer.from(part, 'base64url'))
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8')
}

export function calendarConfigFromEnv(env: Readonly<Record<string, unknown>>): CalendarConfig | null {
  if (env.SIDEQUEST_GOOGLE_CALENDAR_ENABLED !== 'true') return null
  const clientId = String(env.GOOGLE_OAUTH_CLIENT_ID ?? '').trim()
  const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim()
  const redirectUri = String(env.GOOGLE_OAUTH_REDIRECT_URI ?? '').trim()
  const sealKey = Buffer.from(String(env.SIDEQUEST_TOKEN_KEY ?? ''), 'base64')
  let redirectOk = false
  try {
    const url = new URL(redirectUri)
    redirectOk = url.pathname === '/api/google/calendar/callback' &&
      (url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  } catch { redirectOk = false }
  if (!clientId || !clientSecret || !redirectOk || sealKey.length !== 32) return null
  return { clientId, clientSecret, redirectUri, sealKey }
}

type Pending = { userId: string; sealedSession: string; verifier: string; scopes: string[]; exportEnabled: boolean; until: number }
/** A one-time read for someone without an account: the week to read, nothing else. */
type GuestPending = { from: string; to: string; verifier: string; until: number }

export type CalendarDeps = {
  config: CalendarConfig | null
  identity: SessionIdentity | null
  connections: GoogleConnectionStore
  links: PlanLinkStore
  busy: CalendarBusyStore | null
  fetch?: FetchLike
  clock?: () => number
}

export function createGoogleCalendarService(deps: CalendarDeps) {
  const clock = deps.clock ?? Date.now
  const http = withDeadline(deps.fetch ?? ((input, init) => fetch(input, init)))
  const pending = new Map<string, Pending>()
  const guestPending = new Map<string, GuestPending>()
  const pickups = new Map<string, { blocks: BusyBlock[]; until: number }>()
  const config = deps.config
  // Serialize connection mutations by account. Provider responses may arrive
  // after another request starts, but never after a later queued disconnect.
  const tails = new Map<string, Promise<void>>()
  function serial<T>(userId: string, work: () => Promise<T>): Promise<T> {
    const run = (tails.get(userId) ?? Promise.resolve()).then(work)
    const tail = run.then(() => undefined, () => undefined)
    tails.set(userId, tail)
    void tail.then(() => { if (tails.get(userId) === tail) tails.delete(userId) })
    return run
  }
  function invalidatePending(userId: string) {
    for (const [state, row] of pending) if (row.userId === userId) pending.delete(state)
  }
  async function active(userId: string, session: string): Promise<boolean> {
    try { return (await deps.identity?.verify(session))?.userId === userId }
    catch { return false }
  }

  function need(): CalendarConfig {
    if (!config) throw new GoogleHttpError(503, 'Google Calendar is not enabled.', NOT_ENABLED)
    return config
  }

  async function tokenRequest(form: Record<string, string>): Promise<Record<string, unknown>> {
    const response = await http(TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
    })
    const data = await response.json().catch(() => ({})) as Record<string, unknown>
    if (!response.ok) {
      if (data.error === 'invalid_grant') throw new GoogleHttpError(409, 'Reconnect Google to keep going.', 'reconnect')
      throw new GoogleHttpError(502, 'Google did not answer. Try again.')
    }
    return data
  }

  /** A fresh Google access token for this person, refreshed if it is about to expire. */
  async function accessToken(userId: string): Promise<{ token: string; connection: GoogleConnection }> {
    const cfg = need()
    const connection = await deps.connections.get(userId)
    if (!connection) throw new GoogleHttpError(409, 'Connect Google first.', 'not_connected')
    if (connection.accessExpiresAt > clock() + 60_000) {
      return { token: unseal(cfg.sealKey, connection.sealedAccess), connection }
    }
    if (!connection.sealedRefresh) {
      await deps.connections.delete(userId)
      throw new GoogleHttpError(409, 'Reconnect Google to keep going.', 'reconnect')
    }
    let data: Record<string, unknown>
    try {
      data = await tokenRequest({
        grant_type: 'refresh_token',
        refresh_token: unseal(cfg.sealKey, connection.sealedRefresh),
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
      })
    } catch (error) {
      if (error instanceof GoogleHttpError && error.code === 'reconnect') await deps.connections.delete(userId)
      throw error
    }
    const token = String(data.access_token ?? '')
    if (!token) throw new GoogleHttpError(502, 'Google did not answer. Try again.')
    const next = {
      ...connection,
      sealedAccess: seal(cfg.sealKey, token),
      accessExpiresAt: clock() + Number(data.expires_in ?? 3600) * 1000,
    }
    await deps.connections.put(next)
    return { token, connection: next }
  }

  async function google(token: string, method: string, path: string, body?: unknown): Promise<Response> {
    return http(CALENDAR + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  }

  /** Free/busy for [from, to] from the primary calendar, as same-day campus blocks. Never titles. */
  async function readBusy(token: string, from: string, to: string, keptNote: string): Promise<BusyBlock[]> {
    const response = await google(token, 'POST', '/freeBusy', {
      timeMin: new Date(campusMidnight(from)).toISOString(),
      timeMax: new Date(campusMidnight(addDays(to, 1))).toISOString(),
      timeZone: CAMPUS_TIME_ZONE,
      items: [{ id: 'primary' }],
    })
    if (response.status === 401) throw new GoogleHttpError(409, 'Reconnect Google to keep going.', 'reconnect')
    if (!response.ok) throw new GoogleHttpError(502, 'Google did not answer. Try again.')
    const data = await response.json() as { calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }> }
    const primary = data.calendars?.primary
    if (primary?.errors?.length || !Array.isArray(primary?.busy) || primary.busy.length > 500 ||
      !primary.busy.every(interval => interval && typeof interval.start === 'string' &&
        typeof interval.end === 'string' && Date.parse(interval.start) < Date.parse(interval.end))) {
      throw new GoogleHttpError(502, 'Google did not return a complete busy-time list. Try again.')
    }
    try {
      return busyToBlocks(primary.busy, from, to)
    } catch (error) {
      if (!(error instanceof UnrepresentableBusyTimeError)) throw error
      throw new GoogleHttpError(422, error.message + keptNote, 'unrepresentable_busy_time')
    }
  }
  function validWeek(from: string, to: string) {
    if (!isIsoDate(from) || !isIsoDate(to) || to < from || to > addDays(from, MAX_IMPORT_DAYS - 1)) {
      throw new GoogleHttpError(400, 'Pick up to two weeks to bring in.')
    }
  }
  function sweep(now: number) {
    for (const [key, row] of guestPending) if (row.until <= now) guestPending.delete(key)
    for (const [key, row] of pickups) if (row.until <= now) pickups.delete(key)
  }

  return {
    enabled: config !== null,

    /** Starts a one-time read for someone without an account: free/busy only, no refresh token. */
    beginGuest(from: string, to: string): string {
      const cfg = need()
      validWeek(from, to)
      const now = clock()
      sweep(now)
      if (guestPending.size > 5000) throw new GoogleHttpError(429, 'Too many requests. Try again in a minute.')
      const state = b64url(randomBytes(32))
      const verifier = b64url(randomBytes(48))
      guestPending.set(state, { from, to, verifier, until: now + PENDING_MS })
      const url = new URL(AUTHORIZE)
      url.search = new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: cfg.redirectUri,
        response_type: 'code',
        scope: SCOPE_FREEBUSY,
        state,
        code_challenge: b64url(createHash('sha256').update(verifier).digest()),
        code_challenge_method: 'S256',
        access_type: 'online',
        prompt: 'select_account',
      }).toString()
      return url.toString()
    },

    /** Google's return for a one-time read. Null when the state is not a guest read.
     *  Reads the week, revokes the token, and keeps the blocks for one pickup. Every result lands on a
     *  #google/read… route, which the app itself handles in the tab the read started from (Dec 2). */
    async finishGuest(query: URLSearchParams): Promise<{ hash: string; pickup?: string } | null> {
      const cfg = need()
      const state = query.get('state') ?? ''
      const row = guestPending.get(state)
      if (!row) return null
      guestPending.delete(state) // single use
      if (row.until <= clock()) return { hash: 'google/read-failed' }
      if (query.get('error')) return { hash: 'google/read-declined' }
      const code = query.get('code')
      if (!code || code.length > 2048) return { hash: 'google/read-failed' }
      let access = ''
      try {
        const data = await tokenRequest({
          grant_type: 'authorization_code', code, code_verifier: row.verifier,
          client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirectUri,
        })
        access = String(data.access_token ?? '')
        if (!access || !String(data.scope ?? '').split(/\s+/).includes(SCOPE_FREEBUSY)) return { hash: 'google/read-declined' }
        const blocks = await readBusy(access, row.from, row.to, '')
        const now = clock()
        sweep(now)
        if (pickups.size > 5000) return { hash: 'google/read-failed' }
        const pickup = b64url(randomBytes(32))
        pickups.set(pickup, { blocks, until: now + PICKUP_MS })
        return { hash: 'google/read', pickup }
      } catch {
        return { hash: 'google/read-failed' }
      } finally {
        // Nothing is kept: the access token is revoked whether the read worked or not.
        if (access) await http(REVOKE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: access }).toString(),
        }).catch(() => undefined)
      }
    },

    /** The blocks of one finished guest read, once. */
    takePickup(id: string): BusyBlock[] | null {
      const row = pickups.get(id)
      pickups.delete(id)
      return row && row.until > clock() ? row.blocks : null
    },

    /** Pickup cookies are Secure whenever Google returns to an https address. */
    secureCookies: Boolean(config?.redirectUri.startsWith('https:')),

    async status(userId: string | null) {
      if (!config) return { enabled: false, connected: false, exportEnabled: false }
      const connection = userId ? await deps.connections.get(userId) : null
      return {
        enabled: true,
        connected: connection !== null,
        exportEnabled: Boolean(connection?.exportEnabled && connection.scopes.includes(SCOPE_EVENTS)),
      }
    },

    /** Starts consent. Returns Google's consent address; the person comes back to /#google/... */
    begin(userId: string, wantExport: boolean, sessionToken: string): string {
      const cfg = need()
      const now = clock()
      for (const [key, row] of pending) if (row.until <= now) pending.delete(key)
      if (pending.size > 5000) throw new GoogleHttpError(429, 'Too many requests. Try again in a minute.')
      const state = b64url(randomBytes(32))
      const verifier = b64url(randomBytes(48))
      const challenge = b64url(createHash('sha256').update(verifier).digest())
      const scopes = wantExport ? [SCOPE_FREEBUSY, SCOPE_EVENTS] : [SCOPE_FREEBUSY]
      pending.set(state, { userId, sealedSession: seal(cfg.sealKey, sessionToken), verifier, scopes, exportEnabled: wantExport, until: now + PENDING_MS })
      const url = new URL(AUTHORIZE)
      url.search = new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: cfg.redirectUri,
        response_type: 'code',
        scope: scopes.join(' '),
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        access_type: 'offline',
        include_granted_scopes: 'true',
        prompt: 'consent',
      }).toString()
      return url.toString()
    },

    /** Handles Google's redirect. Returns the SideQuest hash route to land on. */
    async finish(query: URLSearchParams): Promise<string> {
      const cfg = need()
      const state = query.get('state') ?? ''
      const row = pending.get(state)
      if (row) pending.delete(state) // single use, whatever happens next
      if (!row || row.until <= clock()) return 'google/failed'
      if (query.get('error')) return 'google/declined'
      const code = query.get('code')
      if (!code || code.length > 2048) return 'google/failed'
      return serial(row.userId, async () => {
        if (row.until <= clock()) return 'google/failed'
        const session = unseal(cfg.sealKey, row.sealedSession)
        if (!await active(row.userId, session)) return 'google/failed'
        let data: Record<string, unknown>
        try {
          data = await tokenRequest({
            grant_type: 'authorization_code',
            code,
            code_verifier: row.verifier,
            client_id: cfg.clientId,
            client_secret: cfg.clientSecret,
            redirect_uri: cfg.redirectUri,
          })
        } catch { return 'google/failed' }
        const granted = String(data.scope ?? '').split(/\s+/).filter(Boolean)
        const access = String(data.access_token ?? '')
        if (!access || !granted.includes(SCOPE_FREEBUSY)) return 'google/declined'
        if (!await active(row.userId, session)) return 'google/failed'
        const before = await deps.connections.get(row.userId)
        const refresh = typeof data.refresh_token === 'string' ? data.refresh_token : null
        await deps.connections.put({
          userId: row.userId,
          sealedAccess: seal(cfg.sealKey, access),
          sealedRefresh: refresh ? seal(cfg.sealKey, refresh) : before?.sealedRefresh ?? null,
          accessExpiresAt: clock() + Number(data.expires_in ?? 3600) * 1000,
          scopes: granted,
          exportEnabled: row.exportEnabled && granted.includes(SCOPE_EVENTS),
          connectedAt: before?.connectedAt ?? clock(),
        })
        return 'google/connected'
      })
    },

    /** Reads free/busy for [from, to] and stores it as busy_times source 'calendar'. */
    async importBusy(userId: string, sessionToken: string, from: string, to: string): Promise<BusyBlock[]> {
      return serial(userId, async () => {
        need()
        if (!await active(userId, sessionToken)) throw new GoogleHttpError(401, 'Sign in to SideQuest first.', 'signed_out')
        validWeek(from, to)
        if (!deps.busy) throw new GoogleHttpError(503, 'Saved busy time is not enabled.', NOT_ENABLED)
        const { token } = await accessToken(userId)
        const blocks = await readBusy(token, from, to, ' Your previous import was kept.')
        if (!await active(userId, sessionToken)) throw new GoogleHttpError(401, 'Sign in to SideQuest first.', 'signed_out')
        await deps.busy.replace(sessionToken, from, to, blocks)
        return blocks
      })
    },

    async setExport(userId: string, enabled: boolean, sessionToken: string): Promise<{ exportEnabled: boolean; needsConsent: boolean }> {
      return serial(userId, async () => {
        need()
        if (!await active(userId, sessionToken)) throw new GoogleHttpError(401, 'Sign in to SideQuest first.', 'signed_out')
        const connection = await deps.connections.get(userId)
        if (!connection) throw new GoogleHttpError(409, 'Connect Google first.', 'not_connected')
        if (enabled && !connection.scopes.includes(SCOPE_EVENTS)) return { exportEnabled: false, needsConsent: true }
        if (!await active(userId, sessionToken)) throw new GoogleHttpError(401, 'Sign in to SideQuest first.', 'signed_out')
        await deps.connections.put({ ...connection, exportEnabled: enabled })
        return { exportEnabled: enabled, needsConsent: false }
      })
    },

    /** Mirrors one plan change into the person's Google Calendar, if export is on. */
    async syncPlan(userId: string, change: PlanChange, sessionToken: string): Promise<{ synced: boolean; googleEventId: string | null }> {
      return serial(userId, async () => {
        need()
        if (!await active(userId, sessionToken)) throw new GoogleHttpError(401, 'Sign in to SideQuest first.', 'signed_out')
        const connection = await deps.connections.get(userId)
        if (!connection?.exportEnabled || !connection.scopes.includes(SCOPE_EVENTS)) {
          return { synced: false, googleEventId: null }
        }
        const { token } = await accessToken(userId)
        const existing = await deps.links.get(userId, change.planId)
        if (!await active(userId, sessionToken)) throw new GoogleHttpError(401, 'Sign in to SideQuest first.', 'signed_out')
        if (change.action === 'remove') {
          if (existing) {
            const response = await google(token, 'DELETE', `/calendars/primary/events/${encodeURIComponent(existing)}`)
            if (!response.ok && response.status !== 404 && response.status !== 410) {
              throw new GoogleHttpError(502, 'Google did not answer. Try again.')
            }
            await deps.links.delete(userId, change.planId)
          }
          return { synced: true, googleEventId: null }
        }
        const e = change.event
        const body = {
          summary: e.title,
          ...(e.location ? { location: e.location } : {}),
          description: 'Planned in SideQuest.',
          start: { dateTime: `${e.date}T${e.start}:00`, timeZone: CAMPUS_TIME_ZONE },
          end: { dateTime: `${e.date}T${e.end}:00`, timeZone: CAMPUS_TIME_ZONE },
          extendedProperties: { private: { sidequestPlanId: change.planId } },
        }
        let response = existing
          ? await google(token, 'PATCH', `/calendars/primary/events/${encodeURIComponent(existing)}`, body)
          : await google(token, 'POST', '/calendars/primary/events', body)
        if (existing && (response.status === 404 || response.status === 410)) {
          if (!await active(userId, sessionToken)) throw new GoogleHttpError(401, 'Sign in to SideQuest first.', 'signed_out')
          response = await google(token, 'POST', '/calendars/primary/events', body) // deleted in Google: add it again
        }
        if (!response.ok) throw new GoogleHttpError(502, 'Google did not answer. Try again.')
        const id = String((await response.json() as { id?: unknown }).id ?? '')
        if (!id) throw new GoogleHttpError(502, 'Google did not answer. Try again.')
        await deps.links.put(userId, change.planId, id)
        return { synced: true, googleEventId: id }
      })
    },

    /** Revokes Google's access, then deletes tokens, plan links and imported busy time. */
    async disconnect(userId: string, sessionToken: string): Promise<{ revocationConfirmed: boolean | null }> {
      invalidatePending(userId)
      return serial(userId, async () => {
        invalidatePending(userId)
        const cfg = need()
        const connection = await deps.connections.get(userId)
        let revocationConfirmed: boolean | null = null
        if (connection) {
          revocationConfirmed = false
          const token = connection.sealedRefresh ?? connection.sealedAccess
          try {
            const revoked = await http(REVOKE, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({ token: unseal(cfg.sealKey, token) }).toString(),
            })
            revocationConfirmed = revoked.ok
          } catch { /* Delete our copy even if Google is unreachable, but report uncertainty. */ }
        }
        await deps.connections.delete(userId)
        await deps.links.deleteAll(userId)
        if (deps.busy) await deps.busy.removeAll(sessionToken)
        return { revocationConfirmed }
      })
    },
  }
}

export type GoogleCalendarService = ReturnType<typeof createGoogleCalendarService>

function planChangeFrom(data: Record<string, unknown>): PlanChange {
  const planId = data.planId
  if (typeof planId !== 'string' || !PLAN_ID.test(planId)) throw new GoogleHttpError(400, 'Invalid plan.')
  if (data.action === 'remove') return { action: 'remove', planId }
  const e = data.event as Record<string, unknown> | undefined
  if (data.action !== 'upsert' || !e || typeof e !== 'object') throw new GoogleHttpError(400, 'Invalid plan.')
  const title = typeof e.title === 'string' ? e.title.trim() : ''
  const location = typeof e.location === 'string' ? e.location.trim() : ''
  if (!title || title.length > 120 || location.length > 200 || !isIsoDate(e.date) ||
    typeof e.start !== 'string' || typeof e.end !== 'string' ||
    !HHMM.test(e.start) || !HHMM.test(e.end) || e.start >= e.end) {
    throw new GoogleHttpError(400, 'Invalid plan.')
  }
  return { action: 'upsert', planId, event: { title, date: e.date, start: e.start, end: e.end, ...(location ? { location } : {}) } }
}

const PICKUP_COOKIE = 'sq_gpick'
const PICKUP_PATH = '/api/google/calendar/guest'
/** The one-time pickup slip: httpOnly, so page scripts never see it, and only sent to the guest routes. */
export function pickupCookie(id: string, secure: boolean, maxAgeSeconds = PICKUP_MS / 1000): string {
  return `${PICKUP_COOKIE}=${id}; Path=${PICKUP_PATH}; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
}
function pickupFrom(req: IncomingMessage): string | null {
  const found = (req.headers.cookie ?? '').split(';').map(part => part.trim().split('='))
    .find(([name]) => name === PICKUP_COOKIE)?.[1]
  return found && /^[A-Za-z0-9_-]{43}$/.test(found) ? found : null
}

/** HTTP routes under /api/google/calendar and /api/google/status. */
export function createGoogleCalendarApi(
  service: GoogleCalendarService,
  identity: SessionIdentity | null,
  clock: () => number = Date.now,
) {
  const limit = createRateLimiter(30, 60_000, clock)
  // Guest reads carry no account, so they share one budget; consent and Google itself also throttle.
  const guestLimit = createRateLimiter(120, 60_000, clock)
  async function who(req: IncomingMessage): Promise<{ userId: string; session: string }> {
    const session = bearer(req)
    const found = session && identity ? await identity.verify(session).catch(() => null) : null
    if (!session || !found) throw new GoogleHttpError(401, 'Sign in to SideQuest first.', 'signed_out')
    return { userId: found.userId, session }
  }

  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    const url = pathOf(req)
    if (!url || !url.pathname.startsWith('/api/google/calendar/')) return false
    const path = url.pathname

    if (path === '/api/google/calendar/callback') {
      // A top-level return from Google: no SideQuest session on this request,
      // so the one-time state carries who started it.
      if (req.method !== 'GET') { sendJson(res, 405, { error: 'Use GET.' }); return true }
      if (!service.enabled) { redirectHome(res, 'google/off'); return true }
      const guest = await service.finishGuest(url.searchParams)
      if (guest) {
        redirectHome(res, guest.hash, guest.pickup ? { 'Set-Cookie': pickupCookie(guest.pickup, service.secureCookies) } : {})
        return true
      }
      redirectHome(res, await service.finish(url.searchParams))
      return true
    }

    try {
      if (!service.enabled) throw new GoogleHttpError(503, 'Google Calendar is not enabled.', NOT_ENABLED)
      if (req.method !== 'POST') throw new GoogleHttpError(405, 'Use POST.')
      requireSameOrigin(req)
      if (path.startsWith(PICKUP_PATH + '/')) {
        // Without an account: a one-time read of one week, never stored.
        guestLimit('guest')
        if (path === PICKUP_PATH + '/connect') {
          const data = await readJson(req)
          sendJson(res, 200, { authorizeUrl: service.beginGuest(String(data.from), String(data.to)) })
        } else if (path === PICKUP_PATH + '/pickup') {
          const id = pickupFrom(req)
          const blocks = id ? service.takePickup(id) : null
          res.setHeader('Set-Cookie', pickupCookie('', service.secureCookies, 0))
          if (!blocks) throw new GoogleHttpError(404, 'Nothing from Google to bring in yet. Allow access in the Google tab first.', 'nothing')
          sendJson(res, 200, { blocks })
        } else throw new GoogleHttpError(404, 'Not found.')
        return true
      }
      const me = await who(req)
      limit(me.userId)
      const data = await readJson(req)
      if (path === '/api/google/calendar/connect') {
        sendJson(res, 200, { authorizeUrl: service.begin(me.userId, data.export === true, me.session) })
      } else if (path === '/api/google/calendar/import') {
        const blocks = await service.importBusy(me.userId, me.session, String(data.from), String(data.to))
        sendJson(res, 200, { blocks })
      } else if (path === '/api/google/calendar/export') {
        if (typeof data.enabled !== 'boolean') throw new GoogleHttpError(400, 'Invalid request.')
        const result = await service.setExport(me.userId, data.enabled, me.session)
        sendJson(res, 200, result.needsConsent
          ? { ...result, authorizeUrl: service.begin(me.userId, true, me.session) }
          : result)
      } else if (path === '/api/google/calendar/plans') {
        sendJson(res, 200, await service.syncPlan(me.userId, planChangeFrom(data), me.session))
      } else if (path === '/api/google/calendar/disconnect') {
        const result = await service.disconnect(me.userId, me.session)
        sendJson(res, 200, { connected: false, ...result })
      } else {
        throw new GoogleHttpError(404, 'Not found.')
      }
    } catch (error) {
      sendError(res, error, 'Google Calendar is unavailable right now.')
    }
    return true
  }
}
