// Legacy optional metadata is preserved without enforcing the retired posting policy.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import { createClient } from '@supabase/supabase-js'
import {
  ACCESS_LIMITS, accessStatement, catalogPostingErrors, createEventCatalog, fromEventRow, isCatalogEvent, toEventRow,
  type EventDraft, type EventRow,
} from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { createSupabaseEventTable, isMissingAccessColumn } from '../src/model/supabaseEventTable'
import { createCatalogApi } from '../server/api'
import { campusDateFromToday } from './fixtures/campusDates'
import { presentBrowseDetail } from '../src/controller/screenModels'

const NOW = new Date('2030-11-07T17:00:00Z')
const clock = () => NOW
const STATEMENT = 'In compliance with the ADA/504, please direct your accommodation requests to Ana Ruiz at ana@scu.edu.'
const draft = (extra: Partial<EventDraft> = {}): EventDraft => ({
  title: 'Photo Walk', hostName: 'Art Club', description: 'Bring a camera.', location: 'Library',
  date: '2030-11-14', start: '14:30', end: '15:30', organizer: 'Ana Ruiz', contact: 'ana@scu.edu', spaceConfirmed: true, ...extra,
})

describe('posting without the retired policy', () => {
  it('accepts student organization and department posts without contact or room confirmation', async () => {
    const catalog = createEventCatalog(createInMemoryEventTable(), clock)
    for (const hostKind of ['student-org', 'department', undefined] as const) {
      const bare = draft({ organizer: undefined, contact: undefined, hostKind, spaceConfirmed: false })
      expect(catalogPostingErrors(bare, NOW)).toEqual({})
      const event = await catalog.create(bare)
      expect(event).not.toHaveProperty('accessibility')
      expect(event).not.toHaveProperty('spaceConfirmed')
    }
  })
  it('still validates supplied legacy metadata', () => {
    expect(catalogPostingErrors(draft({ contact: 'not an email' }), NOW).contact).toMatch(/email address or a phone number/)
    expect(catalogPostingErrors(draft({ organizer: 'A'.repeat(ACCESS_LIMITS.organizer + 1) }), NOW).organizer).toMatch(/60 characters or fewer/)
    expect(accessStatement(' Ana Ruiz ', ' ana@scu.edu ')).toBe(STATEMENT)
    expect(toEventRow(draft()).accessibility).toBe(STATEMENT)
  })
})

describe('events posted before the rule', () => {
  const old: EventRow = { id: '11111111-1111-4111-8111-111111111111', title: 'Old post', host_name: 'Club', description: 'x', location: 'Library', event_date: '2030-11-14', start_time: '14:30:00', end_time: '15:30:00' }
  it('still load, list and open, with no empty fields made up', async () => {
    const nulls = fromEventRow({ ...old, organizer: null, contact: null, accessibility: null })
    expect(nulls).not.toHaveProperty('contact')
    expect(nulls).not.toHaveProperty('accessibility')
    const event = fromEventRow(old)
    expect(isCatalogEvent(event)).toBe(true)
    const rows = new Map([[old.id, old]])
    expect(await createEventCatalog(createInMemoryEventTable(rows), clock).listUpcoming()).toEqual([event])
    const card = presentBrowseDetail(event, [], NOW)
    expect([card.organizer, card.contact, card.accessibility]).toEqual([null, null, null])
    expect(presentBrowseDetail({ ...event, organizer: 'Ana Ruiz', contact: 'ana@scu.edu', accessibility: STATEMENT }, [], NOW))
      .toMatchObject({ organizer: 'Ana Ruiz', contact: 'ana@scu.edu', accessibility: STATEMENT })
  })
})

describe('server POST /api/events', () => {
  const servers: Server[] = []
  afterEach(async () => { await Promise.all(servers.splice(0).map(s => new Promise<void>(r => s.close(() => r())))) })
  async function setup() {
    const rows = new Map<string, EventRow>()
    const api = createCatalogApi(createEventCatalog(createInMemoryEventTable(rows)))
    const server = createServer((req, res) => { void api(req, res).then(done => { if (!done) { res.writeHead(404); res.end() } }) })
    servers.push(server)
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
    const address = server.address(); if (!address || typeof address === 'string') throw Error('No address')
    const post = (value: unknown) => fetch(`http://127.0.0.1:${address.port}/api/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
    return { rows, post }
  }
  const live = (extra: Partial<EventDraft> = {}) => draft({ date: campusDateFromToday(30), ...extra })
  it('accepts a complete post and stores the statement it builds', async () => {
    const { rows, post } = await setup()
    const response = await post(live())
    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ organizer: 'Ana Ruiz', contact: 'ana@scu.edu', accessibility: STATEMENT })
    expect([...rows.values()][0]).toMatchObject({ accessibility: STATEMENT })
  })
  it('accepts a plain post with no policy fields', async () => {
    const { rows, post } = await setup()
    const { organizer: _o, contact: _c, spaceConfirmed: _s, ...bare } = live()
    const response = await post(bare)
    expect(response.status).toBe(201)
    expect([...rows.values()][0]).not.toHaveProperty('accessibility')
    expect([...rows.values()][0]).not.toHaveProperty('host_kind')
  })
  it('never takes the statement or wrong types from a client', async () => {
    const { rows, post } = await setup()
    expect((await post({ ...live(), accessibility: 'Email Ana.' })).status).toBe(400)
    expect((await post({ ...live(), contact: 42 })).status).toBe(400)
    expect((await post({ ...live(), spaceConfirmed: 'yes' })).status).toBe(400)
    expect(rows.size).toBe(0)
  })
})

describe('live table without the new columns yet', () => {
  const ID = '22222222-2222-4222-8222-222222222222'
  const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
  it('recognises only the missing-column errors', () => {
    expect(isMissingAccessColumn({ code: 'PGRST204', message: "Could not find the 'organizer' column of 'events' in the schema cache" })).toBe(true)
    expect(isMissingAccessColumn({ code: '42703', message: 'column events.contact does not exist' })).toBe(true)
    expect(isMissingAccessColumn({ code: '42501', message: 'permission denied for contact' })).toBe(false)
    expect(isMissingAccessColumn({ code: '42703', message: 'column events.colour does not exist' })).toBe(false)
  })
  it('keeps posting and reading with the original columns, warning once', async () => {
    const bodies: Record<string, unknown>[] = [], selects: string[] = []
    const stored: EventRow[] = []
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const request = new Request(input, init)
      const url = new URL(request.url)
      const select = url.searchParams.get('select') ?? ''
      selects.push(select)
      // A table with neither the posting-policy nor the tags columns.
      if (/organizer|contact|accessibility/.test(select)) return response({ code: '42703', message: 'column events.organizer does not exist', details: null, hint: null }, 400)
      if (/tags/.test(select)) return response({ code: '42703', message: 'column events.tags does not exist', details: null, hint: null }, 400)
      if (request.method === 'POST') {
        const body = await request.json() as Record<string, unknown>
        bodies.push(body)
        stored.push({ ...(body as Omit<EventRow, 'id'>), id: ID, start_time: '14:30:00', end_time: '15:30:00' })
        return response(stored[stored.length - 1], 201)
      }
      return response(url.searchParams.has('id') ? stored[0] ?? null : stored)
    })
    const warn = vi.fn()
    const table = createSupabaseEventTable(createClient('https://sidequest-http.test', 'sb_publishable_fixture', {
      auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: fetcher },
    }), warn)
    const catalog = createEventCatalog(table, clock)
    await expect(catalog.create(draft())).rejects.toMatchObject({ kind: 'unavailable' })
    expect(bodies).toHaveLength(0)
    const created = await catalog.create(draft({ organizer: undefined, contact: undefined }))
    expect(created.id).toBe(ID)
    expect(created).not.toHaveProperty('contact')
    for (const key of ['organizer', 'contact', 'accessibility', 'host_kind', 'spaceConfirmed']) expect(bodies.at(-1)).not.toHaveProperty(key)
    expect(await catalog.listUpcoming()).toHaveLength(1)
    expect(await catalog.getById(ID)).toMatchObject({ id: ID, title: 'Photo Walk' })
    // After the first miss, every request uses the original columns only.
    expect(selects.slice(-2).every(s => !/organizer|contact|accessibility/.test(s))).toBe(true)
    const accessWarnings = warn.mock.calls.filter(([m]) => /20261125010000_event_access_contact/.test(m))
    expect(accessWarnings).toHaveLength(1)
  })
  it('uses the columns once the migration is applied', async () => {
    const selects: string[] = []
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const request = new Request(input, init)
      selects.push(new URL(request.url).searchParams.get('select') ?? '')
      if (request.method === 'GET') return response([])
      const body = await request.json() as Omit<EventRow, 'id'>
      return response({ ...body, id: ID, start_time: '14:30:00', end_time: '15:30:00' }, 201)
    })
    const warn = vi.fn()
    const catalog = createEventCatalog(createSupabaseEventTable(createClient('https://sidequest-http.test', 'sb_publishable_fixture', {
      auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: fetcher },
    }), warn), clock)
    expect(await catalog.create(draft())).toMatchObject({ organizer: 'Ana Ruiz', contact: 'ana@scu.edu', accessibility: STATEMENT })
    expect(selects[0]).toMatch(/organizer,contact,accessibility,host_kind/)
    expect(warn.mock.calls.filter(([m]) => /event_access_contact/.test(m))).toHaveLength(0)
  })
})
