import { describe, expect, it } from 'vitest'
import { presentsEventsFromPage } from '../server/scuPresents'
import { parseCampusCalendarSource, campusCalendarSourceName } from '../src/model/campusCalendarId'

// Dec 1, Cyn: more good sources. SCU Presents' box-office home page carries its upcoming shows as page data,
// shaped like this (trimmed from the live page on Dec 1).
const show = (over: Record<string, unknown>) => ({
  _id: '6aac3cd1aef01d0b6a98f55b', url: 'festival-of-lights-82x73c', name: '27th Annual Festival of Lights',
  start: '2026-12-05T03:30:00.000Z', end: '2026-12-05T07:00:00.000Z', locationName: 'Mission Santa Clara',
  eventType: 'SINGLE', startingPrice: 0, showEndTime: false, saleStatus: 'onSale', ...over,
})
const page = (events: unknown[]) => `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { sellerPage: { events } } } })}</script></body></html>`
const NOW = new Date('2026-12-01T18:00:00Z')

describe('SCU Presents shows', () => {
  it('lists each show at its venue, with a ticket link, and two hours assumed when the box office hides the end', () => {
    const events = presentsEventsFromPage(page([
      show({}),
      show({ _id: 'b', url: 'choreographers-gallery-p0w9qm', name: "Choreographers' Gallery", start: '2026-12-04T04:00:00.000Z', locationName: 'Louis B. Mayer', startingPrice: 15 }),
      show({ _id: 'c', url: 'recital', name: 'Faculty Recital', start: '2026-12-06T22:00:00.000Z', end: '2026-12-07T00:00:00.000Z', locationName: 'Music Recital Hall', showEndTime: true }),
    ]), NOW)
    expect(events.map(e => [e.title, e.location, e.date, e.start, e.end, e.endAssumed ?? false])).toEqual([
      ['27th Annual Festival of Lights', 'Mission Santa Clara', '2026-12-04', '19:30', '21:30', true],
      ["Choreographers' Gallery", 'Louis B. Mayer Theatre', '2026-12-03', '20:00', '22:00', true],
      ['Faculty Recital', 'Music Recital Hall', '2026-12-06', '14:00', '16:00', false],
    ])
    expect(events.every(e => e.hostName === 'SCU Presents' && e.tags?.join() === 'registration' && e.tagsBy === 'listing')).toBe(true)
    expect(events[0]!.description).toContain('Free, with a ticket')
    expect(events[1]!.description).toContain('Tickets from the SCU Presents box office.')
    const link = events[0]!.description.split('\nCalendar: ')[1]!
    expect(link).toBe('https://scupresents.scu.edu/event/festival-of-lights-82x73c')
    expect(parseCampusCalendarSource(link)).toBe(link)
    expect(campusCalendarSourceName(link)).toBe('SCU Presents tickets')
  })

  it('skips past shows, shows beyond 45 days, season passes and odd links', () => {
    const events = presentsEventsFromPage(page([
      show({ start: '2026-11-20T03:30:00.000Z' }),
      show({ start: '2027-03-01T03:30:00.000Z' }),
      show({ eventType: 'GROUP' }),
      show({ url: '../checkout' }),
    ]), NOW)
    expect(events).toEqual([])
  })

  it('refuses a page with no show list, so the last good read is kept', () => {
    expect(() => presentsEventsFromPage('<html>maintenance</html>', NOW)).toThrow(/no show list/)
    for (const bad of ['https://scupresents.scu.edu/checkout/x', 'https://scupresents.scu.edu/event/x?ref=1', 'https://evil.example/event/x']) {
      expect(parseCampusCalendarSource(bad), bad).toBeNull()
    }
  })
})
