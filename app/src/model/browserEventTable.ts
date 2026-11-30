// BROWSER-ONLY ADAPTER: persist a local catalog when shared storage is absent.
// Local storage persists on this browser only; it does not sync between browser profiles or devices.
// Demonstrate a shared catalog using the configured server, not this fallback.
// This key is separate from the archived M1 event-storage key.
import { toSqlTime, type EditableEventRow, type EventRow, type EventTable, type NewEventRow } from './eventCatalog'

export const LOCAL_CATALOG_KEY = 'sidequest.local-catalog.v1'
/** Edit key hashes for events posted in this browser, by event ID (the browser copy of public.event_edit_keys). */
export const LOCAL_EDIT_HASHES_KEY = 'sidequest.local-edit-hashes.v1'

function readHashes(storage: CatalogStorage): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(LOCAL_EDIT_HASHES_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, string> : {}
  } catch { return {} }
}

export type CatalogStorage = Pick<Storage, 'getItem' | 'setItem'>

function isEventRow(value: unknown): value is EventRow {
  if (typeof value !== 'object' || value === null) return false
  const row = value as Record<string, unknown>
  return ['id', 'title', 'host_name', 'description', 'location', 'event_date', 'start_time', 'end_time']
    .every(key => typeof row[key] === 'string')
}

// Throw on unreadable data instead of treating it as empty. The catalog then
// reports 'unavailable', and a later insert can never overwrite the damaged value.
function readRows(storage: CatalogStorage): EventRow[] {
  const saved = storage.getItem(LOCAL_CATALOG_KEY)
  if (saved === null) return []
  const parsed: unknown = JSON.parse(saved)
  if (!Array.isArray(parsed) || !parsed.every(isEventRow)) {
    throw new Error(`Unreadable data under ${LOCAL_CATALOG_KEY}; it was left untouched.`)
  }
  return parsed
}

export function createBrowserEventTable(
  storage: CatalogStorage,
  newId: () => string = () => crypto.randomUUID(),
): EventTable {
  return {
    async insert(row: NewEventRow) {
      // Read the latest rows on every insert, so a post from another tab is kept.
      const rows = readRows(storage)
      const id = newId()
      if (rows.some(existing => existing.id === id)) throw new Error(`Duplicate event ID ${id}`)
      const stored: EventRow = { ...row, id, start_time: toSqlTime(row.start_time), end_time: toSqlTime(row.end_time) }
      storage.setItem(LOCAL_CATALOG_KEY, JSON.stringify([...rows, stored]))
      return stored
    },
    async claimEditKey(id: string, keyHash: string) {
      const hashes = readHashes(storage)
      if (hashes[id] || !readRows(storage).some(row => row.id === id)) return false
      storage.setItem(LOCAL_EDIT_HASHES_KEY, JSON.stringify({ ...hashes, [id]: keyHash }))
      return true
    },
    async updateWithKey(id: string, keyHash: string, changes: EditableEventRow) {
      // Read the latest rows, so a post from another tab is kept.
      const rows = readRows(storage)
      const at = rows.findIndex(row => row.id === id)
      if (at < 0 || readHashes(storage)[id] !== keyHash) return null
      const stored: EventRow = { ...rows[at], ...changes, id, start_time: toSqlTime(changes.start_time), end_time: toSqlTime(changes.end_time) }
      storage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(rows.map((row, i) => i === at ? stored : row)))
      return stored
    },
    // Browser-only catalog: an event posted in this browser (it holds the edit key) may be deleted here.
    // Sample events and other tabs' damaged data are never removed.
    async deleteOwned(id: string) {
      const rows = readRows(storage)
      const hashes = readHashes(storage)
      if (!hashes[id] || !rows.some(row => row.id === id)) return false
      storage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(rows.filter(row => row.id !== id)))
      const { [id]: _gone, ...rest } = hashes
      storage.setItem(LOCAL_EDIT_HASHES_KEY, JSON.stringify(rest))
      return true
    },
    async selectFromDate(date: string) {
      return readRows(storage).filter(row => row.event_date >= date)
    },
    async selectById(id: string) {
      return readRows(storage).find(row => row.id === id) ?? null
    },
  }
}

/** True when this browser holds catalog data that cannot be read (damaged), as opposed to none. */
export function browserCatalogUnreadable(storage: CatalogStorage): boolean {
  try { readRows(storage); return false } catch { return true }
}

/** Recovery, only after the student agrees: keep every row that still reads as an event and drop
 *  the rest, the same way My Schedule recovers valid plans. Returns false when it could not save. */
export function recoverBrowserCatalog(storage: CatalogStorage): boolean {
  let parsed: unknown = []
  try { parsed = JSON.parse(storage.getItem(LOCAL_CATALOG_KEY) ?? '[]') } catch { parsed = [] }
  const rows = Array.isArray(parsed) ? parsed.filter(isEventRow) : []
  try { storage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(rows)); return true } catch { return false }
}
