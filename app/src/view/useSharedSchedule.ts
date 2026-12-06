import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createSharedScheduleController, type SharedScheduleResult } from '../controller/sharedSchedule'
import { createAccountScheduleController } from '../controller/accountData'
import type { PersonalStorePort } from '../controller/personalClient'
import type { EventCatalogPort } from '../controller/postEvent'
import { SCHEDULE_RECOVERY_CONFIRMATION } from './scheduleRecovery'
import { addedText, namedList, removedText } from '../controller/planFeedback'

/** The last plan change, so its toast can offer Undo. `revision` tells one change from the next. */
export type PlanChange = { kind: 'added' | 'removed'; ids: string[]; revision: number }

/** Signed in, plans live in the account (`store`); signed out, on this device as before. */
export function useSharedSchedule(catalog: EventCatalogPort, store?: PersonalStorePort | null) {
  const controller = useMemo(() => store
    ? createAccountScheduleController(catalog, store)
    : createSharedScheduleController(catalog), [catalog, store])
  const [result, setResult] = useState(() => controller.initial())
  // Every account/controller has a separate work queue. A stale callback must not
  // update the new account, and a background read must not overtake an unfinished write.
  const work = useRef({ controller, tail: Promise.resolve(), pendingWrites: 0, actionError: null as string | null })
  const generation = useRef(0)
  const revision = useRef(0)
  const latest = useRef(result)
  latest.current = result
  const [change, setChange] = useState<PlanChange | null>(null)
  if (work.current.controller !== controller) {
    work.current = { controller, tail: Promise.resolve(), pendingWrites: 0, actionError: null as string | null }
    generation.current++
    revision.current++
    setResult(controller.initial())
    setChange(null)
  }
  const run = useCallback((action: () => Promise<SharedScheduleResult>, describe?: (before: SharedScheduleResult, after: SharedScheduleResult) => { result: SharedScheduleResult; change: Omit<PlanChange, 'revision'> | null }, background = false, read = false) => {
    const scope = work.current
    if (scope.controller !== controller) return Promise.resolve()
    const execute = async () => {
      if (work.current !== scope) return
      const current = ++generation.current
      const before = latest.current
      if (!background) setResult(previous => ({ ...previous, loading: true }))
      let next: SharedScheduleResult
      try { next = await action() }
      catch {
        next = { ...before, loading: false, message: null, warning: null, error: 'Your schedule could not be updated. Refresh it and try again.' }
      }
      if (work.current !== scope || generation.current !== current) return
      // Navigation and live refreshes often read exactly the same plan IDs.
      // Keep the feedback and Undo identity for the last write; changed IDs invalidate it.
      if (read && !next.error && !next.schedule.blocked
        && before.schedule.ids.length === next.schedule.ids.length
        && before.schedule.ids.every(id => next.schedule.ids.includes(id))) {
        const sameConflicts = before.schedule.entries.length === next.schedule.entries.length
          && before.schedule.entries.every(entry => next.schedule.entries.some(fresh =>
            fresh.event.id === entry.event.id && fresh.conflict?.id === entry.conflict?.id))
        if (!background) scope.actionError = null
        const refreshed = { ...next, message: before.message, warning: sameConflicts ? before.warning : null, error: scope.actionError }
        latest.current = refreshed
        setResult(refreshed)
        return
      }
      let made: Omit<PlanChange, 'revision'> | null = null
      if (describe) ({ result: next, change: made } = describe(before, next))
      scope.actionError = read ? null : next.error
      revision.current++
      latest.current = next
      setResult(next)
      setChange(made ? { ...made, revision: revision.current } : null)
    }
    // A slow read must never block a removal or other user action. Reads requested during
    // a write wait for that write; a later write invalidates any older read via generation.
    if (read) return scope.pendingWrites ? scope.tail.then(execute) : execute()
    scope.pendingWrites++
    const task = scope.tail.then(execute)
    scope.tail = task.catch(() => {}).finally(() => { scope.pendingWrites-- })
    return task
  }, [controller])
  const titleOf = (from: SharedScheduleResult, id: string) => from.schedule.entries.find(entry => entry.event.id === id)?.event.title
  /** Plans that were in My Schedule before and are gone after: the toast names each one. */
  const removedFrom = (ids: readonly string[]) => (before: SharedScheduleResult, after: SharedScheduleResult) => {
    const gone = [...new Set(ids)].filter(id => before.schedule.ids.includes(id) && !after.schedule.ids.includes(id))
    // A batch can remove some plans before a later write fails. Keep the error AND the Undo for actual removals.
    if (!gone.length) return { result: after, change: null }
    const titles = gone.flatMap(id => titleOf(before, id) ?? [])
    return { result: { ...after, warning: null, message: removedText(titles) }, change: { kind: 'removed' as const, ids: gone } }
  }
  const addedTo = (ids: readonly string[]) => (before: SharedScheduleResult, after: SharedScheduleResult) => {
    const fresh = [...new Set(ids)].filter(id => !before.schedule.ids.includes(id) && after.schedule.ids.includes(id))
    if (!fresh.length) return { result: after, change: null }
    const batch = ids.length > 1
    const message = batch ? addedText(fresh.length, titleOf(after, fresh[0])) : after.message
    // Read the final schedule, not just the last add: an earlier new plan may clash even when
    // the last one fits. The controller has already accounted for feasible drop-in visits.
    const conflicts = after.schedule.entries.filter(entry => fresh.includes(entry.event.id) && entry.conflict)
    const warning = batch
      ? conflicts.length
        ? `${message} Schedule overlap: ${namedList(conflicts.map(entry => entry.event.title))}. Check your times in My Schedule.`
        : null
      : after.warning
    return { result: { ...after, message, warning }, change: { kind: 'added' as const, ids: fresh } }
  }
  const refresh = useCallback(() => run(() => controller.read(), undefined, false, true), [controller, run])
  const refreshInBackground = useCallback(() => run(() => controller.read(), undefined, true, true), [controller, run])
  useEffect(() => {
    void refresh()
    const onStorage = (event: StorageEvent) => { if (controller.handlesStorageChange(event)) void refresh() }
    window.addEventListener('storage', onStorage)
    return () => { generation.current++; window.removeEventListener('storage', onStorage) }
  }, [controller, refresh])
  return {
    ...result, revision: revision.current, refresh, refreshInBackground,
    change,
    add: (id: string) => run(() => controller.add(id), addedTo([id])),
    /** "Plan all": one toast that counts what was added ("2 plans added."), never the last title alone. */
    addMany: (ids: readonly string[]) => run(async () => {
      let last = await controller.read()
      for (const id of ids) {
        last = await controller.add(id)
        if (last.error) return last
      }
      return last
    }, addedTo(ids)),
    remove: (id: string) => run(() => controller.remove(id), removedFrom([id])),
    /** "Keep this, remove conflicts": one change, one toast naming every plan removed. */
    removeMany: (ids: readonly string[]) => run(async () => {
      let last = await controller.read()
      for (const id of ids) {
        last = await controller.remove(id)
        if (last.error) return last
      }
      return last
    }, removedFrom(ids)),
    recover: () => {
      if (window.confirm(SCHEDULE_RECOVERY_CONFIRMATION)) {
        void run(() => controller.recover())
      }
    },
  }
}
