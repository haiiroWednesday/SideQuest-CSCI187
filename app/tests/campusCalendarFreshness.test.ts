import { describe, expect, it, vi } from 'vitest'
import { createCampusCalendarCatalog, type CampusCalendarSource } from '../server/campusCalendars'
import { createEventCatalog, type CampusEvent } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { campusCalendarId } from '../src/model/campusCalendarId'

const NOW = Date.parse('2026-11-30T08:00:00Z')
const event = (id: string, title: string): CampusEvent => ({
  id: campusCalendarId(id), title, hostName: 'Club', description: 'A public event.',
  location: 'Benson', date: '2026-12-03', start: '14:00', end: '15:00',
})
const a = event('111111111111', 'Art meeting')
const b = event('222222222222', 'Music meeting')

function setup() {
  let at = NOW
  let aRows: CampusEvent[] | Promise<CampusEvent[]> = [a]
  let failA = false
  const sources: CampusCalendarSource[] = [
    { kind: 'custom', id: 'a', name: 'Source A', load: async () => {
      if (failA) throw new Error('unavailable')
      return aRows
    } },
    { kind: 'custom', id: 'b', name: 'Source B', load: async () => [b] },
  ]
  const publish = vi.fn()
  const base = createEventCatalog(createInMemoryEventTable(), () => new Date(at))
  const live = createCampusCalendarCatalog(base, { publish }, { sources, clock: () => at, log: () => {} })
  return { live, publish, fail: () => { failA = true }, recover: (rows: typeof aRows) => { failA = false; aRows = rows }, advance: (ms: number) => { at += ms } }
}

describe('independent source freshness and realtime revisions', () => {
  it('keeps known listings but cannot confirm a missing ID after a failed refresh', async () => {
    const { live, fail, recover } = setup()
    const unknown = campusCalendarId('333333333333')
    await live.refresh()
    fail()
    expect(await live.refresh()).toBe(false)
    expect(live.unavailableSources()).toEqual([])
    expect(await live.catalog.getById(a.id)).toEqual(a)
    expect(await live.catalog.getById(b.id)).toEqual(b)
    await expect(live.catalog.getById(unknown)).rejects.toMatchObject({ kind: 'unavailable' })
    recover([])
    await live.refresh()
    expect(await live.catalog.getById(unknown)).toBeNull()
    expect(await live.catalog.getById(a.id)).toBeNull()
  })

  it('keeps cached details readable while a slow source adds a new listing', async () => {
    const { live, recover } = setup()
    const added = event('333333333333', 'Workshop')
    await live.refresh()
    let finish!: (rows: CampusEvent[]) => void
    recover(new Promise(resolve => { finish = resolve }))
    const refreshing = live.refresh()
    expect(await live.catalog.getById(a.id)).toEqual(a)
    await expect(live.catalog.getById(added.id)).rejects.toMatchObject({ kind: 'unavailable' })
    finish([a, added])
    await refreshing
    expect(await live.catalog.getById(added.id)).toEqual(added)
  })

  it('does not turn a failed provider read into a missing saved event while another provider is healthy', async () => {
    const { live, fail, recover, advance } = setup()
    await live.refresh()
    expect(await live.catalog.getById(a.id)).toEqual(a)
    fail()
    advance(6 * 60 * 60_000 + 1)
    expect(await live.refresh()).toBe(false)
    expect(await live.catalog.getById(b.id)).toEqual(b)
    await expect(live.catalog.getById(a.id)).rejects.toMatchObject({ kind: 'unavailable' })
    recover([])
    expect(await live.refresh()).toBe(true)
    expect(await live.catalog.getById(a.id)).toBeNull()
  })

  it('does not claim a missing event before every source has been read successfully', async () => {
    const { live, fail } = setup()
    fail()
    expect(await live.refresh()).toBe(false)
    await expect(live.catalog.getById(a.id)).rejects.toMatchObject({ kind: 'unavailable' })
    expect(await live.catalog.getById(b.id)).toEqual(b)
  })

  it('publishes a time correction with the same occurrence ID and does not publish unchanged snapshots', async () => {
    const { live, publish, recover } = setup()
    await live.refresh()
    expect(publish).toHaveBeenCalledTimes(1)
    const changed = { ...a, start: '15:00', end: '16:00' }
    recover([changed])
    await live.refresh()
    expect(publish).toHaveBeenCalledTimes(2)
    expect(await live.catalog.getById(a.id)).toEqual(changed)
    await live.refresh()
    expect(publish).toHaveBeenCalledTimes(2)
  })
})
