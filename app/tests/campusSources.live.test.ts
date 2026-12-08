// Opt-in read-only verification on a network-capable runner. No personal accounts, writes or secrets.
import { describe, expect, it } from 'vitest'
import { CLUB_CALENDARS, createCampusCalendarCatalog } from '../server/campusCalendars'
import type { EventCatalogPort } from '../src/model/eventCatalog'

const candidates = ['scu-engineering-newsletter', 'scu-acm-calendar', 'scu-ai-kitchen-calendar', 'scu-xr-calendar', 'scu-mcc-calendar', 'scu-swe-calendar']
const run = process.env.SIDEQUEST_LIVE_SOURCE_PROBE === '1' ? describe : describe.skip
run('public campus source acceptance', () => {
  for (const id of candidates) {
    it('reads ' + id + ' using production adapters', async () => {
      const source = CLUB_CALENDARS.find(s => s.id === id)!
      const base = { listUpcoming: async () => [], getById: async () => null } as unknown as EventCatalogPort
      const notes: string[] = []
      const live = createCampusCalendarCatalog(base, { publish: () => {} }, { sources: [source], log: line => notes.push(line) })
      const ok = await live.refresh()
      const events = await live.catalog.listUpcoming()
      console.log(JSON.stringify({ source: id, ok, unavailable: live.unavailableSources(), eligible: events.length, notes }))
      expect(ok, notes.join('; ')).toBe(true)
      expect(live.unavailableSources()).toEqual([])
      for (const e of events) {
        expect(e.start).toMatch(/^\d\d:\d\d$/)
        expect(e.end > e.start).toBe(true)
        expect(e.description).toContain('Calendar: ')
      }
    }, 120_000)
  }
})
