// @vitest-environment jsdom
// Signed out, busy time read once from Google is drawn in Google blue for this visit, and only where the
// bar still marks it busy (a drag can take some away).
import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { rangesToMarks } from '../src/controller/accountData'
import { useBusyMarks } from '../src/view/useBusyMarks'

describe('Google busy time without an account', () => {
  it('marks the read blocks as Google calendar time, and only while they stay busy', () => {
    const { result } = renderHook(() => useBusyMarks(null))
    expect(result.current.calendar).toEqual({})
    const blocks = [{ date: '2026-12-02', start: '09:00', end: '10:00' }]
    act(() => {
      result.current.setMarks(rangesToMarks(blocks))
      result.current.noteVisitCalendar(blocks)
    })
    expect(Object.keys(result.current.calendar)).toEqual(['2026-12-02'])
    expect(result.current.calendar['2026-12-02']).toEqual(result.current.marks['2026-12-02'])
    act(() => result.current.setMarks({}))
    expect(result.current.calendar).toEqual({})
  })
})
