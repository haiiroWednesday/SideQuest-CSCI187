import { describe, expect, it } from 'vitest'
import { ALL_EVENTS, discoverDayFromHash, discoverDates } from '../src/controller/discoverDates'
import { presentDiscover } from '../src/controller/presentDiscover'
import { ticketMatches } from '../src/model/keywordSearch'

const now = new Date('2026-12-31T07:45:00Z') // Dec 30 on campus
const event = {
  id: 'first', title: 'Café at Preview Night', date: '2026-12-31', hostName: 'ACM-W',
  start: '12:00', end: '13:00', location: 'Lucas Hall', tags: ['free-food'],
  description: 'Source: https://example.org/hidden',
}
const other = { ...event, id: 'next', date: '2027-01-01', tags: [] }
const events = [other, event]

describe('Search and dates on the shared event board', () => {
  it('matches every prefix across fields, folds accents and ignores source metadata', () => {
    expect(ticketMatches('  acm w LUC cafe ')(event)).toBe(true)
    expect(ticketMatches('womens')({ ...event, title: 'Women’s Tennis' })).toBe(true)
    expect(ticketMatches('art')({ ...event, title: 'Startup' })).toBe(false)
    expect(ticketMatches('Café concert')(event)).toBe(false)
    expect(ticketMatches('hidden')(event)).toBe(false)
    expect(ticketMatches('+++')(event)).toBe(false)
    expect(ticketMatches(' ')(event)).toBe(true)
  })

  it('keeps the full result set in date order beyond eight suggestions and the first render batch', () => {
    const many = Array.from({ length: 46 }, (_, i) => ({ ...other, id: String(i) }))
    const result = presentDiscover({ now, events: [...many, event], filter: { query: 'acm-w', date: '' } })
    expect(result.count).toBe(47)
    expect(result.days.map(day => day.events.length)).toEqual([1, 46])
    expect(result.dates?.months.map(m => m.name)).toEqual(['December 2026', 'January 2027'])
    expect(result.dates?.months[1].days[0].count).toBe(46)
  })

  it('uses the selected date for category and tag counts but keeps alternatives on the calendar', () => {
    const result = presentDiscover({ now, events, filter: { query: 'lucas', date: other.date } })
    expect(result.days.map(d => d.date)).toEqual([other.date])
    expect(result.categories.options[0].count).toBe(1)
    expect(result.tagFilters?.options.find(tag => tag.id === 'free-food')?.count).toBe(0)
    expect(result.dates?.count).toBe(2)
    expect(result.dates?.months[0].days[30].count).toBe(1)
    const freeFood = presentDiscover({ now, events, filter: ALL_EVENTS, tags: ['free-food'] })
    expect(freeFood.dates?.count).toBe(1)
    expect(freeFood.days[0].date).toBe(event.date)
  })

  it('counts only fits, including the exact 20-minute drop-in boundary, across dates', () => {
    const freeWindows = events.map(e => ({ date: e.date, start: '12:40', end: '13:00' }))
    const result = presentDiscover({ now, events: [event, { ...other, attend: 'dropin' }], freeWindows,
      filter: { query: 'lucas', date: event.date } })
    expect(result.count).toBe(0)
    expect(result.dates?.count).toBe(1)
    expect(result.dates?.months[1].days[0].count).toBe(1)
    expect(result.fitLine).not.toMatch(/^1 event fits/)
  })

  it('keeps a disappearing day clearable and removes ended events on the campus clock', () => {
    const result = presentDiscover({ now: new Date('2026-12-31T21:01:00Z'), events,
      filter: { query: '', date: event.date } })
    expect(result.status).toBe('ready')
    expect(result.count).toBe(0)
    expect(result.dates?.label).toBe('Dec 31')
    expect(result.dates?.months[0].days[30].count).toBe(0)
    expect(result.dates?.count).toBe(1)
  })

  it('validates schedule links and handles a Monday-first leap month without viewer-zone shifts', () => {
    expect(discoverDayFromHash('#discover/2028-02-29')).toBe('2028-02-29')
    for (const hash of ['#discover/2027-02-29', '#discover/events', '#discover/2027-13-01', '#discover/2027-03-01x']) {
      expect(discoverDayFromHash(hash)).toBeNull()
    }
    const feb = discoverDates([], '2028-02-29').months[0]
    expect(feb.days).toHaveLength(29)
    expect(feb.lead).toBe(1)
    expect(feb.days[28].label).toBe('Tuesday, February 29, 2028, 0 events')
  })
})
