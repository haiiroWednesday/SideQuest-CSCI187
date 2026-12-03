import { describe, expect, it } from 'vitest'
import { issueDate, issueEvents, issueLinks, leaveyEventsFromIssues, leaveyIndexUrl, schoolYearFolder, LEAVEY_NEWS_SOURCE } from '../server/leaveyNews'
import { parseCampusCalendarSource, campusCalendarSourceName, CAMPUS_CALENDAR_SOURCE_LABEL } from '../src/model/campusCalendarId'

// Built from the live Career Center 11/13 issue (checked Dec 3): bold linked titles, then pipes between
// the day, the time and the place, no labels.
const ISSUE_URL = 'https://www.scu.edu/business/undergraduates/news/2026-2027/career-center-1113-issue-.html'
const ISSUE = `<html><head><title>Career Center 11/13 Issue - Leavey School of Business - Santa Clara University</title></head><body>
<nav><a href="/business/">Leavey</a></nav>
<h1>Career Center 11/13 Issue</h1>
<h2>Workshops and Advising</h2>
<p><a href="https://app.joinhandshake.com/e/1"><strong>Drop-In Resume Refresh</strong></a> | every Wednesday | 11:30 AM - 12:30 PM | Benson Indoor Lobby</p>
<p><a href="https://app.joinhandshake.com/e/2"><strong>Career Advice Support Hour (CASH) - Week 9</strong></a> | Wednesday, 11/18 | 3 - 4 PM | Lucas Hall Lobby</p>
<p>Drop in for help with LinkedIn and job fair prep.</p>
<h2>Employer Events</h2>
<ul>
<li><a href="https://app.joinhandshake.com/e/3"><strong>Getting to Know Chevron: Discover Corporate Affairs</strong></a>: Tues, 11/17 | 3 - 5:30 PM | Virtual</li>
<li><a href="https://app.joinhandshake.com/e/4"><strong>UMA&#39;s Alumni Speaker Panel</strong></a>: Thurs, 11/19 | 6 - 7:30 PM | Lucas 107</li>
<li><strong>Wrong weekday</strong>: Mon, 11/19 | 6 - 7 PM | Lucas 107</li>
<li><strong>No time yet</strong>: Fri, 11/20 | Lucas 107</li>
</ul>
<p>Free dinner for students who RSVP.</p>
<p>The Authentic Connections event is on February 11, 2027, 4-7 p.m. at the Locatelli Center.</p>
</body></html>`

const INDEX_URL = 'https://www.scu.edu/business/undergraduates/news/2026-2027/'
const INDEX = `<ul>
<li><a href="/business/undergraduates/news/2026-2027/career-center-1113-issue-.html">Career Center 11/13 Issue</a></li>
<li><a href="career-center-1113-issue-.html#top">Same issue again</a></li>
<li><a href="/business/undergraduates/news/2026-2027/ciocca-center-1030-issue.html">Ciocca Center 10/30 Issue</a></li>
<li><a href="/business/undergraduates/news/2025-2026/old-issue.html">Last year</a></li>
<li><a href="https://evil.example.com/business/undergraduates/news/2026-2027/x.html">Elsewhere</a></li>
<li><a href="/business/undergraduates/">Undergraduates home</a></li>
</ul>`

const NOW = new Date('2026-11-16T18:00:00Z')

describe('Leavey undergraduate newsletter', () => {
  it('finds the school-year folder from the date', () => {
    expect(schoolYearFolder(new Date('2026-12-03T18:00:00Z'))).toBe('2026-2027')
    expect(schoolYearFolder(new Date('2027-03-03T18:00:00Z'))).toBe('2026-2027')
    expect(schoolYearFolder(new Date('2027-09-03T18:00:00Z'))).toBe('2027-2028')
    expect(leaveyIndexUrl(NOW)).toBe(INDEX_URL)
  })

  it('follows only this year\'s issue pages on scu.edu, once each', () => {
    expect(issueLinks(INDEX, INDEX_URL)).toEqual([ISSUE_URL, 'https://www.scu.edu/business/undergraduates/news/2026-2027/ciocca-center-1030-issue.html'])
  })

  it('reads the newest ten issues: the index lists oldest first', () => {
    const many = Array.from({ length: 14 }, (_, i) => `<a href="/business/undergraduates/news/2026-2027/issue-${i}.html">${i}</a>`).join('')
    const links = issueLinks(many, INDEX_URL)
    expect(links).toHaveLength(10)
    expect(links[0]).toMatch(/issue-4\.html$/)
    expect(links[9]).toMatch(/issue-13\.html$/)
  })

  it('puts the year on a date only when the printed weekday agrees', () => {
    expect(issueDate('Wednesday', 11, 18, '2026-2027')).toBe('2026-11-18')
    expect(issueDate('Thurs', 2, 11, '2026-2027')).toBe('2027-02-11')
    expect(issueDate('Mon', 11, 19, '2026-2027')).toBeNull()
    expect(issueDate('Mon', 2, 30, '2026-2027')).toBeNull()
  })

  it('reads dated pipe lines and leaves weekly, online, timeless and mismatched ones alone', () => {
    const found = issueEvents(ISSUE, '2026-2027')
    expect(found.map(f => [f.title, f.date, f.start, f.end, f.place])).toEqual([
      ['Career Advice Support Hour (CASH) - Week 9', '2026-11-18', '15:00', '16:00', 'Lucas Hall Lobby'],
      ["UMA's Alumni Speaker Panel", '2026-11-19', '18:00', '19:30', 'Lucas 107'],
    ])
  })

  it('lists upcoming campus events with the issue as the source link', () => {
    const events = leaveyEventsFromIssues([{ url: ISSUE_URL, html: ISSUE }, { url: ISSUE_URL, html: ISSUE }], NOW)
    expect(events).toHaveLength(2)
    const cash = events[0]!
    expect(cash).toMatchObject({ title: 'Career Advice Support Hour (CASH) - Week 9', hostName: 'Career Center', location: 'Lucas Hall Lobby', date: '2026-11-18', start: '15:00', end: '16:00' })
    expect(cash.description).toContain('Career Center 11/13 Issue')
    expect(cash.description.endsWith(`${CAMPUS_CALENDAR_SOURCE_LABEL}${ISSUE_URL}`)).toBe(true)
    expect(parseCampusCalendarSource(ISSUE_URL)).toBe(ISSUE_URL)
    expect(campusCalendarSourceName(ISSUE_URL)).toBe('Leavey newsletter issue')
    expect(new Set(events.map(e => e.id)).size).toBe(2)
  })

  it('drops events that already happened', () => {
    expect(leaveyEventsFromIssues([{ url: ISSUE_URL, html: ISSUE }], new Date('2026-11-19T18:00:00Z')).map(e => e.date)).toEqual(['2026-11-19'])
    expect(leaveyEventsFromIssues([{ url: ISSUE_URL, html: ISSUE }], new Date('2026-12-03T18:00:00Z'))).toEqual([])
  })

  it('reads the index, then each issue, and survives one bad issue', async () => {
    const asked: string[] = []
    const read = async (url: string) => {
      asked.push(url)
      if (url === INDEX_URL) return INDEX
      if (url === ISSUE_URL) return ISSUE
      throw new Error('404')
    }
    const events = await LEAVEY_NEWS_SOURCE.load(read, NOW)
    expect(asked[0]).toBe(INDEX_URL)
    expect(events.map(e => e.title)).toEqual(['Career Advice Support Hour (CASH) - Week 9', "UMA's Alumni Speaker Panel"])
    await expect(LEAVEY_NEWS_SOURCE.load(async url => { if (url === INDEX_URL) return INDEX; throw new Error('down') }, NOW)).rejects.toThrow()
  })
})
