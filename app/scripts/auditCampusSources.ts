// Read-only source contract probe using the production calendar adapters.
// No database access, timers, credentials, publication or user data.
import { CLUB_CALENDARS, createCampusCalendarCatalog, type CampusCalendarSource } from '../server/campusCalendars'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'

export const CANDIDATE_CALENDARS: readonly CampusCalendarSource[] = [
  // Official subscription link: https://law.scu.edu/centers/hightech/current-students/info-for-1ls/
  // Public ICS retrieval and undergraduate eligibility have NOT been verified.
  { kind: 'google', id: 'scu-datta-high-tech-law', name: 'Datta Center for High Tech Law',
    calendarId: 'c_cropos3j8tlplet0ssngdq0e90@group.calendar.google.com' },
]

export type SourceReceipt = {
  id: string
  name: string
  status: 'ok' | 'empty' | 'failed'
  eligibleCount: number | null
  checkedAt: string
  elapsedMs: number
  error?: string
}

export async function probeCampusSource(source: CampusCalendarSource, fetcher: typeof fetch = fetch,
  clock: () => number = Date.now): Promise<SourceReceipt> {
  const start = clock()
  const base: EventCatalogPort = {
    async create() { throw new Error('Read-only audit') },
    async listUpcoming(): Promise<CampusEvent[]> { return [] },
    async getById() { return null },
  }
  // Separate instances ensure a source's failure cannot be masked by another
  // source or by a stale snapshot. Run serially to bound memory usage.
  let reason: string | undefined
  const live = createCampusCalendarCatalog(base, { publish() {} }, {
    sources: [source], fetcher, clock, log: message => { reason = message.slice(0, 240) },
  })
  const result = (status: SourceReceipt['status'], eligibleCount: number | null): SourceReceipt => ({
    id: source.id, name: source.name, status, eligibleCount,
    checkedAt: new Date(clock()).toISOString(), elapsedMs: Math.max(0, clock() - start),
    ...(status === 'failed' && reason ? { error: reason } : {}),
  })
  if (!await live.refresh()) return result('failed', null)
  const events = await live.catalog.listUpcoming()
  return result(events.length ? 'ok' : 'empty', events.length)
}

export async function auditCampusSources(sources: readonly CampusCalendarSource[],
  fetcher: typeof fetch = fetch, clock: () => number = Date.now): Promise<SourceReceipt[]> {
  const receipts: SourceReceipt[] = []
  for (const source of sources) receipts.push(await probeCampusSource(source, fetcher, clock))
  return receipts
}

export function auditSelection(args: string[]): readonly CampusCalendarSource[] {
  if (args.length === 0) return CLUB_CALENDARS
  if (args.length === 1 && args[0] === '--candidates') return CANDIDATE_CALENDARS
  throw new Error('Usage: audit-campus-sources [--candidates]')
}
