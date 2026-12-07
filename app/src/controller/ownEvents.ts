// CONTROLLER: which events this student may change. Two ways to own an event:
//  - signed in: the server lists the events this SCU account posted (Postgres decides, by row security);
//  - legacy local catalogs: the edit key this browser kept when it posted.
// Views ask canChangeEvent(id) and re-render through view/useOwnedEvents when the list arrives.
import { canEditEvent } from './editKeys'
import type { EventCatalogPort } from '../model/eventCatalog'

let owned = new Set<string>()
let version = 0
let scope: EventCatalogPort | null = null
let epoch = 0
let request = 0
let pending: Map<string, boolean> | null = null
const listeners = new Set<() => void>()
const notify = () => { version++; for (const listener of listeners) listener() }

/** Replace the signed-in account's events (empty when signed out). */
function replaceOwnedEvents(ids: Iterable<string>): void {
  const next = new Set(ids)
  if (next.size === owned.size && [...next].every(id => owned.has(id))) return
  owned = next
  notify()
}
export function setOwnedEvents(ids: Iterable<string>): void {
  scope = null
  epoch++
  request++
  pending = null
  replaceOwnedEvents(ids)
}

/** Capture the session before an asynchronous post/delete, not after the response. */
export function captureOwnershipChange(catalog: EventCatalogPort) {
  const started = epoch
  return (id: string, present: boolean) => {
    if (started !== epoch || (scope !== null && scope !== catalog)) return
    pending?.set(id, present)
    if (present === owned.has(id)) return
    const next = new Set(owned)
    if (present) next.add(id)
    else next.delete(id)
    replaceOwnedEvents(next)
  }
}
export function ownsEvent(id: string): boolean { return owned.has(id) }

/** True when this student can edit or delete the event: their account posted it, or this browser holds its key. */
export function canChangeEvent(id: string): boolean { return owned.has(id) || canEditEvent(id) }

/** For the view hook: subscribe to changes, and a counter that moves on every change. */
export function subscribeOwnedEvents(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener) } }
export function ownedEventsVersion(): number { return version }

/** A failed refresh keeps only the current account's list. Late responses cannot cross sessions. */
export async function refreshOwnedEvents(catalog: EventCatalogPort, signedIn: boolean): Promise<void> {
  if (!signedIn || !catalog.ownIds) { setOwnedEvents([]); return }
  if (scope !== catalog) {
    scope = catalog
    epoch++
    replaceOwnedEvents([])
  }
  const id = ++request
  const changes = new Map<string, boolean>()
  pending = changes
  try {
    const ids = new Set(await catalog.ownIds())
    if (id !== request) return
    // A successful post/delete during the read is newer than its snapshot.
    for (const [eventId, present] of changes) {
      if (present) ids.add(eventId)
      else ids.delete(eventId)
    }
    replaceOwnedEvents(ids)
  } catch { /* Keep the current account's last confirmed list. */ }
  finally { if (id === request) pending = null }
}
