// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { GroupEmailLoginView } from '../src/view/GroupEmailLoginView'

afterEach(() => { cleanup(); vi.useRealTimers() })

const routes = { discover: '#discover', login: '#login' }

describe('email sign-in screen: code first', () => {
  it('goes straight to the code after sending, verifies it and never shows tokens', async () => {
    const requestCode = vi.fn(async () => true)
    const verifyCode = vi.fn(async () => true)
    const onSuccess = vi.fn()
    const { container } = render(<GroupEmailLoginView routes={routes}
      busy={false} error={null} message={null}
      requestCode={requestCode} verifyCode={verifyCode} onSuccess={onSuccess} />)

    expect(screen.queryByLabelText('Code')).toBeNull()
    fireEvent.change(screen.getByLabelText('SCU email'), { target: { value: 'student@scu.edu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }))
    await waitFor(() => expect(requestCode).toHaveBeenCalledWith('student@scu.edu'))
    await screen.findByRole('heading', { name: 'Check your email' })
    expect(container.textContent).toContain('student@scu.edu')
    expect(screen.queryByText(/tap the link/i)).toBeNull()
    // One step at a time: the email field is gone, and the email is said once in the sentence.
    expect(screen.queryByLabelText('SCU email')).toBeNull()
    expect(screen.getAllByRole('heading')).toHaveLength(1)

    fireEvent.change(screen.getByLabelText('Code'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(verifyCode).toHaveBeenCalledWith('student@scu.edu', '123456'))
    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce())
    expect(container.textContent).not.toContain('access_token')
  })

  it('makes the student wait a minute before asking for another code', async () => {
    vi.useFakeTimers()
    const requestCode = vi.fn(async () => true)
    render(<GroupEmailLoginView routes={routes} busy={false} error={null} message={null}
      requestCode={requestCode} verifyCode={vi.fn(async () => false)} onSuccess={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('SCU email'), { target: { value: 'student@scu.edu' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Email me a code' })) })
    const resend = screen.getByRole('button', { name: /Send a new code in 60s/ }) as HTMLButtonElement
    expect(resend.disabled).toBe(true)
    for (let second = 0; second < 59; second++) await act(async () => { vi.advanceTimersByTime(1000) })
    expect((screen.getByRole('button', { name: /Send a new code in 1s/ }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => { vi.advanceTimersByTime(1000) })
    const ready = screen.getByRole('button', { name: 'Send a new code' }) as HTMLButtonElement
    expect(ready.disabled).toBe(false)
    await act(async () => { fireEvent.click(ready) })
    expect(requestCode).toHaveBeenCalledTimes(2)
  })

  it('stays on the email step when the email did not send', async () => {
    const onSuccess = vi.fn()
    const requestCode = vi.fn(async () => false)
    const { rerender } = render(<GroupEmailLoginView routes={routes}
      busy={false} error="The email limit was reached. Try again in an hour." message={null}
      requestCode={requestCode} verifyCode={vi.fn(async () => false)} onSuccess={onSuccess} />)
    expect(screen.getByRole('alert').textContent).toContain('limit')
    fireEvent.change(screen.getByLabelText('SCU email'), { target: { value: 'student@scu.edu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }))
    await waitFor(() => expect(requestCode).toHaveBeenCalledOnce())
    expect(screen.queryByRole('heading', { name: 'Check your email' })).toBeNull()
    expect(screen.queryByLabelText('Code')).toBeNull()
    expect(onSuccess).not.toHaveBeenCalled()
    rerender(<GroupEmailLoginView routes={routes} busy={true} error={null} message={null}
      requestCode={requestCode} verifyCode={vi.fn(async () => false)} onSuccess={onSuccess} />)
    expect((screen.getByRole('button', { name: 'Checking…' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('says "Sign in" once, gives a way out, and keeps letters out of the code', async () => {
    const { container } = render(<GroupEmailLoginView routes={routes} accounts
      busy={false} error={null} message={null}
      requestCode={async () => true} verifyCode={async () => true} onSuccess={() => {}} />)
    expect(screen.getAllByRole('heading').map(h => h.textContent)).toEqual(['Sign in'])
    expect(container.textContent).toContain('Keep your plans on every phone and laptop.')
    expect(container.textContent).toContain('You stay signed in until you close this tab.')
    expect(screen.getByRole('link', { name: 'Not now' }).getAttribute('href')).toBe('#discover')
    // The Mission drawing is decoration: it is hidden from screen readers.
    expect(container.querySelector('img.sq-login-mission')?.getAttribute('alt')).toBe('')
    fireEvent.change(screen.getByLabelText('SCU email'), { target: { value: 'student@scu.edu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }))
    const code = await screen.findByLabelText('Code') as HTMLInputElement
    fireEvent.change(code, { target: { value: '12a 34-56' } })
    expect(code.value).toBe('123456')
    fireEvent.click(screen.getByRole('button', { name: 'Use another email' }))
    expect((screen.getByLabelText('SCU email') as HTMLInputElement).value).toBe('student@scu.edu')
  })
})
