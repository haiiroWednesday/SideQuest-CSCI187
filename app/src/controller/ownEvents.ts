// CONTROLLER: which events this student may change. Two ways to own an event:
//  - signed in: the server lists the events this SCU account posted (Postgres decides, by row security);
//  - legacy local catalogs: the edit key this browser kept when it posted.
// Views ask canChangeEvent(id) and re-render through view/useOwnedEvents when the list arrives.
import { canEditEvent } from './editKeys'
import type { EventCatalogPort } from '../model/eventCatalog'

let owned = new Set<string>()
let version = 0
const listeners = new Set<() => void>()
const notify = () => { version++; for (const listener of listeners) listener() }

/** Replace the signed-in account's events (empty when signed out). */
export function setOwnedEvents(ids: Iterable<string>): void {
  const next = new Set(ids)
  if (next.size === owned.size && [...next].every(id => owned.has(id))) return
  owned = next
  notify()
}
export function addOwnedEvent(id: string): void { if (!owned.has(id)) { owned = new Set(owned).add(id); notify() } }
export function forgetOwnedEvent(id: string): void { if (owned.has(id)) { owned = new Set(owned); owned.delete(id); notify() } }
export function ownsEvent(id: string): boolean { return owned.has(id) }

/** True when this student can edit or delete the event: their account posted it, or this browser holds its key. */
export function canChangeEvent(id: string): boolean { return owned.has(id) || canEditEvent(id) }

/** For the view hook: subscribe to changes, and a counter that moves on every change. */
export function subscribeOwnedEvents(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener) } }
export function ownedEventsVersion(): number { return version }

/** Ask the catalog which events the signed-in account posted. A failure keeps the last list. */
export async function refreshOwnedEvents(catalog: EventCatalogPort, signedIn: boolean): Promise<void> {
  if (!signedIn || !catalog.ownIds) { setOwnedEvents([]); return }
  try { setOwnedEvents(await catalog.ownIds()) } catch { /* Edit and Delete stay as they were; the event itself is unaffected. */ }
}
