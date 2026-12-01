import { describe, expect, it } from 'vitest'
import { aiSuggestionDetails } from '../src/controller/aiDiscovery'
import { formatEventDay } from '../src/presentation/formatEvents'

describe('Ask SideQuest suggestion dates', () => {
  it('reads as weekday, month and day, with no year', () => {
    expect(formatEventDay('2026-12-01')).toBe('Tue, Dec 1')
    expect(aiSuggestionDetails({ id: 'a', title: 'Choir', date: '2026-12-03', start: '17:30', end: '19:00', location: 'Music Recital Hall' } as never))
      .toBe('Thu, Dec 3 · 5:30pm–7:00pm · Music Recital Hall')
  })
  it('leaves an unreadable date alone', () => expect(formatEventDay('soon')).toBe('soon'))
})
