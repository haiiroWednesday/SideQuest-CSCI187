import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import { WebSocket } from 'ws'
import { createCampusCalendarCatalog, type CampusCalendarSource } from '../server/campusCalendars'
import { attachCatalogRealtime, CATALOG_LIVE_PATH } from '../server/catalogRealtime'
import { isCatalogChanged } from '../src/model/catalogChanged'
import { campusCalendarId } from '../src/model/campusCalendarId'
import { createEventCatalog, type CampusEvent } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'

const NOW = Date.parse('2026-12-01T18:00:00Z')
const event: CampusEvent = {
  id: campusCalendarId('111111111111'), title: 'Campus meeting', hostName: 'Art Club',
  description: 'Public meeting', location: 'Benson', date: '2026-12-09', start: '14:00', end: '15:00',
}
const second = { ...event, id: campusCalendarId('222222222222'), title: 'Another meeting' }
const servers: Server[] = []
const clients: WebSocket[] = []

function fixture(publish = vi.fn<(id: string) => void>()) {
  let rows: CampusEvent[] = []
  let unavailable = false
  let now = NOW
  const source: CampusCalendarSource = { kind: 'custom', id: 'test', name: 'Test source', load: async () => {
    if (unavailable) throw new Error('offline')
    return rows
  } }
  const base = createEventCatalog(createInMemoryEventTable(), () => new Date(now))
  const live = createCampusCalendarCatalog(base, { publish }, { sources: [source], clock: () => now, log: () => {} })
  return { ...live, publish, set: (next: CampusEvent[]) => { rows = next }, fail: () => { unavailable = true }, advance: (ms: number) => { now += ms } }
}
afterEach(async () => {
  clients.splice(0).forEach(client => client.terminate())
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => server.close(() => resolve()))))
})

describe('independent campus feeds: realtime invalidation', () => {
  it('uses the removed occurrence ID when the final event disappears, not an invalid sentinel', async () => {
    const live = fixture()
    await live.refresh()
    expect(live.publish).not.toHaveBeenCalled()
    live.set([event])
    await live.refresh()
    live.set([])
    await live.refresh()
    expect(live.publish.mock.calls).toEqual([[event.id], [event.id]])
    expect(live.publish.mock.calls.every(([eventId]) => isCatalogChanged({ type: 'catalog.changed', eventId }))).toBe(true)
    expect(await live.catalog.listUpcoming()).toEqual([])
    await live.refresh()
    expect(live.publish).toHaveBeenCalledTimes(2)
  })

  it('invalidates on host and tag changes but not a reordered identical feed', async () => {
    const live = fixture()
    live.set([event, second])
    await live.refresh()
    live.publish.mockClear()
    live.set([second, event])
    await live.refresh()
    expect(live.publish).not.toHaveBeenCalled()
    const corrected = { ...second, hostName: 'New host' }
    live.set([event, corrected])
    await live.refresh()
    expect(live.publish.mock.calls).toEqual([[second.id]])
    live.set([event, { ...corrected, tags: ['free-food'], tagsBy: 'listing' }])
    await live.refresh()
    expect(live.publish.mock.calls).toEqual([[second.id], [second.id]])
  })

  it('notifies when the last good snapshot expires after a provider failure', async () => {
    const live = fixture()
    live.set([event])
    await live.refresh()
    live.fail()
    live.advance(60_000)
    await live.refresh()
    expect(live.publish).toHaveBeenCalledTimes(1)
    live.advance(6 * 60 * 60_000)
    await live.refresh()
    expect(live.publish.mock.calls).toEqual([[event.id], [event.id]])
    await expect(live.catalog.getById(event.id)).rejects.toMatchObject({ kind: 'unavailable' })
  })

  it('delivers removal of the last listing to two actual WebSocket subscribers', async () => {
    const server = createServer()
    servers.push(server)
    const realtime = attachCatalogRealtime(server)
    const live = fixture(vi.fn((id: string) => realtime.publish(id)))
    live.set([event])
    await live.refresh()
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('No test server address')
    const origin = 'http://127.0.0.1:' + address.port
    const connect = async () => {
      const ws = new WebSocket(origin.replace('http:', 'ws:') + CATALOG_LIVE_PATH, { origin })
      clients.push(ws)
      await new Promise<void>((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject) })
      return ws
    }
    const pair = await Promise.all([connect(), connect()])
    const received = pair.map(ws => new Promise<unknown>(resolve => ws.once('message', data => resolve(JSON.parse(String(data))))))
    live.set([])
    await live.refresh()
    expect(await Promise.all(received)).toEqual(pair.map(() => ({ type: 'catalog.changed', eventId: event.id })))
    expect(await live.catalog.listUpcoming()).toEqual([])
  })
})
