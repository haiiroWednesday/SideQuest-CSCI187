import { describe, expect, it } from 'vitest'
import { aiEmptyNote } from '../src/view/AiDiscoverPanel'

describe('Ask SideQuest empty answer', () => {
  it('names the day it searched when the question had one', () => {
    expect(aiEmptyNote({ date: '2026-11-30', dateEnd: null, start: null, end: null, applied: 'date_only' }))
      .toBe('Nothing on campus fits that on Nov 30. Try another day, or leave the day out.')
  })

  it('names a range of days', () => {
    expect(aiEmptyNote({ date: '2026-12-05', dateEnd: '2026-12-06', start: null, end: null, applied: 'date_range' }))
      .toContain('Dec 5 to Dec 6')
  })

  it('suggests a broader word when no day was named', () => {
    expect(aiEmptyNote({ date: null, dateEnd: null, start: null, end: null, applied: 'none' }))
      .toBe('Nothing on campus fits that yet. Try a broader word, like "music" or "free food".')
  })
})
