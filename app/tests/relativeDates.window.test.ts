import { describe, expect, it } from 'vitest'
import { recognizeDateWindow } from '../src/model/relativeDates'

// Monday, Nov 30, 2026
const TODAY = '2026-11-30'
describe('dates named in an AI search question', () => {
  it.each([
    ['something artsy tonight', { from: '2026-11-30', through: '2026-11-30' }],
    ['free food tomorrow evening', { from: '2026-12-01', through: '2026-12-01' }],
    ['what is on Friday', { from: '2026-12-04', through: '2026-12-04' }],
    ['monday yoga', { from: '2026-11-30', through: '2026-11-30' }],
    ['study groups this week', { from: '2026-11-30', through: '2026-12-06' }],
    ['concerts next week', { from: '2026-12-07', through: '2026-12-13' }],
    ['tomorrow, Tuesday, after class', { from: '2026-12-01', through: '2026-12-01' }],
  ])('%s', (query, window) => {
    expect(recognizeDateWindow(query, TODAY)).toEqual(window)
  })
  it('narrows nothing without a clear day, or with two different ones', () => {
    expect(recognizeDateWindow('something artsy', TODAY)).toBeNull()
    expect(recognizeDateWindow('today or friday', TODAY)).toBeNull()
    expect(recognizeDateWindow('tomorrow', 'not-a-date')).toBeNull()
  })
  it('on a Sunday, next week starts the next day', () => {
    expect(recognizeDateWindow('next week', '2026-12-06')).toEqual({ from: '2026-12-07', through: '2026-12-13' })
    expect(recognizeDateWindow('this week', '2026-12-06')).toEqual({ from: '2026-12-06', through: '2026-12-06' })
  })
})
