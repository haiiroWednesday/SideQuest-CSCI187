// Dec 5: on an iPhone the mic stayed on "Listening" and the button stopped responding, because the browser never
// reported that recognition had ended. These use a fake recognizer and fake timers to pin the fix.
import { describe, expect, it, vi } from 'vitest'
import { SILENCE_MS, STOP_WAIT_MS, startDictation } from '../src/controller/dictation'

type Fake = { onresult: ((e: unknown) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; stop: ReturnType<typeof vi.fn>; abort: ReturnType<typeof vi.fn> }
const setup = (endsOnStop: boolean) => {
  let made: Fake | null = null
  class Recognizer {
    lang = ''; continuous = false; interimResults = false; maxAlternatives = 1
    onresult: Fake['onresult'] = null; onerror: Fake['onerror'] = null; onend: Fake['onend'] = null
    start = vi.fn()
    stop = vi.fn(() => { if (endsOnStop) this.onend?.() })
    abort = vi.fn()
    constructor() { made = this as unknown as Fake }
  }
  const queue: { f: () => void; at: number }[] = []
  let now = 0
  const timers = { set: (f: () => void, ms: number) => { const t = { f, at: now + ms }; queue.push(t); return t }, clear: (t: unknown) => { const i = queue.indexOf(t as never); if (i >= 0) queue.splice(i, 1) } }
  const tick = (ms: number) => { now += ms; for (const t of [...queue].sort((a, b) => a.at - b.at)) if (t.at <= now && queue.includes(t)) { queue.splice(queue.indexOf(t), 1); t.f() } }
  const words: string[] = [], ends: string[] = []
  const stop = startDictation(w => words.push(w), why => ends.push(why), { webkitSpeechRecognition: Recognizer }, timers)
  const say = (text: string, final = false) => made!.onresult!({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: final })] })
  return { stop, tick, words, ends, say, rec: () => made! }
}

describe('the mic always comes back', () => {
  it('ends normally when the browser reports the end', () => {
    const t = setup(true)
    t.say('class MWF', true)
    t.stop()
    expect(t.ends).toEqual(['done'])
    expect(t.words.at(-1)).toBe('class MWF')
  })

  it('ends within the stop wait when the browser never reports the end (iPhone)', () => {
    const t = setup(false)
    t.say('class every Monday')
    t.stop()
    expect(t.ends).toEqual([])
    t.tick(STOP_WAIT_MS)
    expect(t.ends).toEqual(['done'])
    expect(t.rec().abort).toHaveBeenCalled()
    expect(t.words.at(-1)).toBe('class every Monday')
  })

  it('stops by itself after a long silence, and reports nothing heard', () => {
    const t = setup(false)
    t.tick(SILENCE_MS)
    expect(t.rec().stop).toHaveBeenCalled()
    t.tick(STOP_WAIT_MS)
    expect(t.ends).toEqual(['no-speech'])
  })

  it('reports the end once, even if the browser reports it late', () => {
    const t = setup(false)
    t.say('lab Wednesday', true)
    t.stop()
    t.tick(STOP_WAIT_MS)
    t.rec().onend?.()
    expect(t.ends).toEqual(['done'])
  })

  it('says when the microphone is blocked', () => {
    const t = setup(false)
    t.rec().onerror!({ error: 'not-allowed' })
    t.rec().onend!()
    expect(t.ends).toEqual(['denied'])
  })
})
