// CONTROLLER: the phone or laptop microphone, through the browser's speech recognition.
// Starts only after a tap, stops on the next tap or after a pause. SideQuest stores no audio and
// sends none: the browser turns speech into words, and the words go where typed words go.
// Some browsers recognise speech on their maker's servers; the panel says so next to the mic.

export type DictationEnd = 'done' | 'denied' | 'no-speech' | 'unsupported' | 'failed'

type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type RecognitionCtor = new () => Recognition

function ctor(host: unknown = typeof window !== 'undefined' ? window : undefined): RecognitionCtor | null {
  const w = host as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor } | undefined
  return w?.SpeechRecognition ?? w?.webkitSpeechRecognition ?? null
}

export const dictationSupported = (host?: unknown) => ctor(host) !== null

/** How long a stop may wait for the browser to say it has finished, and how long silence may last. */
export const STOP_WAIT_MS = 1500
export const SILENCE_MS = 10_000

/**
 * Listens once. `onWords` gets the whole text so far (final words plus the guess in progress). Returns stop().
 * Dec 5: on an iPhone the browser sometimes never reports that it finished, which left "Listening" on screen and
 * the mic button dead. Now a stop ends listening within STOP_WAIT_MS whatever the browser does, silence ends it
 * after SILENCE_MS, and `onEnd` is called exactly once. Words already heard stay in the box.
 */
export function startDictation(onWords: (text: string) => void, onEnd: (why: DictationEnd) => void, host?: unknown,
  timers: { set: (f: () => void, ms: number) => unknown; clear: (t: unknown) => void } = { set: (f, ms) => setTimeout(f, ms), clear: t => clearTimeout(t as ReturnType<typeof setTimeout>) }): () => void {
  const Ctor = ctor(host)
  if (!Ctor) { onEnd('unsupported'); return () => {} }
  const r = new Ctor()
  r.lang = 'en-US'; r.continuous = false; r.interimResults = true; r.maxAlternatives = 1
  let finalText = '', why: DictationEnd = 'done', heard = false, ended = false
  let quiet: unknown = null, forced: unknown = null
  const finish = () => {
    if (ended) return
    ended = true
    timers.clear(quiet); timers.clear(forced)
    r.onresult = null; r.onerror = null; r.onend = null
    onEnd(why === 'done' && !heard ? 'no-speech' : why)
  }
  const stopNow = () => {
    if (ended) return
    try { r.stop() } catch { /* already stopped */ }
    if (forced === null) forced = timers.set(() => { try { r.abort() } catch { /* gone */ } finish() }, STOP_WAIT_MS)
  }
  const resetQuiet = () => { timers.clear(quiet); quiet = timers.set(stopNow, SILENCE_MS) }
  r.onresult = e => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const piece = e.results[i][0]?.transcript ?? ''
      if (e.results[i].isFinal) finalText += piece; else interim += piece
    }
    heard = heard || Boolean((finalText + interim).trim())
    onWords((finalText + interim).replace(/\s+/g, ' ').trim())
    resetQuiet()
  }
  r.onerror = e => { why = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'no-speech' ? 'no-speech' : e.error === 'aborted' ? why : 'failed' }
  r.onend = finish
  try { r.start() } catch { onEnd('failed'); return () => {} }
  resetQuiet()
  return stopNow
}

export const DICTATION_SAY: Record<Exclude<DictationEnd, 'done'>, string> = {
  denied: 'Microphone access is off.',
  'no-speech': 'Didn’t catch that. Tap the mic to try again.',
  unsupported: 'Voice input isn’t available in this browser. Type it instead.',
  failed: 'Voice input stopped. Type it instead, or tap the mic to try again.',
}
