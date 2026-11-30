import { describe, expect, it } from 'vitest'
import { parseUnknownEndEvent, startsInWindow } from '../src/model/undatedEndEvent'
import { scuCalendarId } from '../src/model/scuCalendarId'
import { presentUnknownEnds } from '../src/controller/unknownEndDiscover'

const event = { id: scuCalendarId(123), title: 'Concert', hostName: 'Music', location: 'Hall',
  date: '2026-12-02', start: '14:30', end: null, sourceUrl: 'https://events.scu.edu/event/123-concert' }
const now = new Date('2026-12-02T18:00:00Z')
describe('unknown-end Discover', () => {
  it('requires explicit unknown end, a real start and matching source identity', () => {
    expect(parseUnknownEndEvent(event)).toEqual(event)
    for (const change of [{ end: '15:30' }, { start: '' }, { id: 'wrong' }, { sourceUrl: 'https://example.com/event/123' }]) {
      expect(parseUnknownEndEvent({ ...event, ...change })).toBeNull()
    }
  })
  it('accepts a start at the opening boundary but not at the closing boundary', () => {
    expect(startsInWindow(event, { date: event.date, start: '14:30', end: '15:00' })).toBe(true)
    expect(startsInWindow(event, { date: event.date, start: '14:00', end: '14:30' })).toBe(false)
    expect(startsInWindow(event, { date: '2026-12-03', start: '14:00', end: '15:00' })).toBe(false)
  })
  it('keeps browse and possible options separate; respects filters and time', () => {
    const opts = { categories: [], hasTags: false, now }
    expect(presentUnknownEnds([event], opts)).toHaveLength(1)
    expect(presentUnknownEnds([event], { ...opts, knownIds: new Set([event.id]) })).toEqual([])
    expect(presentUnknownEnds([event], { ...opts, windows: [] })).toEqual([])
    expect(presentUnknownEnds([event], { ...opts, hasTags: true })).toEqual([])
    expect(presentUnknownEnds([event], { ...opts, now: new Date('2026-12-02T23:00:00Z') })).toEqual([])
  })
})
