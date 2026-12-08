import { describe, expect, it } from 'vitest'
import { ENGINEERING_INDEX, ENGINEERING_NEWS_SOURCE, engineeringEventsFromIssues, hostOf } from '../server/engineeringNews'
import { parseEngineeringNewsletter } from '../scripts/campus-intake/newsletter.mjs'
import { parseCampusCalendarSource } from '../src/model/campusCalendarId'
import { CLUB_CALENDARS } from '../server/campusCalendars'

// The Week 10 issue's shape (read Dec 4): event cards under "Upcoming Student Events", and the same events
// written again in prose above them.
const card = (month: string, day: number, title: string, info: string) => `<table class="cal-table"><tr><td><table><tr><td><div class="cal-date-month">${month}</div></td></tr>
  <tr><td><div class="cal-date-day">${day}</div></td></tr></table></td><td class="cal-event-block">
  <div class="cal-event-title">${title}</div><div class="cal-event-summary">${info}</div></td></tr></table>`
const W10 = `<html><body>
  <table><tr><td><strong>AI Kitchen - From Data to a Chart and Narrated Video</strong><br>Friday, December 4, 1-4 p.m. in Benson CA Mission Room with Aria Shi, GTM Lead at AdaL.</td></tr></table>
  <h3>Upcoming Student Events</h3>
  ${card('Dec', 2, 'Engineering Human-Centered Technologies at Samsung Research America', '4:45-6:30 p.m. | Benson Parlors BC')}
  ${card('Dec', 4, 'AI Kitchen: From Data to a Chart and Narrated Video', '1:00-4:00 p.m. | Benson CA Mission Room')}
  ${card('Dec', 7, 'Final&#8217;s Week Recharge', '9:00-5:00 p.m. | Graduate Engineering Programs Desk (Heafey 243)')}
  ${card('Dec', 8, 'Final&#8217;s Week Recharge', '9:00-5:00 p.m. | Graduate Engineering Programs Desk (Heafey 243)')}
  ${card('Dec', 9, 'Career chat', '12:00-1:00 p.m. | Zoom')}
  ${card('Feb', 20, 'Order of the Engineer Ceremony', '10:45 a.m.-12:15 p.m.')}
</body></html>`
const URL10 = 'https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/'
const rows = parseEngineeringNewsletter(W10, { code: 'f26w10', url: URL10, published: '2026-09-01' })
const NOW = new Date('2026-12-03T18:00:00Z') // Thursday morning on campus

describe('Graduate Engineering Circuit (Dec 4)', () => {
  it('lists AI Kitchen and the other upcoming in-person events once each', () => {
    const events = engineeringEventsFromIssues([{ url: URL10, rows }], NOW)
    expect(events.map(e => `${e.date} ${e.start}-${e.end} ${e.title} @ ${e.location}`)).toEqual([
      '2026-12-04 13:00-16:00 AI Kitchen: From Data to a Chart and Narrated Video @ Benson CA Mission Room',
      '2026-12-07 09:00-17:00 Final’s Week Recharge @ Graduate Engineering Programs Desk (Heafey 243)',
      '2026-12-08 09:00-17:00 Final’s Week Recharge @ Graduate Engineering Programs Desk (Heafey 243)',
    ])
    // AI Kitchen runs it, and the card links back to the issue.
    expect(events[0]!.hostName).toBe('AI Kitchen')
    expect(events[0]!.description).toContain(URL10)
  })

  it('leaves out past events, online ones, rows with no place, and anything past 45 days', () => {
    const titles = engineeringEventsFromIssues([{ url: URL10, rows }], NOW).map(e => e.title)
    expect(titles.some(t => /Samsung/.test(t))).toBe(false) // Dec 2 has passed
    expect(titles).not.toContain('Career chat') // Zoom
    expect(titles).not.toContain('Order of the Engineer Ceremony') // no place, and February
  })

  it('names the host from a "Club: topic" title and keeps the school otherwise', () => {
    expect(hostOf('AI Kitchen: From Data to a Chart')).toBe('AI Kitchen')
    expect(hostOf('Final’s Week Recharge')).toBe('School of Engineering')
    expect(hostOf('Reminder: register for ENGR 288')).toBe('School of Engineering')
  })

  it('reads the newest issues the school links to', async () => {
    const asked: string[] = []
    const index = `<a href="${URL10.replace('f26w10', 'f26w8')}">8</a><a href="${URL10.replace('f26w10', 'f26w9')}">9</a><a href="${URL10}">10</a>`
    const events = await ENGINEERING_NEWS_SOURCE.load(async url => { asked.push(url); return url === ENGINEERING_INDEX ? index : W10 }, NOW)
    expect(asked[0]).toBe(ENGINEERING_INDEX)
    expect(asked.slice(1).sort()).toEqual([URL10.replace('f26w10', 'f26w8'), URL10.replace('f26w10', 'f26w9'), URL10].sort())
    expect(events.filter(e => e.title.startsWith('AI Kitchen'))).toHaveLength(1)
  })

  it('accepts issue pages and the ACM calendar as source links, and no other gmail calendar', () => {
    expect(parseCampusCalendarSource(URL10)).toBe(URL10)
    expect(parseCampusCalendarSource('https://www.scu.edu/email/engineering/graduate-programs/weekly-newsletters/f26w10/?x=1')).toBeNull()
    const acm = 'https://calendar.google.com/calendar/embed?src=santaclara.acm%40gmail.com&ctz=America%2FLos_Angeles'
    expect(parseCampusCalendarSource(acm)).toBe(acm)
    expect(parseCampusCalendarSource(acm.replace('santaclara.acm', 'someone.else'))).toBeNull()
    expect(CLUB_CALENDARS.map(s => s.id)).toEqual(expect.arrayContaining(['scu-engineering-newsletter', 'scu-acm-calendar']))
  })
})


describe('engineering source recovery on the current event contract', () => {
  it('keeps distinct simultaneous events and marks missing ends without fabricating a start', () => {
    const sample = rows.find(row => row.title.startsWith('AI Kitchen') && row.part === 'calendar')!
    const events = engineeringEventsFromIssues([{ url: URL10, rows: [
      sample, { ...sample, title: 'Different engineering workshop' },
      { ...sample, title: 'Another AI session', location: 'Heafey 243', end: null },
      { ...sample, title: 'Unscheduled session', start: null },
      { ...sample, title: 'Unverified announcement', part: 'announcement' },
    ] }], NOW)
    expect(events).toHaveLength(3)
    expect(new Set(events.map(e => e.id)).size).toBe(3)
    expect(events.find(e => e.title === 'Another AI session')).toMatchObject({ end: '15:00', endAssumed: true })
  })
  it('excludes events that have already ended today', () => {
    expect(engineeringEventsFromIssues([{ url: URL10, rows }], new Date('2026-12-04T23:59:00Z')).some(e => e.date === '2026-12-04')).toBe(true)
    expect(engineeringEventsFromIssues([{ url: URL10, rows }], new Date('2026-12-05T00:01:00Z')).some(e => e.date === '2026-12-04')).toBe(false)
  })
  it('rejects a partial newsletter refresh rather than losing the last complete snapshot', async () => {
    const older = URL10.replace('f26w10', 'f26w9')
    const index = '<a href="' + older + '">9</a><a href="' + URL10 + '">10</a>'
    await expect(ENGINEERING_NEWS_SOURCE.load(async url => {
      if (url === ENGINEERING_INDEX) return index
      if (url === older) throw Error('HTTP 503')
      return W10
    }, NOW)).rejects.toThrow('HTTP 503')
  })
  it('does not treat an unrecognized index as an empty successful feed', async () => {
    await expect(ENGINEERING_NEWS_SOURCE.load(async () => '<html>unrecognized</html>', NOW)).rejects.toThrow()
  })
  it('registers the calendar published by AI Kitchen itself', () => {
    expect(CLUB_CALENDARS.find(s => s.id === 'scu-ai-kitchen-calendar')).toMatchObject({ kind: 'google', calendarId: 'c_65897020b77ac3e46324b38ad1ca4588a7f92815f3926a76bd855684906732d5@group.calendar.google.com' })
  })
})
