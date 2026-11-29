// Review-only regression tests for PR #109. All provider responses and account
// identities are synthetic; no real Google or Supabase credentials are used.
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { createGoogleApi } from '../server/googleApi'
import { createGoogleCalendarService, memoryConnectionStore, memoryPlanLinkStore,
  SCOPE_FREEBUSY, type CalendarBusyStore } from '../server/googleCalendar'
import { createGoogleRoutesService } from '../server/googleRoutes'
import type { BusyBlock } from '../server/googleTime'
import { freeWindows, presentMarks } from '../src/controller/freeMarks'

const USER = '11111111-1111-4111-8111-111111111111'
const SESSION = 'review-only-session-token-for-tests'
const DATE = '2026-11-24'
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const providerBusy = (start: string, end: string) => json({ calendars: { primary: { busy: [{ start, end }] } } })
const defaultBusy = () => providerBusy('2026-11-24T17:47:00Z', '2026-11-24T17:55:00Z')

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

function fixture(options: {
  busy?: () => Promise<Response> | Response
  revoke?: () => Promise<Response> | Response
  cleanup?: () => void
} = {}) {
  let active = true
  let rows: BusyBlock[] = []
  const identity = { async verify(token: string) { return active && token === SESSION ? { userId: USER } : null } }
  const store: CalendarBusyStore = {
    async replace(_token, _from, _to, blocks) { rows = [...blocks] },
    async removeAll() { options.cleanup?.(); rows = [] },
  }
  const connections = memoryConnectionStore()
  const fetchProvider = async (url: string) => {
    if (url.endsWith('/token')) return json({
      access_token: 'fixture-access', refresh_token: 'fixture-refresh',
      expires_in: 3600, scope: SCOPE_FREEBUSY,
    })
    if (url.endsWith('/freeBusy')) return options.busy ? options.busy() : defaultBusy()
    if (url.endsWith('/revoke')) return options.revoke ? options.revoke() : new Response(null, { status: 200 })
    throw new Error('Unexpected fixture request: ' + url)
  }
  const service = createGoogleCalendarService({
    config: { clientId: 'fixture-id', clientSecret: 'fixture-secret',
      redirectUri: 'https://sidequest.example/api/google/calendar/callback', sealKey: randomBytes(32) },
    identity, connections, links: memoryPlanLinkStore(), busy: store, fetch: fetchProvider,
  })
  const begin = () => new URL(service.begin(USER, false, SESSION)).searchParams.get('state')!
  const finish = (state: string) => service.finish(new URLSearchParams({ state, code: 'fixture-code' }))
  const connect = async () => { expect(await finish(begin())).toBe('google/connected') }
  return { service, store, identity, begin, finish, connect, rows: () => rows,
    revokeSession: () => { active = false } }
}

async function withHttp<T>(f: ReturnType<typeof fixture>, run: (base: string) => Promise<T>) {
  const api = createGoogleApi(f.service, createGoogleRoutesService(null), f.identity)
  const server = createServer((req, res) => {
    void api(req, res).then(done => { if (!done) { res.statusCode = 404; res.end() } })
      .catch(() => { if (!res.headersSent) res.statusCode = 500; res.end() })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  try { return await run(base) }
  finally { await new Promise<void>(resolve => server.close(() => resolve())) }
}
const headers = { Authorization: 'Bearer ' + SESSION }
const disconnectHttp = (base: string) => fetch(base + '/api/google/calendar/disconnect', {
  method: 'POST', headers: { ...headers, Origin: base, 'Content-Type': 'application/json' }, body: '{}',
})

describe('PR #109: calendar connection lifecycle', () => {
  it('cannot restore imported rows after an overlapping disconnect', async () => {
    const entered = deferred<void>(), reply = deferred<Response>()
    const f = fixture({ busy: () => { entered.resolve(undefined); return reply.promise } })
    await f.connect()
    const importResult = Promise.allSettled([f.service.importBusy(USER, SESSION, DATE, DATE)])
    await entered.promise
    const disconnect = f.service.disconnect(USER, SESSION)
    // Permit a serialized implementation to wait for the import, but on the old
    // implementation let disconnect finish before returning the provider result.
    try { await Promise.race([disconnect, new Promise<void>(resolve => setImmediate(resolve))]) }
    finally { reply.resolve(defaultBusy()) }
    await Promise.all([disconnect, importResult])
    expect(f.rows()).toEqual([])
    expect((await f.service.status(USER)).connected).toBe(false)
    await f.connect()
    expect((await f.service.status(USER)).connected).toBe(true)
  })

  it('does not let a pending old OAuth callback reconnect after disconnect', async () => {
    const f = fixture()
    await f.connect()
    const oldState = f.begin()
    await f.service.disconnect(USER, SESSION)
    expect(await f.finish(oldState)).not.toBe('google/connected')
    expect((await f.service.status(USER)).connected).toBe(false)
    await f.connect()
  })

  it.each(['HTTP failure', 'network failure'])('reports unconfirmed provider revocation on %s while clearing local data', async kind => {
    const f = fixture({ revoke: () => {
      if (kind === 'network failure') throw new Error('fixture offline')
      return json({ error: 'fixture unavailable' }, 503)
    } })
    await f.connect()
    await f.service.importBusy(USER, SESSION, DATE, DATE)
    await withHttp(f, async base => {
      const response = await disconnectHttp(base)
      const body = await response.json()
      expect(f.rows()).toEqual([])
      expect((await f.service.status(USER)).connected).toBe(false)
      // Proposed wire contract: an explicit revocationConfirmed:false on a
      // successful local disconnect, or a non-2xx response describing failure.
      expect(!response.ok || body.revocationConfirmed === false).toBe(true)
    })
  })

  it('allows retrying imported-row cleanup after a database failure', async () => {
    let fail = true
    const f = fixture({ cleanup: () => { if (fail) throw new Error('fixture database unavailable') } })
    await f.connect()
    await f.service.importBusy(USER, SESSION, DATE, DATE)
    await withHttp(f, async base => {
      expect((await disconnectHttp(base)).ok).toBe(false)
      expect(f.rows()).toHaveLength(1)
      fail = false
      expect((await disconnectHttp(base)).ok).toBe(true)
      expect(f.rows()).toEqual([])
    })
  })

  it('strict status refuses a session revoked immediately after a successful check', async () => {
    const f = fixture()
    await f.connect()
    await withHttp(f, async base => {
      const url = base + '/api/google/status?session=required'
      expect((await fetch(url, { headers })).status).toBe(200)
      f.revokeSession()
      expect((await fetch(url, { headers })).status).toBe(401)
    })
  })
})

describe('PR #109: exact-minute scheduling', () => {
  it.each([
    [46, '09:46', '09:47'],
    [47, '09:55', '23:59'],
    [48, '09:55', '23:59'],
    [55, '09:55', '23:59'],
  ])('Now at 09:%i selects the current or next actual free span', (minute, start, end) => {
    const input = {
      events: [], plannedIds: [], marks: {}, when: 'now' as const,
      now: new Date(Date.UTC(2026, 10, 24, 17, minute)),
      importedBusyWindows: [{ date: DATE, start: '09:47', end: '09:55' }],
    }
    expect(freeWindows(input)).toEqual([{ date: DATE, start, end }])
    if (minute === 47 || minute === 48) expect(presentMarks(input).whenNote).toMatch(/Busy now/)
  })

  it('does not silently erase a valid interval spanning the autumn clock change', async () => {
    const date = '2026-11-01'
    const old = [{ date, start: '09:00', end: '10:00' }]
    const f = fixture({ busy: () => providerBusy('2026-11-01T08:50:00Z', '2026-11-01T09:10:00Z') })
    await f.connect()
    await f.store.replace(SESSION, date, date, old)
    // The existing schema cannot represent which repeated hour is intended.
    // Either preserve prior data and reject, or conservatively cover both
    // affected local clock ranges. Do not accept and silently drop them.
    const result = await Promise.allSettled([f.service.importBusy(USER, SESSION, date, date)])
    if (result[0].status === 'rejected') {
      expect(f.rows()).toEqual(old)
    } else {
      const covers = (minute: string) => f.rows().some(b => b.date === date && b.start <= minute && minute < b.end)
      expect(covers('01:05')).toBe(true)
      expect(covers('01:55')).toBe(true)
    }
  })
})
