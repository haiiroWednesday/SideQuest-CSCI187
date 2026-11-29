// Review-only building block. Never imported by the production posting flow.
// The caller must use the same origin-wide exclusive lock in every tab.
import { isCatalogId, type EventDraft } from '../../src/model/eventCatalog'

export const PENDING_POST_KEY = 'sidequest.pending-post.v1'
export const PENDING_POST_LOCK = 'sidequest.pending-post'
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type ExclusiveLock = <T>(action: () => T) => Promise<T>
export type PendingPost = {
  operationId: string
  retryCapability: string
  editCapability: string
  payload: string
}

export class PendingPostError extends Error {}
const isCapability = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)

export function webLocksPendingPostLock(locks: Pick<LockManager, 'request'> | undefined): ExclusiveLock {
  return async <T>(action: () => T): Promise<T> => {
    if (!locks) throw new PendingPostError('Safe cross-tab posting coordination is unavailable.')
    return locks.request(PENDING_POST_LOCK, { mode: 'exclusive' }, action)
  }
}

// Production would need a reviewed storage lifetime and digest/transport contract.
// The test fixture retains raw capabilities locally only, never in logs or URLs.
export function randomPendingPostCapability(crypto: Pick<Crypto, 'getRandomValues'>): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('')
}

export function pendingPostStore(
  storage: StoragePort, newId: () => string, newCapability: () => string, exclusive: ExclusiveLock,
) {
  function readLocked(): PendingPost | null {
    let value: string | null
    try { value = storage.getItem(PENDING_POST_KEY) } catch { throw new PendingPostError('Pending post storage is unavailable.') }
    if (value === null) return null
    try {
      const item: unknown = JSON.parse(value)
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw Error()
      const r = item as Record<string, unknown>
      if (Object.keys(r).sort().join(',') !== 'editCapability,operationId,payload,retryCapability' ||
          typeof r.operationId !== 'string' || !isCatalogId(r.operationId) || typeof r.payload !== 'string' ||
          !isCapability(r.retryCapability) || !isCapability(r.editCapability) || r.retryCapability === r.editCapability) throw Error()
      const payload: unknown = JSON.parse(r.payload)
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw Error()
      return { operationId: r.operationId, payload: r.payload, retryCapability: r.retryCapability, editCapability: r.editCapability }
    } catch { throw new PendingPostError('The pending post cannot be read.') }
  }
  return {
    read: () => exclusive(readLocked),
    prepare(draft: EventDraft): Promise<PendingPost> {
      return exclusive(() => {
        // Exact serialized payload, not yet a versioned canonical fingerprint.
        const payload = JSON.stringify(draft)
        const current = readLocked()
        if (current) {
          if (current.payload !== payload) throw new PendingPostError('Resolve the previous uncertain post before changing it.')
          return current
        }
        const operationId = newId(), retryCapability = newCapability(), editCapability = newCapability()
        if (!isCatalogId(operationId) || !isCapability(retryCapability) || !isCapability(editCapability) ||
            retryCapability === editCapability) throw new PendingPostError('Could not create independent post capabilities.')
        const pending = { operationId, payload, retryCapability, editCapability }
        try { storage.setItem(PENDING_POST_KEY, JSON.stringify(pending)) } catch { throw new PendingPostError('Pending post storage is unavailable.') }
        const saved = readLocked()
        if (!saved || saved.operationId !== operationId || saved.payload !== payload ||
            saved.retryCapability !== retryCapability || saved.editCapability !== editCapability) throw new PendingPostError('Could not retain the post identity.')
        return saved
      })
    },
    complete(operationId: string, retryCapability: string): Promise<void> {
      return exclusive(() => {
        const current = readLocked()
        if (!current || current.operationId !== operationId || current.retryCapability !== retryCapability)
          throw new PendingPostError('The pending post changed.')
        try { storage.removeItem(PENDING_POST_KEY) } catch { throw new PendingPostError('Could not clear the pending post.') }
        if (readLocked() !== null) throw new PendingPostError('Could not clear the pending post.')
      })
    },
  }
}
