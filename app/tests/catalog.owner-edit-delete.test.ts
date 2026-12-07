import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import { createCatalogApi } from '../server/api'
import { createEventCatalog, NOT_OWNED_ERROR, toSqlTime, type EventRow, type EventTable } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { createHttpEventCatalog } from '../src/model/httpEventCatalog'
import { createSupabaseEventCatalogFromEnv } from '../src/model/supabaseEventTable'
import { deleteEvent, editEvent, postEvent } from '../src/controller/postEvent'
import { canChangeEvent, captureOwnershipChange, ownsEvent, refreshOwnedEvents, setOwnedEvents } from '../src/controller/ownEvents'
import { scuCalendarId } from '../src/model/scuCalendarId'
import { campusDateFromToday } from './fixtures/campusDates'

const OWNER = 'owner-token-fixture-not-a-secret'
const OTHER = 'other-token-fixture-not-a-secret'
const users: Record<string, string> = { [OWNER]: 'owner-account', [OTHER]: 'other-account' }
const draft = { title: 'Watercolor studio', hostName: 'Art club', description: 'Paint with us', location: 'Dowd 104', date: campusDateFromToday(3), start: '15:00', end: '16:30' }

/** An in-memory stand-in for Postgres row security: the table only lets `actor` change rows `actor` posted. */
function ownedTable(rows: Map<string, EventRow>, owners: Map<string, string>, actor: string | null): EventTable {
  const base = createInMemoryEventTable(rows)
  return {
    insert: async row => { const stored = await base.insert(row); if (actor) owners.set(stored.id, actor); return stored },
    selectFromDate: base.selectFromDate,
    selectById: base.selectById,
    async updateOwned(id, changes) {
      const row = rows.get(id)
      if (!row || !actor || owners.get(id) !== actor) return null
      const stored = { ...row, ...changes, start_time: toSqlTime(changes.start_time), end_time: toSqlTime(changes.end_time) }
      rows.set(id, stored)
      return { ...stored }
    },
    async deleteOwned(id) {
      if (!rows.has(id) || !actor || owners.get(id) !== actor) return false
      rows.delete(id); owners.delete(id)
      return true
    },
    async selectOwnedIds() { return actor ? [...owners].filter(([, who]) => who === actor).map(([id]) => id) : [] },
  }
}

const servers: Server[] = []
afterEach(async () => {
  setOwnedEvents([])
  await Promise.all(servers.splice(0).map(s => new Promise<void>(resolve => s.close(() => resolve()))))
})

async function setup(posting = true) {
  const rows = new Map<string, EventRow>(), owners = new Map<string, string>()
  const publicCatalog = createEventCatalog(ownedTable(rows, owners, null))
  const publish = vi.fn()
  const gateway = {
    userFor: vi.fn(async (token: string) => users[token] ?? null),
    catalogFor: vi.fn((token: string) => createEventCatalog(ownedTable(rows, owners, users[token] ?? null))),
  }
  const api = createCatalogApi(publicCatalog, Date.now, { publish }, posting ? { gateway } : undefined)
  const server = createServer((req, res) => { void api(req, res) })
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('No server address')
  const origin = `http://127.0.0.1:${address.port}`
  const fetcher: typeof fetch = (input, init) => fetch(origin + String(input), init)
  const auth = (token?: string): Record<string, string> => token ? { Authorization: `Bearer ${token}` } : {}
  const send = (method: string, id: string, token?: string, body: unknown = draft) => fetcher(`/api/events?id=${encodeURIComponent(id)}`, {
    method, headers: { 'Content-Type': 'application/json', ...auth(token) }, ...(method === 'PATCH' ? { body: JSON.stringify(body) } : {}),
  })
  const post = async (token: string) => (await (await fetcher('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth(token) }, body: JSON.stringify(draft) })).json()) as { id: string }
  const mine = (token?: string) => fetcher('/api/events/mine', { headers: auth(token) })
  return { rows, owners, fetcher, send, post, mine, publish, gateway }
}

describe('owner edit and delete API', () => {
  it('lists only the signed-in account’s own events', async () => {
    const s = await setup()
    const { id } = await s.post(OWNER)
    expect(await (await s.mine(OWNER)).json()).toEqual({ ids: [id] })
    expect(await (await s.mine(OTHER)).json()).toEqual({ ids: [] })
    expect((await s.mine()).status).toBe(401)
    expect((await s.mine('not-a-real-session-token')).status).toBe(401)
  })

  it('lets the owner edit, and refuses another account, a signed-out student, an SCU listing and a rule-breaking edit', async () => {
    const s = await setup()
    const { id } = await s.post(OWNER)
    const edited = await s.send('PATCH', id, OWNER, { ...draft, title: 'Watercolor open studio' })
    expect(edited.status).toBe(200)
    expect((await edited.json()).title).toBe('Watercolor open studio')
    expect(s.publish).toHaveBeenLastCalledWith(id)

    const other = await s.send('PATCH', id, OTHER, { ...draft, title: 'Hijacked' })
    expect(other.status).toBe(403)
    expect((await other.json()).error).toBe(NOT_OWNED_ERROR)
    expect((await s.send('PATCH', id, undefined, { ...draft, title: 'Anonymous' })).status).toBe(401)
    expect((await s.send('PATCH', scuCalendarId(12345), OWNER)).status).toBe(403)
    expect((await s.send('PATCH', id, OWNER, { ...draft, date: campusDateFromToday(-1) })).status).toBe(400)
    expect(s.rows.get(id)?.title).toBe('Watercolor open studio')
  })

  it('lets only the owner delete, tells other open browsers, and a second delete is refused', async () => {
    const s = await setup()
    const { id } = await s.post(OWNER)
    expect((await s.send('DELETE', id, OTHER)).status).toBe(403)
    expect((await s.send('DELETE', id)).status).toBe(401)
    expect(s.rows.has(id)).toBe(true)
    s.publish.mockClear()

    const removed = await s.send('DELETE', id, OWNER)
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ deleted: id })
    expect(s.rows.has(id)).toBe(false)
    expect(s.publish).toHaveBeenCalledWith(id)
    expect((await s.send('DELETE', id, OWNER)).status).toBe(403)
    expect(await (await s.fetcher('/api/events')).json()).toEqual([])
  })

  it('never deletes on a server without verified posting', async () => {
    const s = await setup(false)
    const created = await (await s.fetcher('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) })).json() as { id: string }
    expect((await s.send('DELETE', created.id, OWNER)).status).toBe(405)
    expect((await s.mine(OWNER)).status).toBe(404)
    expect(s.rows.size).toBe(1)
  })
})

describe('browser side of owner edit and delete', () => {
  it('sends the current session with edit, delete and the own-events list, and never without one', async () => {
    const s = await setup()
    let session: string | null = OWNER
    const seen: (string | null)[] = []
    const fetcher: typeof fetch = (input, init) => { seen.push(new Headers(init?.headers).get('authorization')); return s.fetcher(input, init) }
    const catalog = createHttpEventCatalog(fetcher, async () => session)

    const posted = await postEvent(catalog, draft)
    if (posted.status !== 'posted') throw Error(posted.status)
    const id = posted.event.id
    expect(ownsEvent(id)).toBe(true)
    expect(canChangeEvent(id)).toBe(true)

    expect(await editEvent(catalog, id, { ...draft, title: 'Watercolor open studio' })).toMatchObject({ status: 'saved', event: { title: 'Watercolor open studio' } })
    setOwnedEvents([])
    await refreshOwnedEvents(catalog, true)
    expect(ownsEvent(id)).toBe(true)

    session = null
    expect(await deleteEvent(catalog, id)).toEqual({ status: 'failed', error: 'Sign in with your SCU account to delete your event.' })
    expect(s.rows.has(id)).toBe(true)
    session = OWNER
    expect(await deleteEvent(catalog, id)).toEqual({ status: 'deleted' })
    expect(ownsEvent(id)).toBe(false)
    expect(s.rows.has(id)).toBe(false)
    expect(seen.filter(Boolean).every(value => value === `Bearer ${OWNER}`)).toBe(true)
  })

  it('shows a failed delete as failed and keeps Edit for the event', async () => {
    const s = await setup()
    const { id } = await s.post(OWNER)
    setOwnedEvents([id])
    const asOther = createHttpEventCatalog(s.fetcher, async () => OTHER)
    expect(await deleteEvent(asOther, id)).toEqual({ status: 'failed', error: NOT_OWNED_ERROR })
    expect(ownsEvent(id)).toBe(true)
    expect(s.rows.has(id)).toBe(true)
  })

  it('a catalog without owner support never offers delete', async () => {
    const local = createEventCatalog(createInMemoryEventTable())
    expect(await deleteEvent(local, '11111111-1111-4111-8111-111111111111')).toEqual({ status: 'failed', error: 'Deleting needs a signed-in SCU account. Your event is unchanged.' })
    await refreshOwnedEvents(local, true)
    expect(ownsEvent('11111111-1111-4111-8111-111111111111')).toBe(false)
  })
})

describe('ownership across asynchronous account transitions', () => {
  const A = '11111111-1111-4111-8111-111111111111'
  const B = '22222222-2222-4222-8222-222222222222'
  const base = () => createEventCatalog(createInMemoryEventTable())
  function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>(done => { resolve = done })
    return { promise, resolve }
  }

  it('does not restore the old account’s permissions after sign-out', async () => {
    const old = deferred<string[]>()
    const a = { ...base(), ownIds: () => old.promise }
    const read = refreshOwnedEvents(a, true)
    await refreshOwnedEvents(a, false)
    old.resolve([A])
    await read
    expect(ownsEvent(A)).toBe(false)
  })

  it('clears previous ownership immediately and ignores late results during an account switch', async () => {
    const a = { ...base(), ownIds: async () => [A] }
    await refreshOwnedEvents(a, true)
    expect(ownsEvent(A)).toBe(true)
    const old = deferred<string[]>()
    a.ownIds = () => old.promise
    const read = refreshOwnedEvents(a, true)
    const b = { ...base(), ownIds: async () => { throw new Error('offline') } }
    const switchRead = refreshOwnedEvents(b, true)
    expect(ownsEvent(A)).toBe(false)
    await switchRead
    old.resolve([A])
    await read
    expect(ownsEvent(A)).toBe(false)
  })

  it('keeps a newer post or deletion when an earlier owned-ID read finishes', async () => {
    const gate = deferred<string[]>()
    const catalog = { ...base(), ownIds: () => gate.promise }
    const read = refreshOwnedEvents(catalog, true)
    const change = captureOwnershipChange(catalog)
    change(A, true)
    change(B, false)
    gate.resolve([B])
    await read
    expect(ownsEvent(A)).toBe(true)
    expect(ownsEvent(B)).toBe(false)
  })

  it('does not apply a post or deletion callback captured from another account', async () => {
    const a = { ...base(), ownIds: async () => [A] }
    await refreshOwnedEvents(a, true)
    const change = captureOwnershipChange(a)
    const b = { ...base(), ownIds: async () => [B] }
    await refreshOwnedEvents(b, true)
    change(A, true)
    change(B, false)
    expect(ownsEvent(A)).toBe(false)
    expect(ownsEvent(B)).toBe(true)
  })

  it('reports an uncertain delete without claiming the event still exists', async () => {
    const catalog = createHttpEventCatalog(async () => { throw new Error('connection lost') }, async () => OWNER)
    const result = await deleteEvent(catalog, A)
    expect(result).toEqual({ status: 'failed', error: 'Could not confirm the delete. Check Discover before trying again.' })
  })
})

describe('Supabase adapter for owner edit and delete', () => {
  it('uses the student’s own token for update, delete and the owned-id function, and reads a 0-row result as “not yours”', async () => {
    const id = '11111111-1111-4111-8111-111111111111'
    const seen: { method: string; path: string; auth: string | null; prefer: string | null }[] = []
    let ownsRow = true
    const fetchImpl: typeof fetch = async (input, init) => {
      const req = new Request(input, init)
      const url = new URL(req.url)
      seen.push({ method: req.method, path: url.pathname, auth: req.headers.get('authorization'), prefer: req.headers.get('prefer') })
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
      if (url.pathname.endsWith('/rpc/sidequest_my_event_ids')) return json([id])
      if (req.method === 'DELETE') return json(ownsRow ? [{ id }] : [])
      if (req.method === 'PATCH') {
        const body = await req.json() as Record<string, unknown>
        return json(ownsRow ? { ...body, id, start_time: '15:00:00', end_time: '16:30:00' } : null)
      }
      // Schema probe reads.
      return json([])
    }
    const env = { SUPABASE_URL: 'https://owner.example.test', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture_not_real' }
    const catalog = createSupabaseEventCatalogFromEnv(env, { accessToken: OWNER, fetchImpl })!
    expect(await catalog.ownIds!()).toEqual([id])
    expect((await catalog.updateOwn!(id, draft)).id).toBe(id)
    await catalog.deleteOwn!(id)
    ownsRow = false
    await expect(catalog.deleteOwn!(id)).rejects.toThrow(NOT_OWNED_ERROR)
    await expect(catalog.updateOwn!(id, draft)).rejects.toThrow(NOT_OWNED_ERROR)
    const writes = seen.filter(call => call.method !== 'GET' && call.method !== 'HEAD')
    expect(writes.map(call => call.method)).toEqual(['POST', 'PATCH', 'DELETE', 'DELETE', 'PATCH'])
    expect(writes.every(call => call.auth === `Bearer ${OWNER}`)).toBe(true)
    expect(writes.filter(call => call.method === 'DELETE').every(call => call.path === '/rest/v1/events')).toBe(true)
  })
})
