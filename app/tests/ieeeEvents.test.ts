import { describe, expect, it } from 'vitest'
import { ieeeEventsFromList, onCampus, IEEE_EVENTS_SOURCE, VTOOLS_LIST } from '../server/ieeeEvents'
import { parseCampusCalendarSource, campusCalendarSourceName, CAMPUS_CALENDAR_SOURCE_LABEL } from '../src/model/campusCalendarId'

// Shaped like the live v8 list (checked Dec 3): JSON:API data[] with dashed attribute names, UTC times.
const event = (id: string, extra: Record<string, unknown>) => ({
  id, type: 'events', attributes: {
    title: `Talk ${id}`, description: '<p><strong>AI hardware</strong> talk. Pizza provided. Students welcome.</p>',
    'start-time': '2026-12-10T02:00:00.000Z', 'end-time': '2026-12-10T04:00:00.000Z',
    'time-zone': { name: 'America/Los_Angeles', 'utc-offset': -8 }, 'location-type': 'physical', virtual: false,
    cancelled: false, publish: true, address1: '', address2: '', city: '', building: '', 'room-number': '',
    latitude: '', longitude: '', link: `https://events.vtools.ieee.org/m/${id}`, ...extra,
  },
})
const LIST = JSON.stringify({
  data: [
    event('600001', { address1: '500 El Camino Real', city: 'Santa Clara', building: 'SCDI', 'room-number': '1308', title: 'Chiplets and the Next Decade' }),
    event('600002', { address1: 'Santa Clara University', building: 'Lucas Hall', 'room-number': '126', 'location-type': 'hybrid' }),
    event('600003', { address1: '2350 Mission College Blvd', city: 'Santa Clara', latitude: '37.3880', longitude: '-121.9800' }),
    event('600004', { address1: 'Av. Luis Enrique Erro s/n', city: 'Ciudad de México', latitude: '19.4991', longitude: '-99.1412' }),
    event('600005', { address1: '500 El Camino Real', city: 'Santa Clara', building: 'Benson Center', cancelled: true }),
    event('600006', { address1: '500 El Camino Real', building: 'Benson Center', 'location-type': 'virtual' }),
    event('600007', { address1: 'Bannan Hall', city: 'Santa Clara', latitude: '37.3501', longitude: '-121.9377' }),
    event('600008', { address1: '500 El Camino Real', building: 'Benson Center', 'start-time': '2026-12-10T07:00:00.000Z', 'end-time': '2026-12-10T09:00:00.000Z' }),
    event('600009', { address1: '500 El Camino Real', building: 'Benson Center', link: 'https://example.com/m/600009' }),
  ],
  meta: { paging: { page: 1, limit: 500, total_pages: 1 } },
})
const NOW = new Date('2026-12-03T18:00:00Z')

describe('IEEE events on campus', () => {
  it('knows the campus by its address or its map pin', () => {
    expect(onCampus({ address1: '500 El Camino Real' })).toBe(true)
    expect(onCampus({ building: 'Santa Clara University, SCDI' })).toBe(true)
    expect(onCampus({ city: 'Santa Clara', latitude: '37.3501', longitude: '-121.9377' })).toBe(true)
    expect(onCampus({ city: 'Santa Clara', latitude: '37.3880', longitude: '-121.9800' })).toBe(false)
    expect(onCampus({ city: 'San Jose', latitude: '37.3501', longitude: '-121.9377' })).toBe(false)
  })

  it('keeps upcoming in-person and hybrid events on campus, on one day, with the event page as the link', () => {
    const events = ieeeEventsFromList(LIST, NOW)
    expect(events.map(e => [e.title, e.location, e.date, e.start, e.end])).toEqual([
      ['Chiplets and the Next Decade', 'SCDI 1308', '2026-12-09', '18:00', '20:00'],
      ['Talk 600002', 'Lucas Hall 126', '2026-12-09', '18:00', '20:00'],
      ['Talk 600007', 'Bannan Hall', '2026-12-09', '18:00', '20:00'],
    ])
    const first = events[0]!
    expect(first.hostName).toBe('IEEE')
    expect(first.description).toContain('AI hardware')
    expect(first.description.endsWith(`${CAMPUS_CALENDAR_SOURCE_LABEL}https://events.vtools.ieee.org/m/600001`)).toBe(true)
    expect(first.tags).toContain('free-food')
    expect(campusCalendarSourceName('https://events.vtools.ieee.org/m/600001')).toBe('IEEE event page')
    expect(parseCampusCalendarSource('https://events.vtools.ieee.org/m/600001?x=1')).toBeNull()
  })

  it('drops events that are over and refuses a broken list', () => {
    expect(ieeeEventsFromList(LIST, new Date('2026-12-10T05:00:00Z'))).toEqual([])
    expect(() => ieeeEventsFromList('<html>', NOW)).toThrow()
    expect(() => ieeeEventsFromList('{"errors":[]}', NOW)).toThrow()
  })

  it('asks vTools for the next 30 days as JSON and follows at most three pages', async () => {
    const asked: string[] = []
    const many = JSON.stringify({ data: [], meta: { paging: { page: 1, limit: 500, total_pages: 9 } } })
    await IEEE_EVENTS_SOURCE.load(async (url, type, max) => { asked.push(`${type} ${max} ${url}`); return many }, NOW)
    expect(asked).toHaveLength(3)
    expect(asked[0]).toBe(`application/json 4000000 ${VTOOLS_LIST}?span=now~now%2B30&location_type=all&sort=start-time&limit=500&page=1`)
    expect(asked[2]).toMatch(/page=3$/)
    expect(IEEE_EVENTS_SOURCE.everyMs).toBe(3_600_000)
  })
})
