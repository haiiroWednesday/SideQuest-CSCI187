import { parseUnknownEndEvent, startsInFuture, startsInWindow, type UnknownEndEvent, type StartWindow } from '../model/undatedEndEvent'
import { suggestedEventCategory, type EventCategory } from '../model/eventCategories'
import { displayDate, displayTime } from './findEvents'

export type { UnknownEndEvent, StartWindow }
export type UnknownEndLoad = { status: 'disabled' | 'unavailable' } | { status: 'ready'; events: UnknownEndEvent[] }

export async function loadUnknownEnds(signal: AbortSignal): Promise<UnknownEndLoad> {
  const response = await fetch('/api/discover/unknown-end', { signal, cache: 'no-store' })
  if (response.status === 404) return { status: 'disabled' }
  if (!response.ok) return { status: 'unavailable' }
  const data: unknown = await response.json()
  if (!Array.isArray(data)) return { status: 'unavailable' }
  const events = data.map(parseUnknownEndEvent)
  if (events.some(event => event === null)) return { status: 'unavailable' }
  return { status: 'ready', events: events.filter((event): event is UnknownEndEvent => event !== null) }
}

export function presentUnknownEnds(events: readonly UnknownEndEvent[], options: {
  windows?: readonly StartWindow[]; categories: readonly EventCategory[]; hasTags: boolean; now: Date; knownIds?: ReadonlySet<string>
}) {
  if (options.hasTags) return []
  return events.filter(event => !options.knownIds?.has(event.id) && startsInFuture(event, options.now) &&
    (!options.categories.length || options.categories.includes(suggestedEventCategory(event))) &&
    (options.windows === undefined || options.windows.some(window => startsInWindow(event, window))))
    .map(event => ({ id: event.id, title: event.title, host: event.hostName, location: event.location,
      when: displayDate(event.date) + ' · ' + displayTime(event.start), sourceUrl: event.sourceUrl }))
}
