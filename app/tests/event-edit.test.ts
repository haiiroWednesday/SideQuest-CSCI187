// Editing your own event (Nov 29): the browser that posts gets an edit key; only that key can change the event.
import { afterEach, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import { createCatalogApi, EDIT_KEY_HEADER } from '../server/api'
import {
  createEventCatalog, EDITING_OFF_ERROR, NOT_YOUR_EVENT_ERROR, hashEditKey, isEditKey, type EventDraft, type EventTable,
} from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { createBrowserEventTable, LOCAL_CATALOG_KEY, LOCAL_EDIT_HASHES_KEY } from '../src/model/browserEventTable'
import { createHttpEventCatalog } from '../src/model/httpEventCatalog'
import { createSupabaseEventTable, EDIT_FUNCTIONS_MISSING } from '../src/model/supabaseEventTable'
import { draftFromEvent } from '../src/controller/postEvent'
import { campusDateFromToday } from './fixtures/campusDates'

const draft: EventDraft = { title: 'Sketch walk', hostName: 'Art Club', description: 'Bring a pencil', location: 'Mission Gardens', date: campusDateFromToday(5), start: '19:00', end: '20:30', tags: ['free-food'] }

function memoryStorage() {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v) }, map }
}

describe('catalog editing with an edit key', () => {
  it('a post returns a key; the key changes the same event, and only what was sent', async () => {
    const table = createInMemoryEventTable()
    const catalog = createEventCatalog(table)
    const posted = await catalog.createWithEditKey!(draft)
    expect(isEditKey(posted.editKey)).toBe(true)
    // Only the hash is stored, never the key.
    expect(table.keys.get(posted.id)).toBe(await hashEditKey(posted.editKey!))
    expect(JSON.stringify([...table.rows.values()])).not.toContain(posted.editKey)
    const saved = await catalog.update!(posted.id, { ...draft, title: 'Moonlight sketch walk', location: 'Benson Center' }, posted.editKey!)
    expect(saved).toMatchObject({ id: posted.id, title: 'Moonlight sketch walk', location: 'Benson Center', hostName: 'Art Club', tags: ['free-food'] })
    expect(table.rows.size).toBe(1)
    expect(await catalog.getById(posted.id)).toEqual(saved)
  })

  it('plain create() is unchanged: no key, and the event reads back equal', async () => {
    const catalog = createEventCatalog(createInMemoryEventTable())
    const created = await catalog.create(draft)
    expect(created).not.toHaveProperty('editKey')
    expect(await catalog.getById(created.id)).toEqual(created)
  })

  it('a cleared tag and a switch back to a set time are saved, not kept', async () => {
    const catalog = createEventCatalog(createInMemoryEventTable())
    const posted = await catalog.createWithEditKey!({ ...draft, attend: 'dropin' })
    const saved = await catalog.update!(posted.id, { ...draft, tags: [], attend: 'set' }, posted.editKey!)
    expect(saved.tags).toBeUndefined()
    expect(saved.attend).toBeUndefined()
  })

  it('refuses a wrong key, another event, and a malformed key, and changes nothing', async () => {
    const table = createInMemoryEventTable()
    const catalog = createEventCatalog(table)
    const mine = await catalog.createWithEditKey!(draft)
    const theirs = await catalog.createWithEditKey!({ ...draft, title: 'Their event' })
    await expect(catalog.update!(theirs.id, { ...draft, title: 'Taken' }, mine.editKey!)).rejects.toMatchObject({ kind: 'invalid', message: NOT_YOUR_EVENT_ERROR })
    await expect(catalog.update!(mine.id, { ...draft, title: 'Taken' }, 'f'.repeat(64))).rejects.toMatchObject({ message: NOT_YOUR_EVENT_ERROR })
    await expect(catalog.update!(mine.id, { ...draft, title: 'Taken' }, 'short')).rejects.toMatchObject({ message: NOT_YOUR_EVENT_ERROR })
    expect([...table.rows.values()].map(row => row.title).sort()).toEqual(['Sketch walk', 'Their event'])
  })

  it('posting rules apply to edits: no past date, no end before start', async () => {
    const catalog = createEventCatalog(createInMemoryEventTable())
    const posted = await catalog.createWithEditKey!(draft)
    await expect(catalog.update!(posted.id, { ...draft, date: '2000-01-01' }, posted.editKey!)).rejects.toMatchObject({ kind: 'invalid' })
    await expect(catalog.update!(posted.id, { ...draft, end: '18:00' }, posted.editKey!)).rejects.toMatchObject({ kind: 'invalid' })
    expect((await catalog.getById(posted.id))?.end).toBe('20:30')
  })

  it('a table without editing posts without a key and says editing is not available', async () => {
    const memory = createInMemoryEventTable()
    const plain: EventTable = { insert: r => memory.insert(r), selectFromDate: d => memory.selectFromDate(d), selectById: id => memory.selectById(id) }
    const catalog = createEventCatalog(plain)
    const posted = await catalog.createWithEditKey!(draft)
    expect(posted.editKey).toBeUndefined()
    await expect(catalog.update!(posted.id, draft, 'a'.repeat(64))).rejects.toMatchObject({ kind: 'unavailable', message: EDITING_OFF_ERROR })
  })
})

describe('browser-only catalog', () => {
  it('keeps hashes apart from the events and edits in place', async () => {
    const storage = memoryStorage()
    const catalog = createEventCatalog(createBrowserEventTable(storage))
    const posted = await catalog.createWithEditKey!(draft)
    expect(storage.getItem(LOCAL_CATALOG_KEY)).not.toContain('key_hash')
    expect(JSON.parse(storage.getItem(LOCAL_EDIT_HASHES_KEY)!)).toEqual({ [posted.id]: await hashEditKey(posted.editKey!) })
    await catalog.update!(posted.id, { ...draft, title: 'Changed' }, posted.editKey!)
    expect(JSON.parse(storage.getItem(LOCAL_CATALOG_KEY)!).map((r: { title: string }) => r.title)).toEqual(['Changed'])
    await expect(catalog.update!(posted.id, draft, 'b'.repeat(64))).rejects.toMatchObject({ message: NOT_YOUR_EVENT_ERROR })
  })
})

const servers: Server[] = []
afterEach(async () => { await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve())))) })
async function serve() {
  const table = createInMemoryEventTable()
  const api = createCatalogApi(createEventCatalog(table))
  const server = createServer((req, res) => { void api(req, res).then(handled => { if (!handled) { res.writeHead(404); res.end() } }) })
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address(); if (!address || typeof address === 'string') throw Error('No address')
  const url = `http://127.0.0.1:${address.port}`
  const fetcher: typeof fetch = (input, init) => fetch(url + String(input), init)
  return { table, url, fetcher }
}

describe('over HTTP', () => {
  it('the poster gets the key, a second browser never sees it, and the key travels in a header', async () => {
    const { url, fetcher, table } = await serve()
    const poster = createHttpEventCatalog(fetcher)
    const posted = await poster.createWithEditKey!(draft)
    expect(isEditKey(posted.editKey)).toBe(true)
    const list = await (await fetch(url + '/api/events')).text()
    const one = await (await fetch(url + `/api/events?id=${posted.id}`)).text()
    expect(list).not.toContain(posted.editKey!)
    expect(one).not.toContain(posted.editKey!)
    const saved = await poster.update!(posted.id, { ...draft, title: 'Edited over HTTP' }, posted.editKey!)
    expect(saved.title).toBe('Edited over HTTP')
    expect(table.rows.get(posted.id)?.title).toBe('Edited over HTTP')
  })

  it('a wrong key is refused with 403 and the message the form shows', async () => {
    const { url, fetcher, table } = await serve()
    const posted = await createHttpEventCatalog(fetcher).createWithEditKey!(draft)
    const response = await fetch(url + `/api/events?id=${posted.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', [EDIT_KEY_HEADER]: 'c'.repeat(64) }, body: JSON.stringify({ ...draft, title: 'Taken' }),
    })
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: NOT_YOUR_EVENT_ERROR })
    expect(table.rows.get(posted.id)?.title).toBe('Sketch walk')
  })

  it('refuses edits from another site and unsupported fields', async () => {
    const { url, fetcher } = await serve()
    const posted = await createHttpEventCatalog(fetcher).createWithEditKey!(draft)
    const headers = { 'Content-Type': 'application/json', [EDIT_KEY_HEADER]: posted.editKey! }
    expect((await fetch(url + `/api/events?id=${posted.id}`, { method: 'PATCH', headers: { ...headers, Origin: 'https://other.test' }, body: JSON.stringify(draft) })).status).toBe(403)
    expect((await fetch(url + `/api/events?id=${posted.id}`, { method: 'PATCH', headers, body: JSON.stringify({ ...draft, id: 'someone-else' }) })).status).toBe(400)
  })
})

describe('Supabase table before the proposal is applied', () => {
  it('posts without a key and says editing is off, logging the missing functions once', async () => {
    const warnings: string[] = []
    const missing = { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
    const client = { rpc: async () => missing } as unknown as Parameters<typeof createSupabaseEventTable>[0]
    const table = createSupabaseEventTable(client, message => warnings.push(message))
    expect(await table.claimEditKey!('11111111-1111-4111-8111-111111111111', 'a'.repeat(64))).toBe(false)
    await expect(table.updateWithKey!('11111111-1111-4111-8111-111111111111', 'a'.repeat(64), {} as never)).rejects.toMatchObject({ message: EDITING_OFF_ERROR })
    expect(warnings).toEqual([EDIT_FUNCTIONS_MISSING])
  })
})

describe('the edit form', () => {
  it('starts from the event with only the fields the form owns', () => {
    const start = draftFromEvent({ id: 'x', ...draft, tagsBy: 'host', source: 'scu-calendar', accessibility: 'statement' } as never)
    expect(start).not.toHaveProperty('id')
    expect(start).not.toHaveProperty('tagsBy')
    expect(start).not.toHaveProperty('source')
    expect(start).not.toHaveProperty('accessibility')
    expect(start).toMatchObject({ title: 'Sketch walk', tags: ['free-food'], spaceConfirmed: false })
  })
})
