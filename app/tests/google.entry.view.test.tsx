// @vitest-environment jsdom
// Nov 30: signed in, Account and the first-visit setup lead to Google Calendar. Before this the
// live app never offered either, so the only way in was My Schedule's Bring in busy time.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BringInBusy } from '../src/view/BringInBusy'

afterEach(cleanup)
const google = <p>Connect Google</p>

describe('Bring in busy time, asked to connect Google', () => {
  it('stays closed when nobody asked', () => {
    render(<BringInBusy today="2026-11-30" onAdd={() => 0}>{google}</BringInBusy>)
    expect(screen.getByRole('button', { name: 'Bring in a week of busy time' })).toBeTruthy()
    expect(screen.queryByText('Connect Google')).toBeNull()
  })

  it('opens on the Google panel when Account or setup asks', () => {
    render(<BringInBusy today="2026-11-30" onAdd={() => 0} openAsk={1}>{google}</BringInBusy>)
    expect(screen.getByRole('heading', { name: 'Bring in busy time' })).toBeTruthy()
    expect(screen.getByText('Connect Google')).toBeTruthy()
  })

  it('opens again on a second ask after being closed', () => {
    const view = render(<BringInBusy today="2026-11-30" onAdd={() => 0} openAsk={1}>{google}</BringInBusy>)
    screen.getByRole('button', { name: 'Close, bring in busy time' }).click()
    view.rerender(<BringInBusy today="2026-11-30" onAdd={() => 0} openAsk={1}>{google}</BringInBusy>)
    expect(screen.queryByText('Connect Google')).toBeNull()
    view.rerender(<BringInBusy today="2026-11-30" onAdd={() => 0} openAsk={2}>{google}</BringInBusy>)
    expect(screen.getByText('Connect Google')).toBeTruthy()
  })
})

describe('Account leads to Google Calendar', () => {
  it('signed out, the row offers busy time too (Google needs no account, Dec 1) and runs the offered connect', async () => {
    const { AccountButton } = await import('../src/view/AccountPanel')
    const { AccountContext } = await import('../src/view/accountContext')
    const { fireEvent } = await import('@testing-library/react')
    let asked = 0
    render(<AccountContext.Provider value={{ googleConnect: () => { asked++ } }}><AccountButton routes={{ discover: '#discover', schedule: '#schedule', login: '#login' } as never} /></AccountContext.Provider>)
    fireEvent.click(screen.getByRole('button', { name: 'Account' }))
    const row = screen.getByRole('button', { name: /Google Calendar/ })
    expect(row.textContent).toContain('Bring in busy time')
    fireEvent.click(row)
    expect(asked).toBe(1)
  })

  it('signed in, the row offers to bring in busy time', async () => {
    const { AccountButton } = await import('../src/view/AccountPanel')
    const { AccountContext } = await import('../src/view/accountContext')
    const { fireEvent } = await import('@testing-library/react')
    render(<AccountContext.Provider value={{ googleConnect: () => {} }}><AccountButton routes={{ discover: '#discover', schedule: '#schedule', onSignOut: async () => {} } as never} /></AccountContext.Provider>)
    fireEvent.click(screen.getAllByRole('button', { name: /^Account/ })[0])
    expect(screen.getByRole('button', { name: /Google Calendar/ }).textContent).toContain('Bring in busy time')
  })

  // Dec 5, Cyn: connected, the row still said "Bring in busy time", as if Google were not connected.
  it('signed in with Google connected, the row says Connected; not connected, it offers to bring in', async () => {
    const { AccountButton } = await import('../src/view/AccountPanel')
    const { AccountContext } = await import('../src/view/accountContext')
    const { fireEvent, findByText } = await import('@testing-library/react')
    const routes = { discover: '#discover', schedule: '#schedule', onSignOut: async () => {} } as never
    const on = render(<AccountContext.Provider value={{ googleConnect: () => {}, googleConnected: async () => true }}><AccountButton routes={routes} /></AccountContext.Provider>)
    fireEvent.click(screen.getAllByRole('button', { name: /^Account/ })[0])
    const row = screen.getByRole('button', { name: /Google Calendar/ })
    await findByText(row, /Connected/)
    expect(row.textContent).not.toContain('Bring in busy time')
    on.unmount()
    render(<AccountContext.Provider value={{ googleConnect: () => {}, googleConnected: async () => false }}><AccountButton routes={routes} /></AccountContext.Provider>)
    fireEvent.click(screen.getAllByRole('button', { name: /^Account/ })[0])
    await new Promise(r => setTimeout(r, 0))
    expect(screen.getByRole('button', { name: /Google Calendar/ }).textContent).toContain('Bring in busy time')
  })
})
