import { describe, expect, it } from 'vitest'
import { CLUB_CALENDARS, createCampusCalendarCatalog, eventsFromIcs, type IcsCalendarSource } from '../server/campusCalendars'
import { createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { parseCampusCalendarSource } from '../src/model/campusCalendarId'
const source = CLUB_CALENDARS.find(s => s.id === 'scu-graduate-marketing-luma') as IcsCalendarSource
const NOW = new Date('2026-12-08T08:00:00Z')
describe('graduate marketing public calendar', () => {
  it('uses the public organizer subscription and preserves source and occurrence identity', () => {
    expect(source.kind).toBe('ics')
    expect(parseCampusCalendarSource(source.page)).toBe(source.page)
    const feed = ['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:fixture-1','SUMMARY:Marketing workshop','LOCATION:Lucas Hall','DTSTART:20261210T000000Z','DTEND:20261210T010000Z','END:VEVENT','END:VCALENDAR'].join('\r\n')
    const [event] = eventsFromIcs(feed, source, NOW)
    expect(event).toMatchObject({hostName:'SCU Graduate Marketing Club',date:'2026-12-09',start:'16:00',end:'17:00'})
    expect(event!.description).toContain(source.page)
    expect(eventsFromIcs(feed, source, NOW)[0]!.id).toBe(event!.id)
  })
})
const liveTest = process.env.SIDEQUEST_LIVE_MARKETING_PROBE === '1' ? it : it.skip
liveTest('reads the actual public Luma subscription with the production catalog', async () => {
  const now = new Date()
  const base = createEventCatalog(createInMemoryEventTable(), () => now)
  const notes: string[] = []
  const live = createCampusCalendarCatalog(base, {publish: () => {}}, {sources:[source],clock:()=>now.getTime(),log:line=>notes.push(line)})
  const ok = await live.refresh()
  const events = await live.catalog.listUpcoming()
  console.log(JSON.stringify({source:source.id,ok,eligible:events.length,notes}))
  expect(ok,notes.join('; ')).toBe(true)
  for (const e of events) {
    expect(e.start).toMatch(/^\d\d:\d\d$/)
    expect(e.end > e.start).toBe(true)
    expect(e.description).toContain(source.page)
  }
}, 60_000)
