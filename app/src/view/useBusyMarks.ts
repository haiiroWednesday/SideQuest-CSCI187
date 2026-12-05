// VIEW hook: the one source of the student's own time, read by Discover and My Schedule alike.
// Busy time: signed out it is kept in this browser (deviceBusy), so a reload keeps it; signed in it
// loads from the account and every change is saved there. The test build's sample week (seed) is
// never saved. Free time marked in Free mode and the Busy/Free
// switch last for this visit.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { calendarMarksOf, calendarWithin, createAccountBusyController, rangesToMarks } from '../controller/accountData'
import { DEVICE_BUSY_SAVE_ERROR, loadDeviceBusy, saveDeviceBusy } from '../controller/deviceBusy'
import type { FreeMarks, MarkMode } from '../controller/freeMarks'
import type { BusyRange, PersonalStorePort } from '../controller/personalClient'

export function useBusyMarks(store?: PersonalStorePort | null, seed?: readonly BusyRange[]) {
  const account = useMemo(() => store ? createAccountBusyController(store) : null, [store])
  const signedOutMarks = useCallback(() => seed ? rangesToMarks(seed) : loadDeviceBusy(), [seed])
  const [marks, setLocal] = useState<FreeMarks>(() => store ? {} : signedOutMarks())
  const [importedBusyWindows, setImportedBusyWindows] = useState<BusyRange[]>([])
  // Signed out, a one-time Google read lasts for this visit, like the rest of the busy time.
  const [visitCalendar, setVisitCalendar] = useState<BusyRange[]>([])
  const [ready, setReady] = useState(!store)
  const calendar = useMemo(() => account ? calendarMarksOf(importedBusyWindows)
    : calendarWithin(calendarMarksOf([...(seed ?? []), ...visitCalendar]), marks), [account, importedBusyWindows, seed, visitCalendar, marks])
  const revision = useRef(0)
  const [open, setOpen] = useState<FreeMarks>({})
  const [mode, setMode] = useState<MarkMode>('busy')
  const [error, setError] = useState<string | null>(null)
  // The account these marks belong to. A save that settles after sign-out (or after another
  // student signs in) belongs to an account that is gone, so it writes nothing.
  const live = useRef(account)
  live.current = account
  useEffect(() => {
    const initial = ++revision.current
    setReady(!account)
    setLocal(account ? {} : signedOutMarks()); setImportedBusyWindows([]); setError(null)
    if (!account) return
    void account.load().then(result => {
      if (live.current !== account) return
      setLocal(result.marks)
      if (initial === revision.current) setImportedBusyWindows(result.importedBusyWindows)
      setError(result.error)
      setReady(true)
    })
  }, [account, signedOutMarks])
  const setMarks = useCallback((next: FreeMarks) => {
    setLocal(next)
    setError(null)
    if (!account) {
      if (!seed && !saveDeviceBusy(next)) setError(DEVICE_BUSY_SAVE_ERROR)
      return
    }
    void account.save(next).then(result => {
      if (live.current !== account) return
      // Only the newest save settles the bar. A refused one still takes its own change back now.
      if (result.error) { setError(result.error); setLocal(result.marks) }
      else if (!result.stale) setLocal(result.marks)
    })
  }, [account, seed])
  const refreshCalendar = useCallback(async () => {
    if (!account) return
    const request = ++revision.current
    const rows = await account.calendarRows()
    if (live.current === account && request === revision.current) setImportedBusyWindows(rows)
  }, [account])
  const clearCalendar = useCallback(() => {
    if (live.current !== account) return
    ++revision.current
    setImportedBusyWindows([])
  }, [account])
  /** Signed out: marks these blocks as Google's, so the week draws them in Google blue. */
  const noteVisitCalendar = useCallback((rows: { date: string; start: string; end: string }[]) => {
    if (account) return
    setVisitCalendar(before => [...before, ...rows.map(row => ({ ...row, source: 'calendar' as const, id: `google-${row.date}-${row.start}-${row.end}` }))])
  }, [account])
  return { ready, calendar, importedBusyWindows, refreshCalendar, clearCalendar, noteVisitCalendar, marks, setMarks, open, setOpen, mode, setMode, error }
}
