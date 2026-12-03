import { describe, expect, it } from 'vitest'
import { auditCampusSources, auditSelection, probeCampusSource } from '../scripts/auditCampusSources'
import type { CampusCalendarSource } from '../server/campusCalendars'
const now = () => Date.parse('2026-12-03T15:00:00Z')
const source = { kind: 'ics', id: 'fixture', name: 'Fixture club', ics: 'https://example.invalid/calendar.ics',
  page: 'https://example.invalid/calendar' } satisfies CampusCalendarSource
const calendar = (entries: string[] = []) => new Response([
  'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SideQuest//Fixture//EN', ...entries, 'END:VCALENDAR',''
].join('\r\n'), { headers: { 'Content-Type': 'text/calendar' } })
describe('read-only campus source probe', () => {
  it('distinguishes successful empty calendars from provider errors', async () => {
    expect(await probeCampusSource(source, async () => calendar(), now)).toMatchObject({ status: 'empty', eligibleCount: 0 })
    expect(await probeCampusSource(source, async () => new Response('blocked', { status: 403 }), now))
      .toMatchObject({ status: 'failed', eligibleCount: null })
  })
  it('continues after a failing source and reports independently', async () => {
    const sources = [source, { ...source, id: 'second', ics: 'https://example.invalid/second.ics' }]
    const receipts = await auditCampusSources(sources, async url => String(url).includes('second') ? calendar() : new Response(null, { status: 503 }), now)
    expect(receipts.map(r => r.status)).toEqual(['failed', 'empty'])
  })
  it('counts real parsed fixture events and skips cancelled occurrences', async () => {
    const row = (id: string, status: string) => ['BEGIN:VEVENT', 'UID:'+id, 'DTSTAMP:20261203T150000Z',
      'DTSTART:20261204T220000Z','DTEND:20261204T230000Z','SUMMARY:Fixture workshop','LOCATION:Benson Memorial Center',
      'STATUS:'+status,'END:VEVENT']
    const receipt = await probeCampusSource(source, async () => calendar([...row('one','CONFIRMED'), ...row('two','CANCELLED')]), now)
    expect(receipt).toMatchObject({ status: 'ok', eligibleCount: 1 })
  })
  it('requires an explicit candidate selection', () => {
    expect(auditSelection([]).some(s => s.id === 'scu-datta-high-tech-law')).toBe(false)
    expect(auditSelection(['--candidates']).map(s => s.id)).toContain('scu-datta-high-tech-law')
    expect(() => auditSelection(['https://example.invalid'])).toThrow(/Usage/)
  })
})
