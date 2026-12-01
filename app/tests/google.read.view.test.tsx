// @vitest-environment jsdom
// Dec 1, Cyn: "Google Calendar should be separate from signing in". Signed out, the panel runs a one-time read.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { GOOGLE_OFF, type BusyBlock, type GoogleClient } from '../src/controller/googleClient'
import { GoogleReadPanel } from '../src/view/GoogleReadPanel'

afterEach(cleanup)
const week = { from: '2026-12-01', to: '2026-12-07' }
const CONSENT = 'https://accounts.google.com/o/oauth2/v2/auth?state=s'

function fakeClient(enabled: boolean, blocks: BusyBlock[] = [{ date: '2026-12-02', start: '09:00', end: '10:30' }]) {
  const calls: string[] = []
  const client = {
    async status() { return { ...GOOGLE_OFF, calendar: { enabled, connected: false, exportEnabled: false } } },
    async guestReadUrl(from: string, to: string) { calls.push(`read ${from} ${to}`); return CONSENT },
    async guestPickup() { calls.push('pickup'); return blocks },
  } as unknown as GoogleClient
  return { client, calls }
}

describe('Google Calendar without an account', () => {
  it('shows nothing while Google Calendar is off', async () => {
    const { client } = fakeClient(false)
    const view = render(<GoogleReadPanel client={client} week={week} onImported={() => 0} />)
    await waitFor(() => expect(view.container.innerHTML).toBe(''))
  })

  it('says what SideQuest sees, sends the person to Google in a new tab, then brings the week in', async () => {
    const { client, calls } = fakeClient(true)
    const landed: BusyBlock[][] = []
    render(<GoogleReadPanel client={client} week={week} onImported={blocks => { landed.push(blocks); return blocks.length }} />)
    expect(await screen.findByText(/start and end only/)).toBeTruthy()
    expect(screen.getByText(/saves nothing/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Connect Google' }))
    const go = await screen.findByRole('link', { name: 'Continue to Google (new tab)' })
    expect(go.getAttribute('href')).toBe(CONSENT)
    expect(go.getAttribute('target')).toBe('_blank')
    expect(calls).toEqual(['read 2026-12-01 2026-12-07'])
    fireEvent.click(screen.getByRole('button', { name: 'Bring it in' }))
    expect(await screen.findByText('Brought in 1 busy time from Google, in blue.')).toBeTruthy()
    expect(landed).toEqual([[{ date: '2026-12-02', start: '09:00', end: '10:30' }]])
    expect(screen.queryByRole('link', { name: 'Continue to Google (new tab)' })).toBeNull()
  })
})
