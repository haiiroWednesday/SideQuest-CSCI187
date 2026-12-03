import { describe, expect, it } from 'vitest'
import { checkBusyDraft, PersonalStoreError } from '../src/model/personalData'

const draft = { start: '09:47', end: '10:52', source: 'calendar' }

describe('busy-window calendar date validation', () => {
  it.each(['2026-02-30', '2026-02-29', '2026-04-31', '2026-00-10', '2026-13-01', '2026-01-00', '2026-2-01', ''])(
    'rejects an invalid date %s before persistence',
    date => {
      expect(() => checkBusyDraft({ ...draft, date })).toThrow(PersonalStoreError)
      expect(() => checkBusyDraft({ ...draft, date })).toThrow(/valid calendar date/)
    },
  )

  it.each(['2024-02-29', '2026-02-28', '2026-04-30', '2026-12-31'])(
    'preserves exact minutes and source on a real date %s',
    date => {
      expect(checkBusyDraft({ ...draft, date })).toEqual({ ...draft, date })
    },
  )

  it('rejects equal or reversed time boundaries', () => {
    for (const end of ['09:47', '09:46']) {
      expect(() => checkBusyDraft({ ...draft, date: '2026-12-02', end })).toThrow(/end after/)
    }
  })
})
