import { describe, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { createSupabaseEventTable } from '../src/model/supabaseEventTable'
import type { NewEventRow } from '../src/model/eventCatalog'

const row: NewEventRow = {
  title: 'Workshop', host_name: 'Club', description: 'Bring a notebook.',
  location: 'Library', event_date: '2030-11-14', start_time: '12:00', end_time: '13:00',
}
const id = '22222222-2222-4222-8222-222222222222'
const missing = { access: false, tags: false, attend: false }
const present = { access: true, tags: true, attend: true }
const unknown = { access: 'unknown', tags: 'unknown', attend: 'unknown' }
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

function fixture() {
  let schema = { ...missing }
  let baseFailure = false
  let writeFailure = false
  const reads: string[] = []
  const writes: NewEventRow[] = []
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const request = new Request(input, init)
    const columns = new URL(request.url).searchParams.get('select') ?? ''
    if (request.method === 'POST') {
      const body = await request.json() as NewEventRow
      writes.push(body)
      if (writeFailure) return response({ code: '42703', message: 'column events.attend does not exist' }, 400)
      return response({ ...body, id }, 201)
    }
    reads.push(columns)
    if (!schema.access && columns.includes('organizer')) return response({ code: '42703', message: 'column events.organizer does not exist' }, 400)
    if (!schema.tags && columns.includes('tags')) return response({ code: '42703', message: 'column events.tags does not exist' }, 400)
    if (!schema.attend && columns.includes('attend')) return response({ code: 'PGRST204', message: "Could not find the 'attend' column of 'events' in the schema cache" }, 400)
    if (baseFailure) return response({ code: '42501', message: 'base read denied' }, 403)
    return response([])
  })
  const warn = vi.fn()
  const table = createSupabaseEventTable(createClient('https://sidequest-http.test', 'sb_publishable_fixture', {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: fetcher },
  }), warn)
  return { table, reads, writes, warn, setSchema: (value: typeof schema) => { schema = value },
    failBase: (value: boolean) => { baseFailure = value }, failWrite: () => { writeFailure = true } }
}

describe('event schema probe recovery and write integrity', () => {
  it('reports all unknown when the final base-table read fails and never inserts', async () => {
    const f = fixture()
    f.failBase(true)
    expect(await f.table.checkSchema()).toEqual(unknown)
    expect(f.reads).toHaveLength(4)
    await expect(f.table.insert(row)).rejects.toThrow('verify the event database schema')
    expect(f.writes).toEqual([])
    f.failBase(false)
    expect(await f.table.checkSchema()).toEqual(missing)
    expect(await f.table.insert(row)).toEqual({ ...row, id })
  })

  it('does not reuse a successful negative report after a failed probe', async () => {
    const f = fixture()
    expect(await f.table.checkSchema()).toEqual(missing)
    f.failBase(true)
    expect(await f.table.checkSchema()).toEqual(unknown)
    await expect(f.table.insert(row)).rejects.toThrow()
    expect(f.writes).toHaveLength(0)
  })

  it('recovers on the same adapter after approved columns become available', async () => {
    const f = fixture()
    const extended: NewEventRow = { ...row, attend: 'dropin', tags: ['free-food'], tags_by: 'host',
      organizer: 'Ana', contact: 'ana@scu.edu', accessibility: 'Contact Ana', host_kind: 'student-org' }
    expect(await f.table.checkSchema()).toEqual(missing)
    await expect(f.table.insert(extended)).rejects.toThrow()
    expect(f.writes).toEqual([])
    f.setSchema(present)
    expect(await f.table.insert(extended)).toEqual({ ...extended, id })
    expect(await f.table.checkSchema()).toEqual(present)
    expect(f.writes).toEqual([extended])
  })

  it.each([
    { attend: 'dropin' }, { tags: ['free-food'], tags_by: 'host' },
    { organizer: 'Ana' }, { contact: 'ana@scu.edu' }, { accessibility: 'Contact Ana' }, { host_kind: 'department' },
  ])('rejects supplied optional fields without reducing the payload: %j', async extra => {
    const f = fixture()
    await expect(f.table.insert({ ...row, ...extra })).rejects.toThrow()
    expect(f.writes).toEqual([])
  })

  it('shares concurrent probes and preserves both compatible writes', async () => {
    const f = fixture()
    const [report, first, second] = await Promise.all([
      f.table.checkSchema(), f.table.insert(row), f.table.insert({ ...row, title: 'Second' }),
    ])
    expect(report).toEqual(missing)
    expect(f.reads).toHaveLength(4)
    expect(first.title).toBe('Workshop')
    expect(second.title).toBe('Second')
    expect(f.writes).toHaveLength(2)
  })

  it('does not retry a rejected write even when the error names an optional column', async () => {
    const f = fixture()
    f.setSchema(present)
    f.failWrite()
    const extended = { ...row, attend: 'dropin' }
    await expect(f.table.insert(extended)).rejects.toMatchObject({ code: '42703' })
    expect(f.writes).toEqual([extended])
  })

  it('refreshes the negative read projection after the bounded cache expires', async () => {
    const f = fixture()
    const now = vi.spyOn(Date, 'now')
    try {
      now.mockReturnValue(1000)
      expect(await f.table.checkSchema()).toEqual(missing)
      f.setSchema(present)
      await f.table.selectFromDate(row.event_date)
      expect(f.reads.at(-1)).not.toContain('attend')
      now.mockReturnValue(61_000)
      await f.table.selectFromDate(row.event_date)
      expect(f.reads.at(-1)).toContain('attend')
    } finally { now.mockRestore() }
  })
})
