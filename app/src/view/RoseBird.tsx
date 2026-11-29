// VIEW: SideQuest's own bird, the rose hummingbird from Cyn's kit, in motion. Each behaviour has a
// place: it hovers on sign-in, sips at the end of Discover, tilts its head when nothing is found,
// rests on a wire when nothing is planned, and darts off once when an event is posted.
// Decoration only: it says nothing a screen reader needs. With reduced motion it holds still
// (and the dart, which only celebrates, does not show at all).
import hover from './assets/rose-bird/bird-hover.webp'
import hoverStill from './assets/rose-bird/bird-hover-still.webp'
import sip from './assets/rose-bird/bird-sip.webp'
import sipStill from './assets/rose-bird/bird-sip-still.webp'
import tilt from './assets/rose-bird/bird-tilt.webp'
import tiltStill from './assets/rose-bird/bird-tilt-still.webp'
import rest from './assets/rose-bird/bird-rest.webp'
import restStill from './assets/rose-bird/bird-rest-still.webp'
import dart from './assets/rose-bird/bird-dart.webp'
import './rose-bird.css'

const ACTS = {
  hover: { moving: hover, still: hoverStill, w: 194, h: 194 },
  sip: { moving: sip, still: sipStill, w: 210, h: 182 },
  tilt: { moving: tilt, still: tiltStill, w: 215, h: 162 },
  rest: { moving: rest, still: restStill, w: 215, h: 167 },
  dart: { moving: dart, still: null, w: 300, h: 199 },
} as const
export type BirdAct = keyof typeof ACTS

export function RoseBird({ act, className = '' }: { act: BirdAct; className?: string }) {
  const a = ACTS[act]
  return (
    <span className={`sq-rosebird sq-rosebird-${act} ${className}`.trim()} aria-hidden="true">
      <picture>
        {a.still ? <source srcSet={a.still} media="(prefers-reduced-motion: reduce)" /> : <source srcSet="data:," media="(prefers-reduced-motion: reduce)" />}
        <img src={a.moving} alt="" width={a.w} height={a.h} loading={act === 'hover' ? 'eager' : 'lazy'} decoding="async" draggable={false} />
      </picture>
    </span>
  )
}
