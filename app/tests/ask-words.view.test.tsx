// @vitest-environment jsdom
// Ask SideQuest without the AI: a plain word search over the listed events, and the same search when the AI fails.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AiDiscoverPanel } from '../src/view/AiDiscoverPanel'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const LISTED = [
  { id: 'a', title: 'Jazz Combo Concert', host: 'Music Department', location: 'Recital Hall', description: null, date: '2026-12-05', start: '19:00', end: '21:00' },
  { id: 'b', title: 'Free Bagels', host: 'ASG', location: 'Benson Center', description: 'Free food.', date: '2026-12-05', start: '09:00', end: '11:00' },
]
const ask = (text: string) => {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: /find events/i }))
}

describe('Ask SideQuest with the AI off', () => {
  it('stays on screen, says ASK without AI, and finds events by their words', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ available: false }), { status: 200 })))
    const onChoose = vi.fn()
    render(<AiDiscoverPanel visibleEventIds={['a', 'b']} searchable={LISTED} onChoose={onChoose} />)
    expect(screen.getByRole('search', { name: 'Search events' })).toBeTruthy()
    expect(screen.queryByText('ASK · AI')).toBeNull()
    ask('free food')
    expect(screen.getByText('Events with those words in the name, host or place.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'View Free Bagels' }))
    expect(onChoose).toHaveBeenCalledWith('b')
  })

  it('says what to try when nothing has the words, and asks for a word when the box is too short', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ available: false }), { status: 200 })))
    render(<AiDiscoverPanel visibleEventIds={['a', 'b']} searchable={LISTED} onChoose={() => {}} />)
    ask('karaoke')
    expect(screen.getByText(/Nothing listed has those words/)).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'x' } })
    expect((screen.getByRole('button', { name: /find events/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('falls back to the word search when the AI does not answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/ai/status'
      ? new Response(JSON.stringify({ available: true }), { status: 200 })
      : new Response(JSON.stringify({ error: 'busy' }), { status: 503 })))
    render(<AiDiscoverPanel visibleEventIds={['a', 'b']} searchable={LISTED} onChoose={() => {}} />)
    await waitFor(() => expect(screen.getByText('ASK · AI')).toBeTruthy())
    ask('jazz concert tonight')
    await waitFor(() => expect(screen.getByText(/The AI did not answer/)).toBeTruthy())
    expect(screen.getByRole('button', { name: 'View Jazz Combo Concert' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
