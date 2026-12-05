// @vitest-environment jsdom
// Dec 1, Cyn: "Google Calendar should be separate from signing in". Signed out, the panel runs a one-time read.
// Dec 2: one tab, one button. The panel only leaves for Google; the app brings the week in on return.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { GOOGLE_OFF, type GoogleClient } from '../src/controller/googleClient'
import { GoogleReadPanel } from '../src/view/GoogleReadPanel'

afterEach(cleanup)

function fakeClient(enabled: boolean) {
  return { async status() { return { ...GOOGLE_OFF, calendar: { enabled, connected: false, exportEnabled: false } } } } as unknown as GoogleClient
}

describe('Google Calendar without an account', () => {
  it('shows nothing while Google Calendar is off', async () => {
    const view = render(<GoogleReadPanel client={fakeClient(false)} onStart={async () => undefined} />)
    await waitFor(() => expect(view.container.innerHTML).toBe(''))
  })

  it('says what SideQuest reads and leaves for Google with one button', async () => {
    let started = 0
    render(<GoogleReadPanel client={fakeClient(true)} onStart={async () => { started++ }} />)
    expect(await screen.findByText(/reads only when you’re busy. Event names and details stay in Google/)).toBeTruthy()
    const go = screen.getByRole('button', { name: 'Connect Google Calendar' })
    fireEvent.click(go)
    await waitFor(() => expect(started).toBe(1))
    expect(screen.getByText('Opening Google…')).toBeTruthy()
    expect((go as HTMLButtonElement).disabled).toBe(true)
    // No second tab and nothing to press when you come back.
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Bring it in' })).toBeNull()
  })

  it('says so when Google cannot be reached, and lets you try again', async () => {
    render(<GoogleReadPanel client={fakeClient(true)} onStart={async () => { throw new Error('Google is unavailable right now.') }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Google Calendar' }))
    expect(await screen.findByText('Google is unavailable right now.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Connect Google Calendar' }) as HTMLButtonElement).disabled).toBe(false)
  })
})
