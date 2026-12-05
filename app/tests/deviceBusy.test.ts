// @vitest-environment jsdom
// Signed out, busy time is kept in this browser: it survives a reload, damaged data never crashes the
// page, and a refused write is reported instead of claiming the time was saved.
import { afterEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { rangesToMarks } from '../src/controller/accountData'
import { DEVICE_BUSY_KEY, DEVICE_BUSY_SAVE_ERROR, loadDeviceBusy, saveDeviceBusy } from '../src/controller/deviceBusy'
import type { DeviceStorage } from '../src/model/deviceStorage'
import type { BusyRange } from '../src/model/personalData'
import { useBusyMarks } from '../src/view/useBusyMarks'

const memory = (initial: Record<string, string> = {}): DeviceStorage & { data: Map<string, string> } => {
  const data = new Map(Object.entries(initial))
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v) }, removeItem: k => { data.delete(k) } }
}
const refusing: DeviceStorage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('full') }, removeItem: () => { throw new Error('blocked') } }
const CLASS = { date: '2026-12-07', start: '10:00', end: '11:00' }

afterEach(() => localStorage.clear())

describe('busy time kept in this browser', () => {
  it('reads back exactly what was saved', () => {
    const store = memory()
    expect(saveDeviceBusy(rangesToMarks([CLASS]), store)).toBe(true)
    expect(JSON.parse(store.data.get(DEVICE_BUSY_KEY)!)).toEqual([CLASS])
    expect(loadDeviceBusy(store)).toEqual(rangesToMarks([CLASS]))
  })

  it('starts empty when nothing is saved', () => {
    expect(loadDeviceBusy(memory())).toEqual({})
  })

  it('removes the saved entry when every busy block is cleared', () => {
    const store = memory()
    saveDeviceBusy(rangesToMarks([CLASS]), store)
    expect(saveDeviceBusy({}, store)).toBe(true)
    expect(store.data.has(DEVICE_BUSY_KEY)).toBe(false)
  })

  it('treats damaged or foreign data as no busy time', () => {
    expect(loadDeviceBusy(memory({ [DEVICE_BUSY_KEY]: '{not json' }))).toEqual({})
    expect(loadDeviceBusy(memory({ [DEVICE_BUSY_KEY]: '{"date":"2026-12-07"}' }))).toEqual({})
  })

  it('skips rows with a bad date, a bad time, or an end that is not after the start', () => {
    const rows = [CLASS, { date: '12/7/2026', start: '10:00', end: '11:00' }, { date: '2026-12-07', start: '1pm', end: '2pm' },
      { date: '2026-12-08', start: '11:00', end: '11:00' }, { date: '2026-12-08', start: '12:00', end: '11:00' }, null]
    expect(loadDeviceBusy(memory({ [DEVICE_BUSY_KEY]: JSON.stringify(rows) }))).toEqual(rangesToMarks([CLASS]))
  })

  it('reports a refused write and never throws when the browser blocks storage', () => {
    expect(saveDeviceBusy(rangesToMarks([CLASS]), refusing)).toBe(false)
    expect(loadDeviceBusy(refusing)).toEqual({})
  })
})

describe('the week signed out', () => {
  it('still has its busy time after a reload', () => {
    const first = renderHook(() => useBusyMarks(null))
    act(() => first.result.current.setMarks(rangesToMarks([CLASS])))
    first.unmount()
    const reloaded = renderHook(() => useBusyMarks(null))
    expect(reloaded.result.current.marks).toEqual(rangesToMarks([CLASS]))
  })

  it('never saves the test build sample week', () => {
    const sample: BusyRange[] = [{ ...CLASS, id: 'seed', source: 'typed' }]
    const { result } = renderHook(() => useBusyMarks(null, sample))
    act(() => result.current.setMarks({}))
    expect(localStorage.getItem(DEVICE_BUSY_KEY)).toBeNull()
  })

  it('says so when the browser refuses to save', () => {
    const { result } = renderHook(() => useBusyMarks(null))
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = () => { throw new Error('full') }
    try { act(() => result.current.setMarks(rangesToMarks([CLASS]))) } finally { Storage.prototype.setItem = original }
    expect(result.current.error).toBe(DEVICE_BUSY_SAVE_ERROR)
    expect(result.current.marks).toEqual(rangesToMarks([CLASS]))
  })
})
