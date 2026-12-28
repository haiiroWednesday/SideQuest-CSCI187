// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { presentBrowseDetail, type ScreenEvent } from '../src/controller/presentScreens'
import { scuCalendarId } from '../src/model/scuCalendarId'
import { campusCalendarId } from '../src/model/campusCalendarId'
import { EventDetailContent } from '../src/view/EventDetailContent'
import { QuietContext } from '../src/view/quietContext'

const now = new Date('2026-12-05T09:00:00-08:00')
const official = 'https://events.scu.edu/center-for-spirituality-and-faith/event/323644-10am-mass'
const athletics = 'https://santaclarabroncos.com/calendar.aspx?game_id=123'
const post: ScreenEvent = {
  id: '11111111-1111-4111-8111-111111111111', title: 'Campus gathering',
  hostName: 'Campus host', location: 'Mission Church', description: 'Everyone welcome.',
  date: '2026-12-06', start: '10:00', end: '11:00',
}
const listing = { ...post, id: scuCalendarId(323644), title: '10AM Mass', description: post.description + '\nSource: ' + official }
const other = { ...post, id: campusCalendarId('abcdef123456'), description: post.description + '\nCalendar: ' + athletics }
const renderCard = (event: ScreenEvent, quiet: boolean, planned = false) => {
  const stub = presentBrowseDetail(event, planned ? [event.id] : [], now)
  return render(<QuietContext.Provider value={quiet}>
    <EventDetailContent selected={stub} verified={{ id: event.id, status: 'ready', stub }}
      planningBlocked={false} onClose={() => {}} />
  </QuietContext.Provider>)
}
afterEach(cleanup)

describe('source provenance in shared event details', () => {
  it('keeps the ticket artwork and heading mounted while the source is checked, with planning held', () => {
    const stub = presentBrowseDetail(listing, [], now)
    const card = (ready: boolean) => <QuietContext.Provider value={true}>
      <EventDetailContent selected={stub} planningBlocked={false} onClose={() => {}} onPlan={() => {}}
        verified={ready ? { id: stub.id, status: 'ready', stub } : { id: stub.id, status: 'loading' }} />
    </QuietContext.Provider>
    const { container, rerender } = render(card(false))
    const art = container.querySelector('.sq-quiet-pic')
    const heading = screen.getByRole('heading', { name: listing.title })
    expect(art).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Plan it' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Official SCU event listing' })).toBeNull()
    rerender(card(true))
    expect(container.querySelector('.sq-quiet-pic')).toBe(art)
    expect(screen.getByRole('heading', { name: listing.title })).toBe(heading)
    expect(screen.getByRole('button', { name: 'Plan it' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Official SCU event listing' })).toBeTruthy()
  })

  it.each([false, true])('preserves the SCU source link and attribution (quiet=%s)', quiet => {
    renderCard(listing, quiet)
    const anchor = screen.getByRole('link', { name: 'Official SCU event listing' })
    expect(anchor.getAttribute('href')).toBe(official)
    expect(anchor.getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByText(/From SCU's events calendar/)).toBeTruthy()
    expect(screen.queryByText('Posted by the host')).toBeNull()
    expect(screen.getByText('Everyone welcome.')).toBeTruthy()
  })

  it.each([false, true])('labels a planned independent listing by its real source (quiet=%s)', quiet => {
    renderCard(other, quiet, true)
    expect(screen.getByRole('link', { name: 'Bronco Athletics game page' }).getAttribute('href')).toBe(athletics)
    expect(screen.getByText(/From a public campus listing/)).toBeTruthy()
    expect(screen.queryByText('Posted by the host')).toBeNull()
  })

  it('does not promote a student-authored description to official provenance', () => {
    renderCard({ ...post, description: listing.description }, true)
    expect(screen.getByText('Posted by the host')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Official SCU event listing' })).toBeNull()
  })

  it.each([
    { ...listing, description: post.description + '\nSource: https://events.scu.edu/event/12345-wrong' },
    { ...listing, description: post.description + '\nSource: https://events.scu.edu.example.org/event/323644-fake' },
    { ...other, description: post.description + '\nCalendar: javascript:alert(1)' },
  ])('never links an unverified source, even for a reserved listing ID', event => {
    const stub = presentBrowseDetail(event, [], now)
    expect(stub.sourceUrl).toBeUndefined()
    expect(stub.sourceText).not.toBe('Posted by the host')
    expect(stub.description).toBe(event.description)
  })
})
