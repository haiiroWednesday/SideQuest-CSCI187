// VIEW hook: the one source of the student's own time, read by Discover and My Schedule alike.
// Busy time: signed out it lasts for this visit only, as before; signed in it loads from the
// account and every change is saved there. Free time marked in Free mode and the Busy/Free
// switch last for this visit.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { calendarMarksOf, calendarWithin, createAccountBusyController, rangesToMarks } from '../controller/accountData'
import type { FreeMarks, MarkMode } from '../controller/freeMarks'
import type { BusyRange, PersonalStorePort } from '../controller/personalClient'

export function useBusyMarks(store?: PersonalStorePort | null, seed?: readonly BusyRange[]) {
  const account = useMemo(() => store ? createAccountBusyController(store) : null, [store])
  const [marks, setLocal] = useState<FreeMarks>(() => !store && seed ? rangesToMarks(seed) : {})
  const [importedBusyWindows, setImportedBusyWindows] = useState<(BusyRange & { location?: string })[]>([])
  const [ready, setReady] = useState(!store)
  const calendar = useMemo(() => account ? calendarMarksOf(importedBusyWindows)
    : calendarWithin(calendarMarksOf(seed ?? []), marks), [account, importedBusyWindows, seed, marks])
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
    setLocal(!account && seed ? rangesToMarks(seed) : {}); setImportedBusyWindows([]); setError(null)
    if (!account) return
    void account.load().then(result => {
      if (live.current !== account) return
      setLocal(result.marks)
      if (initial === revision.current) setImportedBusyWindows(result.importedBusyWindows)
      setError(result.error)
      setReady(true)
    })
  }, [account, seed])
  const setMarks = useCallback((next: FreeMarks) => {
    setLocal(next)
    setError(null)
    if (!account) return
    void account.save(next).then(result => {
      if (live.current !== account) return
      // Only the newest save settles the bar. A refused one still takes its own change back now.
      if (result.error) { setError(result.error); setLocal(result.marks) }
      else if (!result.stale) setLocal(result.marks)
    })
  }, [account])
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
  // A place helps with this import only. Reloading or disconnecting replaces the rows.
  const setWalkingPlace = (id: string, location: string) => setImportedBusyWindows(rows =>
    rows.map(row => row.id === id ? { ...row, location } : row))
  return { ready, calendar, importedBusyWindows, setWalkingPlace, refreshCalendar, clearCalendar, marks, setMarks, open, setOpen, mode, setMode, error }
}
