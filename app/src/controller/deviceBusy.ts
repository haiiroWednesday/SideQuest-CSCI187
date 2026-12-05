// CONTROLLER: busy time for a student who is not signed in, kept in this browser so it is still
// there after a reload or a restart. Signed in, busy time goes to the account instead (accountData).
import { deviceStorage, type DeviceStorage } from '../model/deviceStorage'
import { marksToRanges, rangesToMarks } from './accountData'
import type { FreeMarks } from './freeMarks'

export const DEVICE_BUSY_KEY = 'sidequest.busy-times.v1'
export const DEVICE_BUSY_SAVE_ERROR = 'Your busy time could not be saved in this browser. It will be gone after a reload.'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^\d{2}:\d{2}$/
type Stretch = { date: string; start: string; end: string }
const isStretch = (row: unknown): row is Stretch => {
  const r = row as Partial<Stretch> | null
  return !!r && typeof r.date === 'string' && DATE.test(r.date) && typeof r.start === 'string' && TIME.test(r.start)
    && typeof r.end === 'string' && TIME.test(r.end) && r.start < r.end
}

/** The busy time saved in this browser. Unreadable or damaged data counts as none, and bad rows are skipped. */
export function loadDeviceBusy(storage: DeviceStorage = deviceStorage()): FreeMarks {
  try {
    const saved: unknown = JSON.parse(storage.getItem(DEVICE_BUSY_KEY) ?? '[]')
    return Array.isArray(saved) ? rangesToMarks(saved.filter(isStretch)) : {}
  } catch { return {} }
}

/** Saves the busy time. False when the browser refuses the write (full or blocked storage). */
export function saveDeviceBusy(marks: FreeMarks, storage: DeviceStorage = deviceStorage()): boolean {
  try {
    const rows = marksToRanges(marks)
    if (rows.length) storage.setItem(DEVICE_BUSY_KEY, JSON.stringify(rows))
    else storage.removeItem(DEVICE_BUSY_KEY)
    return true
  } catch { return false }
}
