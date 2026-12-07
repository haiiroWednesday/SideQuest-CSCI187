// Controller: interpret server-verified AI suggestions; Views never call a model SDK.
import { isAiDiscoverResult, type AiDiscoverResult, type AiEventSuggestion } from '../model/aiDiscovery'
import { formatEventDay, formatEventTime } from '../presentation/formatEvents'
import { keywordMatches, type SearchableEvent } from '../model/keywordSearch'

export type { AiDiscoverResult } from '../model/aiDiscovery'

export async function aiSearchAvailable(fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await fetcher('/api/ai/status', { credentials: 'same-origin', signal: AbortSignal.timeout(5000) })
    if (!response.ok) return false
    const value: unknown = await response.json()
    return Boolean(value && typeof value === 'object' && (value as { available?: unknown }).available === true)
  } catch { return false }
}

export async function requestAiDiscovery(
  query: string, signal?: AbortSignal, fetcher: typeof fetch = fetch,
): Promise<AiDiscoverResult> {
  const text = query.trim()
  if (text.length < 3 || text.length > 240) throw new Error('Enter 3–240 characters describing an activity.')
  // The server may spend 10s reading the catalog and 14s on the provider.
  const deadline = AbortSignal.timeout(30_000)
  const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
  let response: Response
  try {
    response = await fetcher('/api/ai/discover', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: text }), signal: requestSignal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Could not reach AI discovery. Try the regular event filters.')
  }
  let value: unknown
  try { value = await response.json() }
  catch { throw new Error('AI discovery returned an unreadable response.') }
  if (!response.ok) {
    const message = value && typeof value === 'object' && typeof (value as { error?: unknown }).error === 'string'
      ? (value as { error: string }).error : 'AI discovery is unavailable. Try again later.'
    throw new Error(message.slice(0, 180))
  }
  if (!isAiDiscoverResult(value)) throw new Error('AI discovery returned invalid event suggestions.')
  return value
}

// Match the app's existing campus-friendly date/time presentation convention.
export function aiSuggestionDetails(item: AiEventSuggestion): string {
  // No end in the listing: say so, and never show the assumed end as a real time.
  const when = item.endAssumed ? `${formatEventTime(item.start)}, end not given` : `${formatEventTime(item.start)}–${formatEventTime(item.end)}`
  return `${formatEventDay(item.date)} · ${when} · ${item.location}`
}

/** An event the plain word search can look through and then show like an AI suggestion. */
export type WordSearchable = SearchableEvent & Pick<AiEventSuggestion, 'date' | 'start' | 'end' | 'endAssumed'>
export const MIN_WORD_QUERY = 2

/** The listed events that contain the query's words (model/keywordSearch), best first. Used when the AI
 *  service is off or does not answer, so Ask SideQuest still finds events by name, host or place. */
export function searchByWords(events: readonly WordSearchable[], query: string): AiEventSuggestion[] {
  const byId = new Map(events.map(event => [event.id, event]))
  return keywordMatches(events, query).map(id => {
    const { title, date, start, end, location, endAssumed } = byId.get(id)!
    return { id, title, date, start, end, location, ...(endAssumed ? { endAssumed } : {}) }
  })
}
