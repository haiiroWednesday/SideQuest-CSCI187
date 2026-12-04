// VIEW: SideQuest's own bird, the rose hummingbird from the design kit, recorded from the live bird so its
// flights are kept. Each place gets one behaviour: it flies in and hovers by Sign in, flies to a flower
// and sips at the end of Discover, flies in and lands on a wire when nothing is planned, lands and
// tilts its head when nothing is found, and darts away once when an event is posted.
// It starts flying when it comes into view, then settles into its loop.
// Decoration only: hidden from screen readers. With reduced motion it is shown settled and still,
// and the dart, which only celebrates, does not show at all.
import { useEffect, useRef, useState } from 'react'
import hoverIn from './assets/rose-bird/bird-hover-in.webp'
import hover from './assets/rose-bird/bird-hover.webp'
import hoverStill from './assets/rose-bird/bird-hover-still.webp'
import sipIn from './assets/rose-bird/bird-sip-in.webp'
import sip from './assets/rose-bird/bird-sip.webp'
import sipStill from './assets/rose-bird/bird-sip-still.webp'
import restIn from './assets/rose-bird/bird-rest-in.webp'
import rest from './assets/rose-bird/bird-rest.webp'
import restStill from './assets/rose-bird/bird-rest-still.webp'
import tiltMid from './assets/rose-bird/bird-tilt-mid.webp'
import tilt from './assets/rose-bird/bird-tilt.webp'
import tiltStill from './assets/rose-bird/bird-tilt-still.webp'
import dart from './assets/rose-bird/bird-dart.webp'
import './rose-bird.css'

const FRAME = 66 // ms: the recordings run at 15 frames a second
type Act = { flight: readonly (readonly [string, number])[]; loop: string | null; still: string | null; w: number; h: number }
const ACTS = {
  hover: { flight: [[hoverIn, 51 * FRAME]], loop: hover, still: hoverStill, w: 320, h: 203 },
  sip: { flight: [[sipIn, 26 * FRAME]], loop: sip, still: sipStill, w: 480, h: 324 },
  rest: { flight: [[restIn, 49 * FRAME]], loop: rest, still: restStill, w: 480, h: 324 },
  tilt: { flight: [[restIn, 49 * FRAME], [tiltMid, 17 * FRAME]], loop: tilt, still: tiltStill, w: 480, h: 324 },
  dart: { flight: [[dart, 11 * FRAME]], loop: null, still: null, w: 480, h: 282 },
} satisfies Record<string, Act>
export type BirdAct = keyof typeof ACTS

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function RoseBird({ act, className = '' }: { act: BirdAct; className?: string }) {
  const a: Act = ACTS[act]
  const box = useRef<HTMLSpanElement>(null)
  // Which picture shows: -1 before it is seen, then each flight in turn, then the loop.
  const [stage, setStage] = useState(-1)
  const [still] = useState(calm)

  useEffect(() => {
    if (still || !box.current) return
    const timers: number[] = []
    const fly = () => {
      for (const [src] of a.flight) { const i = new Image(); i.src = src }
      if (a.loop) { const i = new Image(); i.src = a.loop }
      let at = 0
      setStage(0)
      a.flight.forEach(([, ms], k) => { at += ms; timers.push(window.setTimeout(() => setStage(k + 1), at)) })
    }
    if (typeof IntersectionObserver !== 'function') { fly(); return () => timers.forEach(clearTimeout) }
    const watch = new IntersectionObserver(seen => { if (seen.some(e => e.isIntersecting)) { watch.disconnect(); fly() } }, { threshold: 0.35 })
    watch.observe(box.current)
    return () => { watch.disconnect(); timers.forEach(clearTimeout) }
  }, [a, still])

  if (still && !a.still) return null
  const src = still ? a.still
    : stage < 0 ? null
    : stage < a.flight.length ? a.flight[stage][0]
    : a.loop
  return (
    <span ref={box} className={`sq-rosebird sq-rosebird-${act} ${className}`.trim()} aria-hidden="true" style={{ aspectRatio: `${a.w} / ${a.h}` }}
      data-stage={still ? 'still' : stage < 0 ? 'waiting' : stage < a.flight.length ? 'flying' : a.loop ? 'settled' : 'gone'}>
      {src && <img key={src} src={src} alt="" width={a.w} height={a.h} decoding="async" draggable={false} />}
    </span>
  )
}
