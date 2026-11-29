// VIEW: hand-drawn four-point stars, sprinkled behind a page. No two are alike: each has its own arm
// lengths, lean and wobble, from a fixed seed so it never changes between visits. Four kinds:
//   fill   a solid star
//   pen    an outline gone over twice, the way a pen star is drawn
//   print  a solid star with its pen outline printed slightly off, like a two-colour print
//   glint  two crossed strokes; and 'dot', a speck
// Decoration only: the field is hidden from screen readers and takes no taps.
import './starfield.css'

export type Star = { x: number; y: number; size: number; kind: 'fill' | 'pen' | 'print' | 'glint' | 'dot'; color: string; lean?: number; twinkle?: 1 | 2 | 3; seed: number }

function rng(seed: number) { let t = seed >>> 0; return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296 } }

/** A four-point star in a 100 by 100 box: tall arms, shorter side arms, edges that curve in toward the middle. */
function starPath(seed: number): string {
  const r = rng(seed), j = (amount: number) => (r() - 0.5) * amount
  const tall = 46 + j(6), wide = 30 + j(10), pinch = 7 + j(4)
  const tips = [[50 + j(3), 50 - tall], [50 + wide, 50 + j(4)], [50 + j(3), 50 + tall + j(4)], [50 - wide + j(3), 50 + j(4)]]
  const inner = [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([sx, sy]) => [50 + sx * (pinch + j(3)), 50 + sy * (pinch + j(3))])
  const p = (q: number[]) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`
  return `M${p(tips[0])} Q${p(inner[0])} ${p(tips[1])} Q${p(inner[1])} ${p(tips[2])} Q${p(inner[2])} ${p(tips[3])} Q${p(inner[3])} ${p(tips[0])}Z`
}

/** Inline, so the page's own icon rules (outline only) never empty a star. */
const BODY = { fill: 'currentColor', stroke: 'none' } as const

function OneStar({ star }: { star: Star }) {
  const style = { left: `${star.x}%`, top: `${star.y}%`, width: star.size, height: star.size, color: star.color, ['--lean' as string]: `${star.lean ?? 0}deg` }
  const cls = `sq-skystar sq-skystar-${star.kind}${star.twinkle ? ` sq-skystar-tw${star.twinkle}` : ''}`
  return (
    <svg className={cls} style={style} viewBox="0 0 100 100">
      {star.kind === 'dot' && <circle cx="50" cy="50" r="26" style={BODY} />}
      {star.kind === 'glint' && <path d="M50 8 L51 92 M10 49 L90 52" stroke="currentColor" strokeWidth="9" strokeLinecap="round" fill="none" />}
      {(star.kind === 'fill' || star.kind === 'print') && <path d={starPath(star.seed)} style={BODY} />}
      {star.kind === 'print' && <path d={starPath(star.seed)} transform="translate(7 5)" className="sq-skystar-ink" />}
      {star.kind === 'pen' && <><path d={starPath(star.seed)} className="sq-skystar-ink" /><path d={starPath(star.seed + 7)} className="sq-skystar-ink sq-skystar-again" /></>}
    </svg>
  )
}

export function StarField({ stars, className = '' }: { stars: readonly Star[]; className?: string }) {
  return <span className={`sq-skystarfield ${className}`} aria-hidden="true">{stars.map(star => <OneStar key={star.seed} star={star} />)}</span>
}

const GOLD = '#d39a2c', PALE = '#ecc66a', ROSE = '#c7768a', DUSK = '#7d8cb6', SAGE = '#8ea58b', INK = '#5a2030'
/** The sign-in sky: mostly gold and pen, with one rose, one dusk blue and one sage star for the page's other colours. */
export const LOGIN_STARS: readonly Star[] = [
  { x: 84, y: 10, size: 46, kind: 'print', color: GOLD, lean: 9, twinkle: 1, seed: 11 },
  { x: 12, y: 16, size: 34, kind: 'pen', color: INK, lean: -12, seed: 23 },
  { x: 31, y: 4, size: 16, kind: 'fill', color: PALE, lean: 6, twinkle: 2, seed: 31 },
  { x: 66, y: 5, size: 13, kind: 'glint', color: GOLD, lean: 18, seed: 43 },
  { x: 93, y: 38, size: 15, kind: 'fill', color: ROSE, lean: -8, twinkle: 3, seed: 59 },
  { x: 5, y: 44, size: 13, kind: 'fill', color: DUSK, lean: 14, seed: 61 },
  { x: 48, y: 2, size: 7, kind: 'dot', color: GOLD, seed: 71 },
  { x: 22, y: 34, size: 6, kind: 'dot', color: ROSE, seed: 73 },
  { x: 76, y: 28, size: 20, kind: 'pen', color: INK, lean: 15, seed: 83 },
  { x: 58, y: 16, size: 6, kind: 'dot', color: PALE, seed: 89 },
  { x: 39, y: 20, size: 11, kind: 'glint', color: SAGE, lean: -20, seed: 97 },
  { x: 97, y: 4, size: 9, kind: 'fill', color: PALE, lean: -4, seed: 101 },
]
