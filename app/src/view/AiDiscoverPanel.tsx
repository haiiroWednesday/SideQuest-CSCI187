// Optional AI suggestions for the PUBLIC catalog. The existing View and
// Controller remain responsible for actual event details and planning.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { aiSearchAvailable, requestAiDiscovery, aiSuggestionDetails, type AiDiscoverResult } from '../controller/aiDiscovery'
import { RoseBird } from './RoseBird'
import './ai-discovery.css'

/** One short line on what the AI's answer was checked against, in plain words (Nov 30). */
/** The postmark is stamped with today's date (Nov 30: it said Dec 2 every day). */
const todayStamp = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const shortDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
type TimeInterpretation = AiDiscoverResult['timeInterpretation']
/** "Dec 5" or "Dec 5 to Dec 6" for the days the question named, or '' when it named none. */
const askedDays = (t: TimeInterpretation) =>
  !t.date ? '' : t.dateEnd && t.dateEnd !== t.date ? `${shortDate(t.date)} to ${shortDate(t.dateEnd)}` : shortDate(t.date)

function aiTimeNote(t: TimeInterpretation): string {
  const days = askedDays(t)
  if (t.applied === 'full_window') return days ? `${days}, inside the times you asked for.` : 'Inside the days and times you asked for.'
  if (t.applied === 'date_range') return `${days}. Times not checked.`
  if (t.applied === 'date_only') return 'On the day you asked for. Times not checked.'
  return 'Ideas only. Check the time before you plan.'
}

/** An empty answer says what was searched and what to try next (Cyn, Nov 30: "gym" and "silly" came back blank). */
export function aiEmptyNote(t: TimeInterpretation): string {
  const days = askedDays(t)
  if (days && t.applied !== 'none') return `Nothing on campus fits that on ${days}. Try another day, or leave the day out.`
  return 'Nothing on campus fits that yet. Try a broader word, like "music" or "free food".'
}

export function AiDiscoverPanel({ visibleEventIds, onChoose }: {
  visibleEventIds: readonly string[]
  onChoose: (id: string) => void
}) {
  const [available, setAvailable] = useState(false)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<AiDiscoverResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const requestId = useRef(0)
  const controller = useRef<AbortController | null>(null)

  useEffect(() => {
    let mounted = true
    void aiSearchAvailable().then(value => { if (mounted) setAvailable(value) })
    return () => {
      mounted = false
      requestId.current += 1
      controller.current?.abort()
    }
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (query.trim().length < 3 || query.trim().length > 240) {
      setError('Enter 3–240 characters describing an activity.')
      return
    }
    const id = ++requestId.current
    controller.current?.abort()
    const next = new AbortController()
    controller.current = next
    setRunning(true)
    setError(null)
    setResult(null)
    try {
      const selected = await requestAiDiscovery(query, next.signal)
      if (requestId.current === id) setResult(selected)
    } catch (reason) {
      if (requestId.current === id && !next.signal.aborted) {
        setError(reason instanceof Error ? reason.message : 'AI discovery is unavailable.')
      }
    } finally {
      if (requestId.current === id) setRunning(false)
    }
  }

  if (!available) return null
  const listed = new Set(visibleEventIds)
  const hidden = result?.matches.filter(item => !listed.has(item.id)).length ?? 0
  // The letter card (Cyn, Nov 30, round 6): gold torn paper taped on, the maroon ASK stub, a round
  // postmark, the bird landing on its edge, and the wish written on ruled lines.
  return (
    <section className="sq-ai sq-ai-letter" aria-labelledby="sq-ai-heading">
      <span className="sq-ai-tape" aria-hidden="true" />
      <RoseBird act="rest" className="sq-ai-bird" />
      <div className="sq-ai-paper">
        <span className="sq-ai-stub" aria-hidden="true"><span>ASK · AI</span></span>
        <div className="sq-ai-body">
          <span className="sq-ai-postmark" aria-hidden="true"><span>SIDEQUEST<b>{todayStamp()}</b>SANTA CLARA</span></span>
          <h2 id="sq-ai-heading">Dear SideQuest,<span className="sq-visually-hidden"> (answers by AI)</span></h2>
          <form className="sq-ai-form" onSubmit={event => { void submit(event) }} role="search" aria-label="AI event suggestions">
            <div className="sq-ai-lines">
              <label htmlFor="sq-ai-query" className="sq-ai-prefix">I’m in the mood for</label>
              <input id="sq-ai-query" type="search" value={query} maxLength={240}
                onChange={event => setQuery(event.target.value)}
                placeholder="an art workshop this weekend" />
            </div>
            <button type="submit" disabled={running || query.trim().length < 3}>
              {running ? 'Finding…' : 'Find events'}
            </button>
          </form>
          {error && <p className="sq-ai-error" role="alert">{error}</p>}
          {running && <p role="status" className="sq-ai-note">Checking the public catalog…</p>}
          {result && (
            <div className="sq-ai-results" aria-live="polite">
              <p className="sq-ai-note">
                {aiTimeNote(result.timeInterpretation)}
              </p>
              {result.matches.length ? (
                <ul>
                  {result.matches.map(item => (
                    <li key={item.id}>
                      {listed.has(item.id) ? (
                        <button type="button" onClick={() => onChoose(item.id)}
                          aria-label={`View AI suggestion for ${item.title}`}>
                          <strong>{item.title}</strong>
                          <small>{aiSuggestionDetails(item)}</small>
                        </button>
                      ) : (
                        <span className="sq-ai-hidden-result">
                          <strong>{item.title}</strong>
                          <small>Outside the current Discover filter</small>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="sq-ai-note">{aiEmptyNote(result.timeInterpretation)}</p>}
              {hidden > 0 && <p className="sq-ai-note">Clear the free-time filter above to view {hidden} hidden suggestion{hidden === 1 ? '' : 's'}.</p>}
              {result.catalogTruncated && <p className="sq-ai-note">Only the soonest events were checked. Name a day to look further ahead.</p>}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
