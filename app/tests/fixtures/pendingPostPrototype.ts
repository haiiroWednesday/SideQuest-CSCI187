// Review-only building block: retain an uncertain post's identity and exact
// request across reloads. Not connected to the production posting flow yet.
import { isCatalogId, type EventDraft } from '../../src/model/eventCatalog'

export const PENDING_POST_KEY = 'sidequest.pending-post.v1'
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type PendingPost = { operationId: string; payload: string }

export class PendingPostError extends Error {}

export function pendingPostStore(storage: StoragePort, newId: () => string) {
  function read(): PendingPost | null {
    let value: string | null
    try { value = storage.getItem(PENDING_POST_KEY) } catch { throw new PendingPostError('Pending post storage is unavailable.') }
    if (value === null) return null
    try {
      const item: unknown = JSON.parse(value)
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw Error()
      const record = item as Record<string, unknown>
      if (Object.keys(record).sort().join(',') !== 'operationId,payload' || typeof record.operationId !== 'string' || !isCatalogId(record.operationId) || typeof record.payload !== 'string') throw Error()
      const payload: unknown = JSON.parse(record.payload)
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error()
      return { operationId: record.operationId, payload: record.payload }
    } catch { throw new PendingPostError('The pending post cannot be read.') }
  }
  return {
    read,
    prepare(draft: EventDraft): PendingPost {
      const payload = JSON.stringify(draft)
      const current = read()
      if (current) {
        if (current.payload !== payload) throw new PendingPostError('Resolve the previous uncertain post before changing it.')
        return current
      }
      const operationId = newId()
      if (!isCatalogId(operationId)) throw new PendingPostError('Could not create a post identity.')
      const pending = { operationId, payload }
      try { storage.setItem(PENDING_POST_KEY, JSON.stringify(pending)) } catch { throw new PendingPostError('Pending post storage is unavailable.') }
      // The caller must not send until storage actually retained the identity.
      const saved = read()
      if (!saved || saved.operationId !== operationId || saved.payload !== payload) throw new PendingPostError('Could not retain the post identity.')
      return saved
    },
    complete(operationId: string): void {
      const current = read()
      if (!current || current.operationId !== operationId) throw new PendingPostError('The pending post changed.')
      try { storage.removeItem(PENDING_POST_KEY) } catch { throw new PendingPostError('Could not clear the pending post.') }
    },
  }
}
