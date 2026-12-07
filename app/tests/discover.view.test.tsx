// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { DiscoverView, type DiscoverEvent, type DiscoverViewProps, useDiscoverScreen } from '../src/view/DiscoverView'
import { presentDiscover } from '../src/controller/presentScreens'
import { scuCalendarId, SCU_CALENDAR_SOURCE_LABEL } from '../src/model/scuCalendarId'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// The view only draws what the Controller prepares, so every render goes through presentDiscover
// with a fixed clock: Thursday 11/7/2030 at 9:00am.
const NOW = new Date('2030-11-07T09:00:00-08:00')
type Input = Omit<Parameters<typeof presentDiscover>[0], 'events' | 'now'>
const draw = (events: DiscoverEvent[], input: Input = {}, props: Omit<DiscoverViewProps, 'screen'> = {}, now = NOW) =>
  <DiscoverView screen={presentDiscover({ events, now, ...input })} {...props} />
const MountedDiscover = ({ events }: { events: DiscoverEvent[] }) =>
  <DiscoverView screen={useDiscoverScreen({ events })} />

const events: DiscoverEvent[] = [
  {
    id: 'ceramics-1', title: 'Ceramics Workshop', description: 'Try wheel-throwing.',
    hostName: 'SCU Art Club', location: 'Arts Building', date: '2030-11-07',
    start: '14:30', end: '15:30',
  },
  {
    id: 'poetry-2', title: 'Poetry Reading', description: 'An afternoon of new poetry.',
    hostName: 'Student Literary Society', location: 'Library',
    date: '2030-11-07', start: '15:00', end: '16:00',
  },
]

describe('Discover View: draws the Controller screen', () => {
  it('shows actual event fields, displays the selected event, and switches by ID', () => {
    render(draw(events))
    const ticket = () => document.querySelector<HTMLElement>('.sq-flip-back')!
    fireEvent.click(screen.getByRole('button', { name: 'View details for Ceramics Workshop' }))
    expect(within(ticket()).getByRole('heading', { name: 'Ceramics Workshop' })).toBeTruthy()
    expect(within(ticket()).getByText('SCU Art Club')).toBeTruthy()
    expect(within(ticket()).getByText('Try wheel-throwing.')).toBeTruthy()
    expect(within(ticket()).getByText('Arts Building')).toBeTruthy()

    const poetry = screen.getByRole('button', { name: 'View details for Poetry Reading' })
    expect(poetry.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(poetry)
    expect(screen.getByRole('region', { name: 'Poetry Reading' })).toBeTruthy()
    expect(within(ticket()).getByRole('heading', { name: 'Poetry Reading' })).toBeTruthy()
    expect(within(ticket()).getByText('An afternoon of new poetry.')).toBeTruthy()
    expect(within(ticket()).getByText('Student Literary Society')).toBeTruthy()
  })

  it('shows the end time and the length on separate lines in the details ticket', () => {
    render(draw(events))
    fireEvent.click(screen.getByRole('button', { name: 'View details for Ceramics Workshop' }))
    const until = within(screen.getByRole('region', { name: 'Ceramics Workshop' })).getByText(/^until 3:30pm/)
    expect(until.className).toBe('sq-sticker-until')
    const length = within(until).getByText('1 hr')
    expect(length.tagName).toBe('EM')
    expect(until.textContent).not.toContain('·')
  })

  it('links to the official calendar listing that matches the SCU event ID', () => {
    const href = 'https://events.scu.edu/arts-and-sciences/event/510149-student-recital'
    const description = `Registration details on the official listing.${SCU_CALENDAR_SOURCE_LABEL}${href}`
    render(draw([{ ...events[0], id: scuCalendarId(510149), description }]))
    fireEvent.click(screen.getByRole('button', { name: 'View details for Ceramics Workshop' }))
    expect(screen.getByRole('link', { name: 'Official SCU event listing' }).getAttribute('href')).toBe(href)
    expect(screen.getByText('Registration details on the official listing.')).toBeTruthy()
    expect(screen.queryByText(/Source: https:/)).toBeNull()
  })

  it.each([
    [events[0].id, 'https://events.scu.edu/event/510149-recital'],
    [scuCalendarId(510149), 'https://events.scu.edu/event/510150-other-event'],
    [scuCalendarId(510149), 'https://events.scu.edu.example.com/event/510149-recital'],
  ])('keeps an unverified source as plain text for event %s', (id, url) => {
    render(draw([{ ...events[0], id, description: `Event information.${SCU_CALENDAR_SOURCE_LABEL}${url}` }]))
    fireEvent.click(screen.getByRole('button', { name: 'View details for Ceramics Workshop' }))
    expect(screen.queryByRole('link', { name: 'Official SCU event listing' })).toBeNull()
    expect(screen.getByText(/Source: https:/).textContent).toContain(url)
  })

  it('renders missing host/description honestly, and keeps plan controls hidden until integrated', () => {
    render(draw([{ ...events[0], hostName: undefined, description: undefined }]))
    fireEvent.click(screen.getByRole('button', { name: 'View details for Ceramics Workshop' }))
    expect(screen.getAllByText('Host not provided').length).toBeGreaterThan(0)
    expect(screen.getByText('No description was provided.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Plan to attend/i })).toBeNull()
    expect(screen.queryByRole('link', { name: 'My Schedule' })).toBeNull()
  })

  it('does not conflate duplicate titles with event identity when planning', () => {
    const onPlan = vi.fn()
    render(draw([events[0], { ...events[0], id: 'another-ceramics', location: 'Studio 12' }], { plannedIds: ['ceramics-1'] }, { onPlan }))
    // Same title and time: the Controller orders them by ID, so 'another-ceramics' comes first.
    const choices = screen.getAllByRole('button', { name: 'View details for Ceramics Workshop' })
    expect(choices).toHaveLength(2)
    fireEvent.click(choices[1])
    expect(screen.getByRole('button', { name: 'In My Schedule' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(choices[0])
    fireEvent.click(screen.getByRole('button', { name: '+ Plan to attend' }))
    expect(onPlan).toHaveBeenCalledTimes(1)
    expect(onPlan).toHaveBeenCalledWith('another-ceramics')
  })

  it('has clear empty, loading, and error states without placeholder events', () => {
    const { rerender } = render(draw([], {}, { routes: { post: '/post' } }))
    expect(screen.getByText('No events to show yet.')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Post an event' }).some(link => link.getAttribute('href') === '/post')).toBe(true)
    expect(screen.queryByRole('button', { name: /View details for/ })).toBeNull()

    rerender(draw([], { loading: true }))
    expect(screen.getByRole('status').textContent).toContain('Loading campus events')

    const retry = vi.fn()
    rerender(draw([], { error: 'The network is unavailable.' }, { onRetry: retry }))
    expect(screen.getByRole('alert').textContent).toContain('network is unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('announces filtered event counts, including when no events match', () => {
    const mixedEvents = [
      ...events,
      { ...events[0], id: 'basketball-3', title: 'Basketball match' },
    ]
    const { rerender } = render(draw(mixedEvents))
    const resultsHeading = () => document.getElementById('sq-events-heading')!

    expect(resultsHeading().getAttribute('aria-live')).toBe('polite')
    expect(resultsHeading().getAttribute('aria-atomic')).toBe('true')
    expect(resultsHeading().textContent).toBe('Coming up, 3 events')

    rerender(draw(mixedEvents, { category: 'sports' }))
    expect(resultsHeading().textContent).toBe('Coming up, 1 event')

    rerender(draw(mixedEvents, { category: 'wellness' }))
    expect(resultsHeading().textContent).toBe('Coming up, 0 events')
  })

  it('uses real navigation links only when routes exist: Discover, My Schedule and Post', () => {
    render(draw(events, { plannedIds: ['poetry-2'] }, { routes: { discover: '/discover', schedule: '/schedule', post: '/post' } }))
    const nav = screen.getByRole('navigation', { name: 'SideQuest primary' })
    // The tab no longer counts plans (owner decision, Nov 25); it badges clashes only.
    expect(within(nav).getAllByRole('link').map(link => link.textContent)).toEqual(['Discover', 'My Schedule', 'Post an event'])
    expect(within(nav).getByRole('link', { name: 'Discover' }).getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link', { name: /My Schedule/ }).getAttribute('href')).toBe('/schedule')
    expect(within(nav).getByRole('link', { name: /Post an event/ }).getAttribute('href')).toBe('/post')
    expect(within(nav).queryByRole('link', { name: 'Find a time' })).toBeNull()
  })

  it('closes a removed selection instead of opening a different event', () => {
    const { rerender } = render(draw(events))
    fireEvent.click(screen.getByRole('button', { name: 'View details for Poetry Reading' }))
    rerender(draw([events[0]]))
    expect(screen.queryByRole('region', { name: 'Poetry Reading' })).toBeNull()
    expect(screen.getByRole('button', { name: 'View details for Ceramics Workshop' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Ceramics Workshop' })).toBeNull()
  })

  it('groups the upcoming list under one heading per day, labelled from the clock', () => {
    const later = { ...events[1], id: 'poetry-3', date: '2030-11-09' }
    const tomorrow = { ...events[0], id: 'ceramics-4', date: '2030-11-08' }
    const { rerender } = render(draw([events[0], events[1], tomorrow, later]))
    expect(screen.getAllByRole('heading', { level: 3 }).filter(h => h.classList.contains('sq-day')).map(h => h.textContent)).toEqual([
      'TODAYThursday, 11/7/2030',
      'TOMORROWFriday, 11/8/2030',
      'SATSaturday, 11/9/2030',
    ])
    expect(within(screen.getByRole('region', { name: 'Thursday, 11/7/2030' })).getAllByRole('button')).toHaveLength(2)
    expect(screen.getByRole('heading', { name: 'Coming up, 4 events' })).toBeTruthy()

    // Same data, the next evening: Thursday's events have ended and Friday is today.
    rerender(draw([events[0], events[1], tomorrow, later], {}, {}, new Date('2030-11-08T18:00:00-08:00')))
    expect(screen.getAllByRole('heading', { level: 3 }).filter(h => h.classList.contains('sq-day')).map(h => h.textContent)).toEqual(['TOMORROWSaturday, 11/9/2030'])
  })

  it('removes an event that expires while Discover remains mounted', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2030-11-07T09:59:45-08:00'))
    const expiring = {
      ...events[0],
      id: 'expiring-ceramics',
      title: 'Ends at ten',
      start: '09:00',
      end: '10:00',
    }

    render(<MountedDiscover events={[expiring]} />)
    expect(screen.getByRole('button', { name: 'View details for Ends at ten' })).toBeTruthy()

    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })

    expect(screen.queryByRole('button', { name: 'View details for Ends at ten' })).toBeNull()
    expect(screen.getByText('No events to show yet.')).toBeTruthy()
  })

  it('marks planned events, how long each runs, and what is happening right now', () => {
    render(draw(events, { plannedIds: ['poetry-2'] }, { onPlan: vi.fn() }, new Date('2030-11-07T14:40:00-08:00')))
    const poetry = screen.getByRole('button', { name: 'View details for Poetry Reading' })
    // Planned events carry one stylised tick, named for screen readers.
    expect(within(poetry).getByRole('img', { name: 'In My Schedule' })).toBeTruthy()
    expect(within(poetry).getByText('1 hr')).toBeTruthy()
    expect(within(poetry).getByText('Starts in 20 min')).toBeTruthy()
    const ceramics = screen.getByRole('button', { name: 'View details for Ceramics Workshop' })
    expect(within(ceramics).queryByRole('img', { name: 'In My Schedule' })).toBeNull()
    expect(within(ceramics).getByText('2:30').textContent).toBe('2:30pm')
    expect(within(ceramics).getByText('to 3:30pm')).toBeTruthy()
    // Happening now: a painted NOW mark with the end time beside it.
    // Live like a recording light: a pulsing dot, "Now", and when it ends.
    expect(within(ceramics).getByText(/Now/).closest('.sq-live-now')?.textContent).toBe('Happening Now · until 3:30pm')
  })

  it('shows the free-time row only when wired, and shows only events that fully fit', () => {
    const { rerender } = render(draw(events))
    expect(screen.queryByRole('search', { name: 'When are you free?' })).toBeNull()

    const onChange = vi.fn()
    const window = { date: '2030-11-07', start: '14:00', end: '15:45' }
    rerender(draw(events, { freeWindow: window }, { onFreeWindowChange: onChange }))
    const row = screen.getByRole('search', { name: 'When are you free?' })
    expect((within(row).getByLabelText('Free on') as HTMLInputElement).value).toBe('2030-11-07')
    expect(within(row).getByRole('status').textContent).toBe('1 fit')
    const ceramics = screen.getByRole('button', { name: 'View details for Ceramics Workshop' })
    // The fit mark replaced the "Fits your free time" line: one bar, a few words, said once.
    expect(within(ceramics).queryByText('Fits your free time')).toBeNull()
    const mark = within(ceramics).getByRole('img', { name: 'Fits your free time, 2–3:45pm, with 45 min spare.' })
    expect(mark.textContent).toBe('45 min spare')
    expect(ceramics.getAttribute('aria-describedby')).toBe(mark.id)
    expect(screen.queryByRole('button', { name: 'View details for Poetry Reading' })).toBeNull()

    fireEvent.change(within(row).getByLabelText('until'), { target: { value: '16:00' } })
    expect(onChange).toHaveBeenLastCalledWith({ ...window, end: '16:00' })
    fireEvent.click(within(row).getByRole('button', { name: '✕ Clear' }))
    expect(onChange).toHaveBeenLastCalledWith({ date: '', start: '', end: '' })

    rerender(draw(events, { freeWindow: { ...window, end: '13:00' } }, { onFreeWindowChange: onChange }))
    expect(screen.getByRole('alert').textContent).toContain('end time later')
    expect(screen.getByRole('button', { name: 'View details for Poetry Reading' }).className).not.toContain('sq-stub-dim')
  })

  it('explains partial filters accessibly and restores the catalog after no matches', () => {
    const onChange = vi.fn()
    const { rerender } = render(draw(events, { freeWindow: { date: '2030-11-07', start: '', end: '' } }, { onFreeWindowChange: onChange }))
    const hint = screen.getByText('Showing all upcoming events. Complete the date and both times to filter.')
    expect(screen.getByLabelText('Free on').getAttribute('aria-describedby')).toBe(hint.id)
    expect(screen.getByRole('button', { name: 'View details for Poetry Reading' })).toBeTruthy()
    rerender(draw(events, { freeWindow: { date: '2030-11-07', start: '01:00', end: '02:00' } }, { onFreeWindowChange: onChange }))
    expect(screen.getByText('No events fit this window.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'View details for Poetry Reading' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show all events' }))
    expect(onChange).toHaveBeenLastCalledWith({ date: '', start: '', end: '' })
    rerender(draw(events, { freeWindow: onChange.mock.calls.at(-1)![0] }, { onFreeWindowChange: onChange }))
    expect(screen.getByRole('button', { name: 'View details for Poetry Reading' })).toBeTruthy()
  })

  it('opens an inline ticket when picked and restores focus on close', () => {
    render(draw(events))
    expect(screen.queryByRole('complementary')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'View details for Poetry Reading' }))
    const card = screen.getByRole('region', { name: 'Poetry Reading' })
    fireEvent.click(within(card).getByRole('button', { name: 'Close details' }))
    expect(screen.queryByRole('region', { name: 'Poetry Reading' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'View details for Poetry Reading' }))
  })

  it('closes the phone sheet when its event disappears while other listings remain', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const { rerender } = render(draw(events))
    fireEvent.click(screen.getByRole('button', { name: 'View details for Poetry Reading' }))
    expect(screen.getByRole('dialog', { name: 'Poetry Reading' })).toBeTruthy()

    rerender(draw([events[0]]))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'View details for Ceramics Workshop' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Coming up, 1 event' }))
  })
})
