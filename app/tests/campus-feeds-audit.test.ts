// Dec 4 audit: how live feeds are merged and looked up.
// ADV-03 two events with one title and time at two buildings stay two. ADV-04 two feeds with the same event show it
// once. ADV-05 a saved event whose feed is down reads "try again", never missing. ADV-06 a feed event that changes
// place or end is announced, not only a new ID.
import { describe, expect, it, vi } from 'vitest'
import { createCampusCalendarCatalog, type CampusCalendarSource } from '../server/campusCalendars'
import { createEventCatalog, EventCatalogError, type CampusEvent } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { campusCalendarId } from '../src/model/campusCalendarId'
import { placeIndexFor } from '../src/model/walkEstimate'

const NOW = new Date('2026-11-30T08:00:00Z')
const BENSON = 'Benson Memorial Center', VARI = 'Vari Hall'
const meeting = (hex: string, location: string, extra: Partial<CampusEvent> = {}): CampusEvent => ({
  id: campusCalendarId(hex.padEnd(12, '0')), title: 'General Meeting', description: 'x', hostName: 'Club', location,
  date: '2026-12-01', start: '18:00', end: '19:00', ...extra })
const feed = (id: string, events: () => CampusEvent[]): CampusCalendarSource => ({ kind: 'custom', id, name: id, load: async () => events() })
const make = (sources: CampusCalendarSource[], clock = () => NOW.getTime(), publish = vi.fn()) => {
  const base = createEventCatalog(createInMemoryEventTable(), () => NOW)
  return { live: createCampusCalendarCatalog(base, { publish }, { sources, fetcher: vi.fn() as unknown as typeof fetch, clock, log: () => {} }), publish }
}

describe('merging feeds', () => {
  it('the two buildings are ones the campus map knows', () => {
    expect(placeIndexFor(BENSON)).toBeGreaterThanOrEqual(0)
    expect(placeIndexFor(VARI)).toBeGreaterThanOrEqual(0)
    expect(placeIndexFor(BENSON)).not.toBe(placeIndexFor(VARI))
  })

  it('keeps two clubs\' "General Meeting" at 6 in two buildings', async () => {
    const { live } = make([feed('a', () => [meeting('a1', BENSON)]), feed('b', () => [meeting('b1', VARI)])])
    await live.refresh()
    expect((await live.catalog.listUpcoming()).map(e => e.location).sort()).toEqual([BENSON, VARI])
  })

  it('shows an event once when two feeds both carry it', async () => {
    const { live } = make([feed('a', () => [meeting('a1', BENSON)]), feed('b', () => [meeting('b1', BENSON)])])
    await live.refresh()
    expect(await live.catalog.listUpcoming()).toHaveLength(1)
  })

  it('treats an unknown place as possibly the same event', async () => {
    const { live } = make([feed('a', () => [meeting('a1', BENSON)]), feed('b', () => [meeting('b1', 'Room TBA')])])
    await live.refresh()
    expect(await live.catalog.listUpcoming()).toHaveLength(1)
  })
})

describe('looking up a saved feed event', () => {
  it('says "try again" while its feed has no fresh read, and missing only once every feed has answered', async () => {
    let at = NOW.getTime()
    let bDown = false
    const b = feed('b', () => { if (bDown) throw new Error('down'); return [meeting('b1', VARI)] })
    const { live } = make([feed('a', () => [meeting('a1', BENSON)]), b], () => at)
    await live.refresh()
    const saved = meeting('b1', VARI).id
    expect(await live.catalog.getById(saved)).toMatchObject({ location: VARI })
    // Feed b fails from now on. Seven hours later its last read has expired; feed a is fresh.
    bDown = true
    at += 7 * 60 * 60_000
    await live.refresh()
    await expect(live.catalog.getById(saved)).rejects.toBeInstanceOf(EventCatalogError)
    await expect(live.catalog.getById(saved)).rejects.toMatchObject({ kind: 'unavailable' })
    // Feed b answers again without the event: now it is missing.
    const { live: fresh } = make([feed('a', () => [meeting('a1', BENSON)]), feed('b', () => [])])
    await fresh.refresh()
    expect(await fresh.catalog.getById(saved)).toBeNull()
  })
})

describe('telling open screens about a change', () => {
  it('announces a new place or end on the same ID, and stays quiet when nothing changed', async () => {
    let place = BENSON, end = '19:00'
    const { live, publish } = make([feed('a', () => [meeting('a1', place, { end })])])
    await live.refresh()
    expect(publish).toHaveBeenCalledTimes(1)
    await live.refresh()
    expect(publish).toHaveBeenCalledTimes(1)
    place = VARI
    await live.refresh()
    expect(publish).toHaveBeenCalledTimes(2)
    end = '20:00'
    await live.refresh()
    expect(publish).toHaveBeenCalledTimes(3)
  })
})
