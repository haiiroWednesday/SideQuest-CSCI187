import { describe, expect, it } from 'vitest'
import { CLUB_CALENDARS, eventsFromIcs, type GoogleCalendarSource } from '../server/campusCalendars'

const today = new Date('2026-12-28T12:00:00Z')
const near = new Date('2027-01-15T12:00:00Z')
const source = (id: string) => CLUB_CALENDARS.find(s => s.id === id) as GoogleCalendarSource
const disc = source('scu-disc-calendar')
const kitchen = source('scu-ai-kitchen-calendar')
const event = [
  'UID:example@google.com', 'STATUS:CONFIRMED', 'SUMMARY:AI Collaborate: Open debate',
  'LOCATION:DISC - SCDI 2306', 'DTSTART:20270226T003000Z', 'DTEND:20270226T023000Z',
].join('\n')
const calendar = (...items: string[]) => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'METHOD:PUBLISH',
  ...items.map(item => 'BEGIN:VEVENT\n' + item + '\nEND:VEVENT'), 'END:VCALENDAR',
].join('\n')

describe('student events on shared calendars', () => {
  it('retains the real organizer, Pacific date, source and ID across the 45-day boundary', () => {
    const [listing] = eventsFromIcs(calendar(event), disc, today)
    expect(listing).toMatchObject({ title: 'AI Collaborate: Open debate', hostName: 'AI Collaborate',
      date: '2027-02-25', start: '16:30', end: '18:30' })
    expect(listing.description).toContain(encodeURIComponent(disc.calendarId))
    expect(eventsFromIcs(calendar(event), disc, near)).toEqual([listing])
    expect(eventsFromIcs(calendar(event), source('scu-forge-garden-calendar'), today)).toEqual([])
    const boundary = Date.parse('2027-02-26T00:30:00Z') - 90 * 86_400_000
    expect(eventsFromIcs(calendar(event), disc, new Date(boundary))).toEqual([])
    expect(eventsFromIcs(calendar(event), disc, new Date(boundary + 1))).toEqual([listing])
  })

  it('requires an unambiguous confirmed single event with a campus room and two exact clocks', () => {
    for (const item of [
      event.replace('Open debate', 'TBD'), event.replace('Open debate', 'Private'),
      event.replace('2306', '2306 or Zoom TBD'), event + '\nDESCRIPTION:This isn’t open to nonmembers.',
      event.replace('CONFIRMED', 'TENTATIVE'), event.replace('CONFIRMED', 'CANCELLED'),
      event.replace('STATUS:CONFIRMED', ''), event + '\nCLASS:PRIVATE', event + '\nRRULE:FREQ=WEEKLY;COUNT=1',
      event + '\nEXDATE:20270226T003000Z', event + '\nDTSTART:20270226T003000Z',
      event.replace(/DTEND:.+/, ''), event.replace('023000Z', '003000Z'), event.replace('003000Z', '003000'),
      event.replace('023000Z', '023001Z'), event.replaceAll('20270226', '20270230'),
      event.replace('SCDI 2306', 'Room 123'), event.replace('Open debate', 'Canceled: Open debate'),
      event.replace('AI Collaborate: Open debate', 'Room hold'), event + '\nDESCRIPTION:Officers only',
      event + '\nDESCRIPTION:Members-only', event + '\nDESCRIPTION:Not open to all students',
    ]) expect(eventsFromIcs(calendar(item), disc, today), item).toEqual([])
    expect(eventsFromIcs(calendar(event.replace('CONFIRMED', 'CANCELLED'), event), disc, today)).toEqual([])
    expect(eventsFromIcs(calendar(event, event + '\nRECURRENCE-ID:20270226T003000Z'), disc, today)).toEqual([])
    expect(eventsFromIcs(calendar(event, 'UID:example@google.com\nSTATUS:CANCELLED'), disc, today)).toEqual([])
    expect(eventsFromIcs(calendar(event).replace('PUBLISH', 'PUBLISH\nMETHOD:CANCEL'), disc, today)).toEqual([])
    expect(eventsFromIcs(calendar(event).replace('PUBLISH', 'CANCEL'), disc, today)).toEqual([])
  })

  it('drops internal peer coach bookings but keeps their student-facing events', () => {
    const titled = (title: string) => event.replace('AI Collaborate: Open debate', title)
    for (const title of ['Drahmann Center Team Meeting', 'Drahmann Center: Team Dinner', 'DISC Assistant: Shift']) {
      expect(eventsFromIcs(calendar(titled(title)), disc, near)).toEqual([])
    }
    const cafe = titled('Drahmann Center: Study Cafe')
    expect(eventsFromIcs(calendar(cafe), disc, today)).toEqual([])
    expect(eventsFromIcs(calendar(cafe + '\nDESCRIPTION:Open to all students.'), disc, today)[0].hostName).toBe(disc.name)
    expect(eventsFromIcs(calendar(titled('Drahmann Center: Social')), disc, near)).toHaveLength(1)
  })

  it('admits only named AI Kitchen speaker sessions and strips the meeting block', () => {
    const speaker = event.replace('AI Collaborate: Open debate', 'Making art [AI Kitchen feat. A Speaker]')
      .replace('DISC - SCDI 2306', 'Williman Room, Benson Memorial Center')
    const note = '\nDESCRIPTION:Bring a laptop.\\nJoin with Google Meet: https://meet.google.com/aaa-bbbb-ccc\\nOr dial: 555-0123'
    expect(eventsFromIcs(calendar(speaker + note), kitchen, today)[0].description)
      .toMatch(/^Bring a laptop\.\nCalendar: https:\/\/calendar\.google\.com/)
    for (const date of [today, near]) {
      expect(eventsFromIcs(calendar(event.replace('Open debate', 'planning call')), kitchen, date)).toEqual([])
      expect(eventsFromIcs(calendar(speaker.replace('Making art', 'Postponed')), kitchen, date)).toEqual([])
    }
  })
})
