// CONTROLLER: the edit keys this browser holds, one per event it posted. A key is the only way to change
// an event (there are no accounts), so it stays on this device and is sent only when saving an edit.
import { isEditKey } from '../model/eventCatalog'
import { deviceStorage } from '../model/deviceStorage'

export const EDIT_KEYS_KEY = 'sidequest.edit-keys.v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>

function read(storage: Store): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(EDIT_KEYS_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).filter(([, key]) => isEditKey(key))) as Record<string, string>
  } catch { return {} }
}

export function saveEditKey(eventId: string, key: string, storage: Store = deviceStorage()): void {
  if (!isEditKey(key)) return
  try { storage.setItem(EDIT_KEYS_KEY, JSON.stringify({ ...read(storage), [eventId]: key })) } catch { /* storage full or blocked: no editing later */ }
}

export function editKeyFor(eventId: string, storage: Store = deviceStorage()): string | null {
  return read(storage)[eventId] ?? null
}

/** True when this browser posted the event and can change it. */
export function canEditEvent(eventId: string, storage: Store = deviceStorage()): boolean {
  return editKeyFor(eventId, storage) !== null
}
