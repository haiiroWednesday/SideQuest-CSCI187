// @vitest-environment jsdom
// Dec 3: an opened student post offers Report to a signed-in student. Official listings never do.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { DiscoverView, type DiscoverEvent } from '../src/view/DiscoverView'
import { ReportPost } from '../src/view/ReportPost'
import { presentDiscover } from '../src/controller/presentScreens'
import { scuCalendarId } from '../src/model/scuCalendarId'

afterEach(() => cleanup())
beforeEach(() => { location.hash = '#discover/events' })

const NOW = new Date('2026-11-24T18:40:00Z')
const ev = (id: string, title: string, over: Partial<DiscoverEvent> = {}): DiscoverEvent =>
  ({ id, title, date: '2026-11-24', start: '13:00', end: '14:00', hostName: 'Club', location: 'Benson', description: 'x', ...over })
const student = ev('00000000-0000-4000-8000-000000000001', 'Free iPads')
const official = ev(scuCalendarId(4242), 'Noon Mass', { hostName: 'Campus Ministry' })
const ticket = (title: string) => screen.getByRole('button', { name: new RegExp(`^View details for ${title}`) })

describe('Report on an opened post', () => {
  it('is offered only where the app allows it', () => {
    const onReport = vi.fn(async () => null)
    render(<DiscoverView screen={presentDiscover({ events: [student, official], now: NOW })}
      canReportEvent={id => id === student.id} onReport={onReport} />)
    fireEvent.click(ticket('Free iPads'))
    expect(screen.getAllByRole('button', { name: 'Report this event' }).length).toBeGreaterThan(0)
    cleanup()
    render(<DiscoverView screen={presentDiscover({ events: [student, official], now: NOW })}
      canReportEvent={id => id === student.id} onReport={onReport} />)
    fireEvent.click(ticket('Noon Mass'))
    expect(screen.queryByRole('button', { name: 'Report this event' })).toBeNull()
  })

  it('asks what is wrong, sends one reason, and thanks you', async () => {
    const onReport = vi.fn(async () => null)
    render(<ReportPost onReport={onReport} />)
    fireEvent.click(screen.getByRole('button', { name: 'Report this event' }))
    const group = screen.getByRole('group', { name: 'Report this event' })
    expect(within(group).getByText('Reports are private. A post enough students report is hidden.')).toBeTruthy()
    fireEvent.click(within(group).getByRole('button', { name: 'Wrong time or place' }))
    expect(await screen.findByRole('status')).toHaveProperty('textContent', 'Reported. Thank you for looking out.')
    expect(onReport).toHaveBeenCalledWith('wrong_details')
  })

  it('keeps the choices open and says why when the report fails, and Cancel closes it', async () => {
    const onReport = vi.fn(async () => 'Sign in with your SCU account to report an event.')
    render(<ReportPost onReport={onReport} />)
    fireEvent.click(screen.getByRole('button', { name: 'Report this event' }))
    fireEvent.click(screen.getByRole('button', { name: 'Not a real event' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Sign in/)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Report this event' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
