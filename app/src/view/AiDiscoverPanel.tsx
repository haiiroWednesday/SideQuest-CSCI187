// Ask SideQuest: AI suggestions for the PUBLIC catalog, or a plain word search when the AI service is off
// or does not answer. The existing View and Controller remain responsible for event details and planning.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { aiSearchAvailable, requestAiDiscovery, aiSuggestionDetails, searchByWords, MIN_WORD_QUERY, type AiDiscoverResult, type WordSearchable } from '../controller/aiDiscovery'
import { RoseBird } from './RoseBird'
import './ai-discovery.css'

/** One short line on what the AI's answer was checked against, in plain words (Nov 30). */
/** The postmark is stamped with today's date (Nov 30: it said Dec 2 every day). */
const todayStamp = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' })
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

/** An empty answer says what was searched and what to try next. */
export function aiEmptyNote(t: TimeInterpretation): string {
  const days = askedDays(t)
  if (days && t.applied !== 'none') return `Nothing on campus fits that on ${days}. Try another day, or leave the day out.`
  return 'Nothing on campus fits that yet. Try a broader word, like "music" or "free food".'
}

/** What a word search answers: the events with those words, or why there are none. */
const WORDS_NOTE = 'Events with those words in the name, host or place.'
const WORDS_FALLBACK_NOTE = 'The AI did not answer, so these have your words in the name, host or place.'
const WORDS_EMPTY = 'Nothing listed has those words. Try another word, like "music" or "free food".'

export function AiDiscoverPanel({ visibleEventIds, searchable, onChoose }: {
  visibleEventIds: readonly string[]
  /** The listed events, for the plain word search. */
  searchable: readonly WordSearchable[]
  onChoose: (id: string) => void
}) {
  const [available, setAvailable] = useState(false)
  /** Set when the answer came from the word search: the note to show above it. */
  const [wordsNote, setWordsNote] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<AiDiscoverResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const requestId = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const currentSearchable = useRef(searchable)
  currentSearchable.current = searchable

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
    const words = (note: string) => {
      setResult({ matches: searchByWords(currentSearchable.current, query), timeInterpretation: { date: null, start: null, end: null, applied: 'none' }, catalogTruncated: false })
      setWordsNote(note)
      setError(null)
    }
    if (!available) {
      if (query.trim().length < MIN_WORD_QUERY) { setError('Type a word or two, like "music" or "free food".'); return }
      words(WORDS_NOTE)
      return
    }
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
    setWordsNote(null)
    try {
      const selected = await requestAiDiscovery(query, next.signal)
      if (requestId.current === id) setResult(selected)
    } catch {
      // The AI did not answer: the student still gets the events that have their words.
      if (requestId.current === id && !next.signal.aborted) words(WORDS_FALLBACK_NOTE)
    } finally {
      if (requestId.current === id) setRunning(false)
    }
  }

  const listed = new Set(visibleEventIds)
  const currentById = new Map(searchable.map(item => [item.id, item]))
  // Word search is local: recompute when the displayed catalog changes. AI ranking stays
  // intact, but visible suggestions use the current catalog's facts, not the old response.
  const matches = wordsNote ? searchByWords(searchable, query) : result?.matches.map(item => currentById.get(item.id) ?? item) ?? []
  const hidden = matches.filter(item => !listed.has(item.id)).length
  const changed = !wordsNote && result?.matches.some(item => {
    const current = currentById.get(item.id)
    return current && (current.date !== item.date || current.start !== item.start || current.end !== item.end || current.endAssumed !== item.endAssumed)
  })
  const uncertainEnd = matches.some(item => item.endAssumed)
  // The letter card: gold torn paper taped on, the maroon ASK stub, a round
  // postmark, the bird landing on its edge, and the wish written on ruled lines.
  return (
    <section className="sq-ai sq-ai-letter" aria-labelledby="sq-ai-heading">
      <span className="sq-ai-tape" aria-hidden="true" />
      <RoseBird act="rest" className="sq-ai-bird" />
      <div className="sq-ai-paper">
        <span className="sq-ai-stub" aria-hidden="true"><span>{available ? 'ASK · AI' : 'ASK'}</span></span>
        <div className="sq-ai-body">
          <span className="sq-ai-postmark" aria-hidden="true"><span>SIDEQUEST<b>{todayStamp()}</b>SANTA CLARA</span></span>
          <h2 id="sq-ai-heading">Dear SideQuest,{available && <span className="sq-visually-hidden"> (answers by AI)</span>}</h2>
          <form className="sq-ai-form" onSubmit={event => { void submit(event) }} role="search" aria-label={available ? 'AI event suggestions' : 'Search events'}>
            <div className="sq-ai-lines">
              <label htmlFor="sq-ai-query" className="sq-ai-prefix">I’m in the mood for</label>
              <input id="sq-ai-query" type="search" value={query} maxLength={240}
                onChange={event => {
                  requestId.current++
                  controller.current?.abort()
                  setQuery(event.target.value)
                  setRunning(false)
                  setResult(null)
                  setWordsNote(null)
                  setError(null)
                }}
                placeholder="an art workshop this weekend" />
            </div>
            <button type="submit" disabled={running || query.trim().length < (available ? 3 : MIN_WORD_QUERY)}>
              {running ? 'Finding…' : 'Find events'}
            </button>
          </form>
          {error && <p className="sq-ai-error" role="alert">{error}</p>}
          {running && <p role="status" className="sq-ai-note">Checking the public catalog…</p>}
          {result && (
            <div className="sq-ai-results" aria-live="polite">
              <p className="sq-ai-note">
                {wordsNote ?? (changed ? 'Event times have changed. Check the current details before planning.' : uncertainEnd && result.timeInterpretation.applied === 'full_window' ? 'Likely fits the times you asked for. Some end times are estimated.' : aiTimeNote(result.timeInterpretation))}
              </p>
              {matches.length ? (
                <ul>
                  {matches.map(item => (
                    <li key={item.id}>
                      {listed.has(item.id) ? (
                        <button type="button" onClick={() => onChoose(item.id)}
                          aria-label={wordsNote ? `View ${item.title}` : `View AI suggestion for ${item.title}`}>
                          <strong>{item.title}</strong>
                          <small>{aiSuggestionDetails(item)}</small>
                        </button>
                      ) : (
                        <span className="sq-ai-hidden-result">
                          <strong>{item.title}</strong>
                          <small>Not in the current Discover list</small>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="sq-ai-note">{wordsNote ? WORDS_EMPTY : aiEmptyNote(result.timeInterpretation)}</p>}
              {hidden > 0 && <p className="sq-ai-note">{hidden} suggestion{hidden === 1 ? ' is' : 's are'} outside the current list. Adjust filters or search again.</p>}
              {result.catalogTruncated && <p className="sq-ai-note">Only the soonest events were checked. Name a day to look further ahead.</p>}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
