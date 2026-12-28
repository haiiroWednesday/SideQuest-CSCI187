// Opt-in read-only verification on a network-capable runner. No personal accounts, writes or secrets.
import { describe, expect, it } from 'vitest'
import { CLUB_CALENDARS, createCampusCalendarCatalog } from '../server/campusCalendars'
import { campusNow, type EventCatalogPort } from '../src/model/eventCatalog'

const candidates = ['scu-club-sports-dse', 'scu-disc-calendar', 'scu-engineering-newsletter', 'scu-acm-calendar', 'scu-ai-kitchen-calendar', 'scu-xr-calendar', 'scu-bronco-athletics']
const run = process.env.SIDEQUEST_LIVE_SOURCE_PROBE === '1' ? describe : describe.skip
run('public campus source acceptance', () => {
  for (const id of candidates) {
    it('reads ' + id + ' using production adapters', async () => {
      const source = CLUB_CALENDARS.find(s => s.id === id)!
      const base = { listUpcoming: async () => [], getById: async () => null } as unknown as EventCatalogPort
      const notes: string[] = []
      const now = Date.now()
      const live = createCampusCalendarCatalog(base, { publish: () => {} }, { sources: [source], clock: () => now, log: line => notes.push(line) })
      const ok = await live.refresh()
      const events = await live.catalog.listUpcoming()
      console.log(JSON.stringify({ source: id, ok, unavailable: live.unavailableSources(), eligible: events.length, notes }))
      expect(ok, notes.join('; ')).toBe(true)
      expect(live.unavailableSources()).toEqual([])
      if (id === 'scu-club-sports-dse') {
        expect(new Set(events.map(event => event.id)).size).toBe(events.length)
        for (const game of events) {
          expect(game.endAssumed).toBeUndefined()
          expect(['Bellomy Field', 'Malley Center Court']).toContain(game.location)
          expect(game.description).toContain('https://scu.dserec.com/online/clubsports/club/events')
          expect(await live.catalog.getById(game.id)).toEqual(game)
        }
      }
      if (source.kind === 'athletics') {
        const cutoff = campusNow(new Date(now + 45 * 86_400_000))
        const later = events.filter(event => event.date > cutoff.date || (event.date === cutoff.date && event.start >= cutoff.time))
        console.log(JSON.stringify({ source: id, laterHomeGames: later.length }))
        for (const game of later) {
          expect(game.endAssumed).toBeUndefined()
          expect(game.description).toContain('https://santaclarabroncos.com/calendar.aspx?game_id=')
          expect(await live.catalog.getById(game.id)).toEqual(game)
        }
      }
      for (const e of events) {
        expect(e.start).toMatch(/^\d\d:\d\d$/)
        expect(e.end > e.start).toBe(true)
        expect(e.description).toContain('Calendar: ')
      }
    }, 120_000)
  }
})
