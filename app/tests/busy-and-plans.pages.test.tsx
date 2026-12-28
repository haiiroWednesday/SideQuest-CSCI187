// @vitest-environment jsdom
// Discover and My Schedule read one source of busy time, say only real free time, and every
// change a student makes to plans or busy time reports itself in a toast with Undo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createGoogleClient, GOOGLE_OFF } from '../src/controller/googleClient'
import { createMemoryPersonalTables, type BusyRange } from '../src/model/personalData'
import App from '../src/App'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'
import { PLANNED_IDS_KEY } from '../src/model/schedule'
import { presentSchedule } from '../src/controller/presentSchedule'
import { ToastStack } from '../src/view/Toasts'
import { useSharedSchedule } from '../src/view/useSharedSchedule'
import { renderHook } from '@testing-library/react'

// Friday 8 November 2030, 10:00 in Santa Clara.
const now = () => new Date('2030-11-08T10:00:00-08:00')
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const ev = (n: number, title: string, start: string, end: string, date = '2030-11-08'): CampusEvent =>
  ({ id: id(n), title, hostName: 'Club', description: 'x', location: 'Benson', date, start, end })
const ceramics = ev(1, 'Ceramics', '14:00', '15:00')
const choir = ev(2, 'Choir', '14:30', '15:30')
const film = ev(3, 'Film night', '18:00', '19:00')
const brunch = ev(4, 'Brunch', '09:00', '10:00', '2030-11-09')
const hike = ev(5, 'Hike', '16:00', '17:00', '2030-11-09')
const events = [ceramics, choir, film, brunch, hike]
const port = (): EventCatalogPort => ({
  create: vi.fn(), listUpcoming: vi.fn(async () => events), getById: vi.fn(async x => events.find(e => e.id === x) ?? null),
})
const planned = (...ids: string[]) => localStorage.setItem(PLANNED_IDS_KEY, JSON.stringify(ids))
const go = async (hash: string) => { await act(async () => { location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')) }) }
const plannedIds = () => JSON.parse(localStorage.getItem(PLANNED_IDS_KEY) ?? '[]') as string[]

/** Types a busy time under "Edit busy times" (the "Mark busy" shortcut on free slips was cut on Nov 27). */
const busy3to6 = async () => {
  const edit = await screen.findByRole('button', { name: /^Edit busy times$/ })
  if (edit.getAttribute('aria-expanded') !== 'true') fireEvent.click(edit)
  const pick = (label: RegExp, hour: string) => {
    fireEvent.click(screen.getByRole('button', { name: label }))
    const pop = screen.getAllByRole('dialog').at(-1)!
    fireEvent.click(within(pop).getByRole('button', { name: hour }))
    fireEvent.click(within(pop).getByRole('button', { name: ':00' }))
  }
  pick(/^Busy from, /, '3pm'); pick(/^until, /, '6pm')
  fireEvent.click(screen.getByRole('button', { name: /^Add( another)?$/ }))
}

beforeEach(() => { localStorage.clear(); location.hash = '#discover' })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Discover: showing all events and clearing busy time are two different things', () => {
  it('turning "Fits my free time" off keeps busy time; "Clear busy time" says so and offers Undo', async () => {
    planned(ceramics.id, film.id)
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    // Typed times and the list of busy times open from one line under the week, in My Schedule (Nov 28).
    await go('#schedule')
    await busy3to6()
    const editBusy = () => fireEvent.click(screen.getByRole('button', { name: /^Edit busy times$/ }))
    expect(screen.getByRole('button', { name: 'Free again 3–6pm' })).toBeTruthy()
    // The free-time filter is a chip beside the kinds on the Events step (C5, Nov 27).
    await go('#discover/events')
    fireEvent.click(screen.getByRole('button', { name: 'Fits my free time' }))
    await go('#schedule')
    editBusy()
    expect(screen.getByRole('button', { name: 'Free again 3–6pm' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear busy time' }))
    expect(screen.queryByRole('button', { name: 'Free again 3–6pm' })).toBeNull()
    const toast = screen.getByText('Busy time cleared.').closest('.sq-toast') as HTMLElement
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }))
    if (!screen.queryByRole('button', { name: 'Free again 3–6pm' })) editBusy()
    expect(screen.getByRole('button', { name: 'Free again 3–6pm' })).toBeTruthy()
  })
})

describe('Undo of busy time', () => {
  it('restores cleared time without removing a later unrelated busy interval', async () => {
    planned(ceramics.id)
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    await go('#schedule')
    await busy3to6()
    fireEvent.click(screen.getByRole('button', { name: 'Clear busy time' }))
    const toast = screen.getByText('Busy time cleared.').closest('.sq-toast') as HTMLElement
    const edit = screen.getByRole('button', { name: /^Edit busy times$/ })
    if (edit.getAttribute('aria-expanded') !== 'true') fireEvent.click(edit)
    const pick = (label: RegExp, hour: string) => {
      fireEvent.click(screen.getByRole('button', { name: label }))
      const pop = screen.getAllByRole('dialog').at(-1)!
      fireEvent.click(within(pop).getByRole('button', { name: hour }))
      fireEvent.click(within(pop).getByRole('button', { name: ':00' }))
    }
    pick(/^Busy from, /, '11am')
    pick(/^until, /, '12pm')
    fireEvent.click(screen.getByRole('button', { name: /^Add( another)?$/ }))
    fireEvent.click(within(toast).getByRole('button', { name: 'Undo' }))
    expect(screen.getByRole('button', { name: 'Free again 3–6pm' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Free again 11am–12pm' })).toBeTruthy()
  })

  it('clears the previous account’s busy-time Undo when the account changes', async () => {
    const tables = createMemoryPersonalTables()
    const first = tables.forUser(id(8)), second = tables.forUser(id(9))
    await first.addBusy({ date: '2030-11-08', start: '15:00', end: '18:00', source: 'typed' })
    const connection = { catalog: port(), shared: true }
    const app = (personalStore: typeof first) => <App catalog={connection} quiet now={now} personalStore={personalStore} />
    const { rerender } = render(app(first))
    await go('#schedule')
    // The trail only labels a busy interval between planned events. This account has no
    // plans; verify its loaded interval in the actual editor before clearing it.
    const edit = await screen.findByRole('button', { name: /^Edit busy times$/ })
    if (edit.getAttribute('aria-expanded') !== 'true') fireEvent.click(edit)
    await screen.findByRole('button', { name: 'Free again 3–6pm' })
    fireEvent.click(screen.getByRole('button', { name: 'Clear busy time' }))
    await waitFor(async () => expect(await first.listBusy()).toEqual([]))
    expect(screen.getByText('Busy time cleared.')).toBeTruthy()
    rerender(app(second))
    await waitFor(() => expect(screen.queryByText('Busy time cleared.')).toBeNull())
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(await first.listBusy()).toEqual([])
    expect(await second.listBusy()).toEqual([])
  })
})

describe('My Schedule reads the busy time marked on its own week', () => {
  it('names the hidden early hours explicitly and toggles the actual calendar rows', async () => {
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    await go('#schedule')
    const show = await screen.findByRole('button', { name: 'Show midnight to 7am' })
    expect(show.getAttribute('aria-pressed')).toBe('false')
    expect(document.querySelector('.sq-wk-night')).toBeNull()
    fireEvent.click(show)
    const hide = screen.getByRole('button', { name: 'Hide midnight to 7am' })
    expect(hide.getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('.sq-wk-night')).not.toBeNull()
    fireEvent.click(hide)
    expect(screen.getByRole('button', { name: 'Show midnight to 7am' }).getAttribute('aria-pressed')).toBe('false')
    expect(document.querySelector('.sq-wk-night')).toBeNull()
  })

  it('distinguishes account-synced student-post plans from device-only campus listings', async () => {
    const store = createMemoryPersonalTables().forUser(id(9))
    render(<App catalog={{ catalog: port(), shared: true }} quiet personalStore={store} now={now} />)
    await go('#schedule')
    expect(await screen.findByText('Busy time and student-post plans sync. Campus listing plans stay on this device.')).toBeTruthy()
    expect(screen.queryByText('Saved to your account')).toBeNull()
    cleanup()
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    expect(await screen.findByText('Saved on this device')).toBeTruthy()
  })

  it('shows it under its day and never offers "free" over it', async () => {
    planned(ceramics.id, film.id)
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    await go('#schedule')
    expect(await screen.findByText('3 hr free →')).toBeTruthy()
    await busy3to6()
    expect(await screen.findByText('Busy 3–6pm')).toBeTruthy()
    expect(screen.queryByText(/hr free →/)).toBeNull()
  })

  it('"free" under a later day opens Discover on that day', async () => {
    planned(brunch.id, hike.id)
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    await go('#schedule')
    // The timeline shows the day opened in the week (Nov 28): open Saturday there first.
    fireEvent.click(await screen.findByRole('button', { name: /^Sat\s*9/ }))
    const link = await screen.findByText('6 hr free →')
    expect(link.getAttribute('href')).toBe('#discover/2030-11-09')
    // Discover is the events list now: the link lands there, and the week keeps that day open in My Schedule.
    await go('#discover/2030-11-09')
    expect(await screen.findByRole('heading', { level: 1, name: 'Discover' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Filter by date, Nov 9' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: /View details for Brunch/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /View details for Ceramics/ })).toBeNull()
    await go('#schedule')
    expect(await screen.findByRole('button', { pressed: true, name: /^Sat\s*9/ })).toBeTruthy()
  })
})

describe('Google busy import through My Schedule', () => {
  it('flags a planned event crossing into an imported window and allows an exact boundary', () => {
    const event = ev(7, 'Ends at busy start', '13:00', '13:47')
    const schedule = presentSchedule({
      ids: [ceramics.id, event.id], missingIds: [],
      entries: [event, ceramics].map(e => ({ event: { ...e, host: e.hostName }, conflict: null })),
      importedBusyWindows: [{ id: id(8), date: event.date, start: '13:47', end: '14:52', source: 'calendar' }],
    }, now())
    const plans = schedule.days[0].events
    expect(plans.find(p => p.id === ceramics.id)?.overlap?.text).toMatch(/Google Calendar/)
    expect(plans.find(p => p.id === event.id)?.overlap).toBeNull()
  })

  it('refreshes one exact account interval on both pages and clears it on disconnect', async () => {
    const store = createMemoryPersonalTables().forUser(id(9))
    const row: BusyRange = { id: id(8), source: 'calendar', date: '2030-11-08', start: '13:47', end: '14:52' }
    let saved: BusyRange[] = []
    vi.spyOn(store, 'listBusy').mockImplementation(async () => [...saved])
    const add = vi.spyOn(store, 'addBusy')
    const google = createGoogleClient(async () => null)
    vi.spyOn(google, 'status').mockResolvedValue({ ...GOOGLE_OFF, calendar: { enabled: true, connected: true, exportEnabled: false } })
    const bring = vi.spyOn(google, 'importBusy').mockImplementation(async () => { saved = [row]; return [row] })
    vi.spyOn(google, 'disconnect').mockImplementation(async () => { saved = []; return { connected: false, revocationConfirmed: true } })
    render(<App catalog={{ catalog: port(), shared: true }} personalStore={store} googleClient={google} now={now} />)
    const open = async () => {
      await go('#schedule')
      fireEvent.click(await screen.findByRole('button', { name: /^Edit busy times$/ }))
      fireEvent.click(await screen.findByRole('button', { name: /Bring in a week/ }))
    }
    await open()
    for (let n = 0; n < 2; n++) {
      const button = await screen.findByRole('button', { name: 'Bring in this week' })
      fireEvent.click(button)
      await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false))
    }
    expect(bring).toHaveBeenCalledTimes(2)
    expect(bring).toHaveBeenCalledWith('2030-11-08', '2030-11-14')
    expect(within(screen.getByRole('list', { name: 'Imported Google busy times' })).getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText('13:47–14:52')).toBeTruthy()
    await go('#discover')
    expect(screen.queryByRole('button', { name: 'View details for Ceramics' })).toBeNull()
    expect(await screen.findByRole('button', { name: 'View details for Film night' })).toBeTruthy()
    await go('#schedule')
    expect(await screen.findByText('Nothing planned yet.')).toBeTruthy()

    await go('#discover')
    await open()
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Disconnect Google' })).getByRole('button', { name: 'Disconnect' }))
    expect(await screen.findByText('Google is disconnected.')).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Imported Google busy times' })).toBeNull()
    await go('#discover')
    expect(await screen.findByRole('button', { name: 'View details for Ceramics' })).toBeTruthy()
    await go('#schedule')
    expect(screen.queryByRole('region', { name: 'Google Calendar busy times' })).toBeNull()
    expect(add).not.toHaveBeenCalled()
  })
})

describe('plan changes report themselves with Undo', () => {
  it('Remove names the plan and Undo brings it back', async () => {
    planned(ceramics.id, film.id)
    location.hash = '#schedule'
    render(<App catalog={{ catalog: port(), shared: true }} now={now} />)
    fireEvent.click((await screen.findAllByRole('button', { name: 'Remove Ceramics from plans' }))[0])
    const toast = (await screen.findByText('Removed “Ceramics” from My Schedule.')).closest('.sq-toast') as HTMLElement
    expect(plannedIds()).toEqual([film.id])
    await act(async () => { fireEvent.click(within(toast).getByRole('button', { name: 'Undo' })) })
    await waitFor(() => expect(plannedIds().sort()).toEqual([ceramics.id, film.id].sort()))
  })

  it('"Keep this one" names every plan removed in one toast, with Undo', async () => {
    planned(ceramics.id, choir.id)
    location.hash = '#schedule'
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    fireEvent.click(await screen.findByRole('button', { name: /^1 clash/ }))
    // jsdom has no showModal, so the sheet's dialog stays closed to the accessibility tree.
    fireEvent.click(screen.getByRole('button', { name: /^Keep this one ?: Ceramics,/, hidden: true }))
    const toast = (await screen.findByText('Removed “Choir” from My Schedule.')).closest('.sq-toast') as HTMLElement
    expect(plannedIds()).toEqual([ceramics.id])
    await act(async () => { fireEvent.click(within(toast).getByRole('button', { name: 'Undo' })) })
    await waitFor(() => expect(plannedIds().sort()).toEqual([ceramics.id, choir.id].sort()))
  })

  it('a planned event can be removed from its open card on Discover', async () => {
    planned(film.id)
    render(<App catalog={{ catalog: port(), shared: true }} now={now} />)
    fireEvent.click(await screen.findByRole('button', { name: 'View details for Film night' }))
    const remove = await screen.findByRole('button', { name: 'Remove Film night from My Schedule' })
    await act(async () => { fireEvent.click(remove) })
    expect(await screen.findByText('Removed “Film night” from My Schedule.')).toBeTruthy()
    expect(plannedIds()).toEqual([])
  })

  it('Plan all says how many were added, and its Undo takes them all back', async () => {
    const catalog = port()
    const { result } = renderHook(() => useSharedSchedule(catalog))
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => { await result.current.addMany([ceramics.id, film.id]) })
    expect(result.current.message).toBe('2 plans added.')
    expect(result.current.change).toMatchObject({ kind: 'added', ids: [ceramics.id, film.id] })
    await act(async () => { await result.current.removeMany(result.current.change!.ids) })
    expect(plannedIds()).toEqual([])
    expect(result.current.message).toBe('Removed “Ceramics” and “Film night” from My Schedule.')
  })

  it('a clash warning stays until closed', () => {
    render(<ToastStack toasts={[{ key: 'w', tone: 'warning', text: 'Schedule overlap', undo: () => {} }]} />)
    expect(document.querySelector('.sq-toast-timer')).toBeNull()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
  })
})

describe('clash count and overlap length', () => {
  const study = ev(6, 'Study Jam', '10:00', '12:00')
  const pottery = ev(7, 'Ceramics Workshop', '10:00', '11:00')
  const poetry = ev(8, 'Poetry Reading', '10:30', '11:30')
  const input = {
    ids: [study.id, pottery.id, poetry.id], missingIds: [],
    entries: [{ event: study, conflict: pottery }, { event: pottery, conflict: study }, { event: poetry, conflict: study }],
  }
  it('counts clashes, not plans', () => {
    const day = presentSchedule(input, new Date('2030-11-08T08:00:00-08:00')).days[0]
    expect(day.clashText).toBe('1 clash')
  })
  it('the card and the clash sheet say the same overlap for every plan', () => {
    const day = presentSchedule(input, new Date('2030-11-08T08:00:00-08:00')).days[0]
    const sheet = new Map(day.clashes[0].plans.map(p => [p.id, p.overlapText.replace(/ overlap$/, '')]))
    for (const stub of day.events) expect(stub.overlap?.text.endsWith(`by ${sheet.get(stub.id)}`)).toBe(true)
    expect(sheet.get(study.id)).toBe('1 hr 30 min')
  })
})

describe('the My Schedule tab and header', () => {
  it('badges clashes only, with a spoken label, and nothing when there are none', async () => {
    planned(ceramics.id, choir.id, film.id)
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    const tab = await screen.findByRole('link', { name: 'My Schedule, 1 clash' })
    expect(tab.querySelector('.sq-badge-clash')?.textContent).toBe('1')
    cleanup()
    planned(ceramics.id, film.id)
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    const plain = await screen.findByRole('link', { name: 'My Schedule' })
    await waitFor(() => expect(screen.getAllByText('Ceramics').length).toBeGreaterThan(0))
    expect(plain.querySelector('.sq-badge')).toBeNull()
  })
  it('My Schedule no longer shows a big "planned" count', async () => {
    planned(ceramics.id, film.id)
    location.hash = '#schedule'
    render(<App catalog={{ catalog: port(), shared: true }} quiet now={now} />)
    await screen.findByText('3 hr free →')
    expect(screen.queryByText('planned')).toBeNull()
  })
})

describe('Connect Google Calendar from the welcome sheet, signed in', () => {
  // Dec 3 live demo: the sheet's Google answer jumped to My Schedule but the Google panel sat inside the closed
  // "Edit busy times" section, so nothing showed. It must land on the open panel with the blue link ready.
  it('opens My Schedule on the Google panel, ready to connect', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    const store = createMemoryPersonalTables().forUser(id(9))
    const google = createGoogleClient(async () => 'session')
    vi.spyOn(google, 'status').mockResolvedValue({ ...GOOGLE_OFF, calendar: { enabled: true, connected: false, exportEnabled: false } })
    vi.spyOn(google, 'connectUrl').mockResolvedValue('https://accounts.google.com/o/oauth2/v2/auth?x=1')
    render(<App catalog={{ catalog: port(), shared: true }} personalStore={store} googleClient={google} now={now} quiet signedIn />)
    const sheet = await screen.findByRole('dialog', { name: 'When are you busy?' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Connect Google Calendar' }))
    await waitFor(() => expect(location.hash).toBe('#schedule'))
    expect(await screen.findByRole('heading', { name: 'Google Calendar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Edit busy times$/ }).getAttribute('aria-expanded')).toBe('true')
    const link = await screen.findByRole('link', { name: 'Connect Google Calendar' })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(screen.queryByRole('dialog', { name: 'When are you busy?' })).toBeNull()
  })
})

describe('the "When are you busy?" setup asks whenever the week is empty', () => {
  // Dec 5: it used to ask once per device, so after one "Not now" a student who signed in to an empty account
  // was never asked again. Now "Not now" puts it off for this tab and this person only.
  beforeEach(() => sessionStorage.clear())
  const sheet = () => screen.findByRole('dialog', { name: 'When are you busy?' })

  it('asks a signed-in student with no busy time, even after "Not now" while signed out', async () => {
    const { unmount } = render(<App catalog={{ catalog: port(), shared: true }} now={now} quiet />)
    fireEvent.click(within(await sheet()).getByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('dialog', { name: 'When are you busy?' })).toBeNull()
    unmount()
    render(<App catalog={{ catalog: port(), shared: true }} personalStore={createMemoryPersonalTables().forUser(id(7))} now={now} quiet signedIn />)
    expect(await sheet()).toBeTruthy()
  })

  it('stays away for that student once they say "Not now", and never asks someone with busy time', async () => {
    const tables = createMemoryPersonalTables()
    const { unmount } = render(<App catalog={{ catalog: port(), shared: true }} personalStore={tables.forUser(id(7))} now={now} quiet signedIn />)
    fireEvent.click(within(await sheet()).getByRole('button', { name: 'Not now' }))
    unmount()
    const again = render(<App catalog={{ catalog: port(), shared: true }} personalStore={tables.forUser(id(7))} now={now} quiet signedIn />)
    await screen.findAllByRole('heading')
    expect(screen.queryByRole('dialog', { name: 'When are you busy?' })).toBeNull()
    again.unmount()
    sessionStorage.clear()
    const busy = tables.forUser(id(8))
    await busy.addBusy({ date: '2030-11-08', start: '09:00', end: '10:00', source: 'typed' })
    render(<App catalog={{ catalog: port(), shared: true }} personalStore={busy} now={now} quiet signedIn />)
    await screen.findAllByRole('heading')
    await new Promise(r => setTimeout(r, 50))
    expect(screen.queryByRole('dialog', { name: 'When are you busy?' })).toBeNull()
  })
})
