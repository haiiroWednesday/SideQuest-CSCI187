// A public source listing with a verified start and no published end.
// Deliberately separate from CampusEvent: cannot enter scheduling, posting or export.
import { CATALOG_LIMITS, campusNow } from './eventCatalog'
import { isValidDate, toMinutes } from './events'
import { parseScuCalendarSource, scuCalendarId } from './scuCalendarId'

export type UnknownEndEvent = {
  id: string; title: string; hostName: string; location: string
  date: string; start: string; end: null; sourceUrl: string
}
export type StartWindow = { date: string; start: string; end: string }

export function parseUnknownEndEvent(value: unknown): UnknownEndEvent | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  const { id, title, hostName, location, date, start, end, sourceUrl } = v
  if (typeof id !== 'string' || typeof title !== 'string' || typeof hostName !== 'string' ||
      typeof location !== 'string' || typeof date !== 'string' || typeof start !== 'string' ||
      typeof sourceUrl !== 'string' || end !== null) return null
  if (!title.trim() || title.length > CATALOG_LIMITS.title || !hostName.trim() ||
      hostName.length > CATALOG_LIMITS.hostName || !location.trim() || location.length > CATALOG_LIMITS.location ||
      !isValidDate(date) || toMinutes(start) === null) return null
  const source = parseScuCalendarSource(sourceUrl)
  if (!source || scuCalendarId(source.occurrenceId) !== id) return null
  return { id, title, hostName, location, date, start, end, sourceUrl: source.href }
}

export function startsInFuture(event: UnknownEndEvent, now: Date): boolean {
  const campus = campusNow(now)
  // After the start, we cannot know whether it is still running.
  return event.date > campus.date || (event.date === campus.date && event.start >= campus.time)
}

export function startsInWindow(event: UnknownEndEvent, window: StartWindow): boolean {
  const start = toMinutes(event.start), from = toMinutes(window.start), until = toMinutes(window.end)
  return event.date === window.date && start !== null && from !== null && until !== null &&
    from < until && from <= start && start < until
}
