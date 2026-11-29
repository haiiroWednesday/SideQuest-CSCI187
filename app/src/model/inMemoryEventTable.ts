// TEST FIXTURE: an in-memory EventTable for tests; records disappear when its backing Map is discarded.
// Assign IDs and return HH:mm:ss times to match the SQL adapter's contract.
import { toSqlTime, type EditableEventRow, type EventRow, type EventTable, type NewEventRow } from './eventCatalog'

export type InMemoryEventTable = EventTable & {
  // The rows as stored. Tests can inspect them or share them between
  // two catalog instances to imitate two browsers on one database.
  readonly rows: Map<string, EventRow>
  /** Edit key hashes by event ID, like public.event_edit_keys. */
  readonly keys: Map<string, string>
}

export function createInMemoryEventTable(
  rows: Map<string, EventRow> = new Map(),
  newId: () => string = () => crypto.randomUUID(),
  keys: Map<string, string> = new Map(),
): InMemoryEventTable {
  return {
    rows,
    keys,
    async claimEditKey(id: string, keyHash: string) {
      // Once per event, like the SQL function.
      if (!rows.has(id) || keys.has(id)) return false
      keys.set(id, keyHash)
      return true
    },
    async updateWithKey(id: string, keyHash: string, changes: EditableEventRow) {
      const row = rows.get(id)
      if (!row || keys.get(id) !== keyHash) return null
      const stored: EventRow = { ...row, ...changes, id, start_time: toSqlTime(changes.start_time), end_time: toSqlTime(changes.end_time) }
      rows.set(id, stored)
      return { ...stored }
    },
    async insert(row: NewEventRow) {
      const id = newId()
      // A real primary key rejects a reused ID instead of overwriting the row.
      if (rows.has(id)) throw new Error(`duplicate key value violates unique constraint "events_pkey" (${id})`)
      const stored: EventRow = { ...row, id, start_time: toSqlTime(row.start_time), end_time: toSqlTime(row.end_time) }
      rows.set(id, stored)
      return { ...stored }
    },
    async selectFromDate(date: string) {
      return [...rows.values()].filter(row => row.event_date >= date).map(row => ({ ...row }))
    },
    async selectById(id: string) {
      const row = rows.get(id)
      return row ? { ...row } : null
    },
  }
}
