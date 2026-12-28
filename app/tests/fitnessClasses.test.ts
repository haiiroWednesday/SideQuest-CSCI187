import { describe, expect, it } from 'vitest'
import { classTimes, finalsMeetings, fitnessEventsFromPages, weeklyMeetings } from '../server/fitnessClasses'
import { campusCalendarSourceName, parseCampusCalendarSource } from '../src/model/campusCalendarId'

// Dec 1, Cyn: more good sources. Campus Recreation's fitness classes are "free and no sign up is needed".
// Both tables are shaped like the live pages on Dec 1.
const QUARTER = `<main><p>Classes will all begin Monday, September 21. All fitness classes are free and no sign up is needed.</p>
<table><tr><th>Day &amp; Time</th><th>Class</th><th>Capacity</th></tr>
<tr><td><p>Mondays<br />noon - 1 p.m.</p><p>No class 10/12, 11/23</p></td><td>Vinyasa Flow All Levels with Revi</td><td>40</td></tr>
<tr><td><p>Tuesdays<br />7:45 - 8:45 p.m.</p></td><td>T Zumba with Ana</td><td>40</td></tr>
<tr><td><p>Thursdays<br />11 - 12:15 p.m.</p><p>No class 12/3</p></td><td>Pilates with Sam</td><td>25</td></tr>
</table></main>`
const FINALS = `<table><tr><th>Day</th><th>Time</th><th>Class</th><th>Location</th><th>Capacity</th></tr>
<tr><td>Monday, Dec. 7</td><td>Noon - 1 p.m.</td><td>Vinyasa Flow All Levels with Revi</td><td>Malley Center Multipurpose Room</td><td>40</td></tr>
<tr><td>Monday, Dec. 7&nbsp;</td><td>6:30 - 7:15 p.m.</td><td>Cycling with Brenda</td><td>Malley Center Multipurpose Room</td><td>11</td></tr>
<tr><td>Tuesday, Dec. 7</td><td>5 - 6 p.m.</td><td>Mislabelled row</td><td>Malley</td><td>40</td></tr>
</table>`
const at = (iso: string) => new Date(iso)
const WINTER = '<h2>Winter 2027 Fitness Class Schedule<strong>&nbsp;</strong></h2>' +
  QUARTER.replace('Monday, September 21', 'Monday, January 4').replace('No class 12/3', 'No class 1/7')

describe('Campus Recreation fitness classes', () => {
  it('shows only opening week during break, with the same IDs and exceptions as the live week', () => {
    const preview = fitnessEventsFromPages(WINTER, FINALS, at('2026-12-17T18:00:00Z'))
    const regular = fitnessEventsFromPages(WINTER, FINALS, at('2027-01-04T17:00:00Z'))
    expect(preview.map(e => e.date)).toEqual(['2027-01-04', '2027-01-05'])
    expect(preview).toEqual(regular.filter(e => e.date < '2027-01-11'))
    expect(regular.some(e => e.date === '2027-01-12')).toBe(true)
  })

  it('limits advance listings to 28 days and never shortens the usual two weeks', () => {
    const read = (day: string) => fitnessEventsFromPages(WINTER, null, at(day + 'T18:00:00Z')).map(e => e.date)
    expect(read('2026-12-07')).toEqual([])
    expect(read('2026-12-08')).toEqual(['2027-01-04'])
    expect(read('2026-12-30')).toEqual(['2027-01-04', '2027-01-05', '2027-01-11', '2027-01-12'])
  })

  it('requires a matching term year and start weekday for the advance preview', () => {
    for (const page of [WINTER.replace('2027', '2026'), WINTER.replace('Monday,', 'Tuesday,'),
      WINTER.replace('Winter 2027', ''), WINTER.replace('Monday, ', ''), WINTER.replace('January 4', 'January 44')]) {
      expect(fitnessEventsFromPages(page, null, at('2026-12-17T18:00:00Z'))).toEqual([])
    }
  })

  it('keeps undated headings on the ordinary window and rejects a stale year inside that window', () => {
    const now = at('2026-12-28T18:00:00Z')
    const ordinary = fitnessEventsFromPages(WINTER.replace('Winter 2027', ''), null, now)
    expect(ordinary.map(e => e.date)).toEqual(['2027-01-04', '2027-01-05'])
    expect(fitnessEventsFromPages(WINTER.replace('2027', '2026'), null, now)).toEqual([])
  })

  it('checks the stated start year and the visible term heading even inside the ordinary window', () => {
    const now = at('2026-12-28T18:00:00Z')
    const dated = WINTER.replace('January 4.', 'January 4, 2027.')
    const formatted = dated.replace('Winter 2027', '<strong>Winter 2027</strong>')
    expect(fitnessEventsFromPages(formatted, null, now)).toEqual(fitnessEventsFromPages(WINTER, null, now))
    for (const page of [dated.replace('4, 2027', '4, 2026'), formatted.replace('Winter 2027', 'Winter 2026')]) {
      expect(fitnessEventsFromPages(page, null, now)).toEqual([])
    }
  })

  it('reads the times the schedule prints', () => {
    expect(classTimes('noon - 1 p.m.')).toEqual({ start: '12:00', end: '13:00' })
    expect(classTimes('5:15 - 6:15 p.m.')).toEqual({ start: '17:15', end: '18:15' })
    expect(classTimes('9 - 10 a.m.')).toEqual({ start: '09:00', end: '10:00' })
    expect(classTimes('11 a.m. - noon')).toEqual({ start: '11:00', end: '12:00' })
    expect(classTimes('11 - 12:15 p.m.')).toEqual({ start: '11:00', end: '12:15' })
    expect(classTimes('sometime')).toBeNull()
  })

  it('lists the weekly classes on their days, skipping the "no class" dates, until finals week', () => {
    // Tuesday Dec 1: this week's classes, then finals week takes over on Monday Dec 7.
    const events = fitnessEventsFromPages(QUARTER, FINALS, at('2026-12-01T17:00:00Z'))
    expect(events.map(e => [e.date, e.start, e.end, e.title])).toEqual([
      ['2026-12-01', '19:45', '20:45', 'Zumba with Ana'],
      ['2026-12-07', '12:00', '13:00', 'Vinyasa Flow All Levels with Revi'],
      ['2026-12-07', '18:30', '19:15', 'Cycling with Brenda'],
    ]) // Pilates on Dec 3 is a "no class" day; the mislabelled finals row is not trusted
    expect(events.every(e => e.hostName === 'Campus Recreation' && e.location === 'Malley Center, Multipurpose Room')).toBe(true)
    expect(events[0]!.description).toMatch(/^Free group fitness class\. No sign-up needed\. Room for 40\./)
    const weekly = events[0]!.description.split('\nCalendar: ')[1]!, finals = events[1]!.description.split('\nCalendar: ')[1]!
    expect(finals).toContain('finalsfitnessclassschedule')
    expect([weekly, finals].map(parseCampusCalendarSource)).toEqual([weekly, finals])
    expect(campusCalendarSourceName(weekly)).toBe('Campus Recreation fitness schedule')
  })

  it('drops a class that already ended today', () => {
    const titles = fitnessEventsFromPages(QUARTER, null, at('2026-11-30T21:30:00Z')).filter(e => e.date === '2026-11-30').map(e => e.title)
    expect(titles).toEqual([]) // Monday's noon class ended at 1pm, and it is 1:30pm
  })

  it("lists nothing after this quarter's finals week, and ignores a finals page left over from last quarter", () => {
    expect(fitnessEventsFromPages(QUARTER, FINALS, at('2026-12-12T18:00:00Z'))).toEqual([])
    const winter = QUARTER.replace('Monday, September 21', 'Monday, January 4')
    const january = fitnessEventsFromPages(winter, FINALS, at('2027-01-05T17:00:00Z'))
    expect(january[0]).toMatchObject({ date: '2027-01-05', title: 'Zumba with Ana' })
  })

  it('lists nothing before the quarter starts, or when the page states no start', () => {
    expect(weeklyMeetings(QUARTER, '2026-09-10', '2026-09-10', '2026-09-20')).toEqual([])
    expect(weeklyMeetings(QUARTER.replace(/Classes will all begin[^.]*\./, ''), '2026-12-01', '2026-12-01', '2026-12-14')).toEqual([])
    expect(finalsMeetings('<p>No table yet</p>', '2026-12-01')).toEqual([])
  })
})
