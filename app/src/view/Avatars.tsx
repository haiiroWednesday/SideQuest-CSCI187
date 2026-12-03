// VIEW: profile pictures. Twelve to choose from: Cyn's four hummingbirds (SideQuest's own creature) and eight
// shape creatures, flat shapes with dot eyes like the ones in Cyn's round-6 boards. Or a photo of your own.
import type { ReactNode } from 'react'
import type { FigureId, ProfilePicture } from '../controller/profilePicture'
import './avatars.css'
import goldStill from './assets/hummingbird/hummingbird-gold.webp'
import roseStill from './assets/hummingbird/hummingbird-rose.webp'
import greenStill from './assets/hummingbird/hummingbird-green.webp'
import lilacStill from './assets/hummingbird/hummingbird-lilac.webp'
import goldLoop from './assets/hummingbird/hummingbird-gold-loop.webp'
import roseLoop from './assets/hummingbird/hummingbird-rose-loop.webp'
import greenLoop from './assets/hummingbird/hummingbird-green-loop.webp'
import lilacLoop from './assets/hummingbird/hummingbird-lilac-loop.webp'

/** Cyn's hummingbird kit (engineering/design-assets/hummingbird): a still of the hover pose, and its 4-second loop. */
const BIRDS = {
  'hum-gold': { still: goldStill, loop: goldLoop },
  'hum-rose': { still: roseStill, loop: roseLoop },
  'hum-green': { still: greenStill, loop: greenLoop },
  'hum-lilac': { still: lilacStill, loop: lilacLoop },
} as const
type BirdId = keyof typeof BIRDS
const isBird = (id: FigureId): id is BirdId => id in BIRDS

const INK = '#302421', CREAM = '#fffaf2', MAROON = '#7a1a2b', GOLD = '#e3a72f', ROSE = '#c7768a', SAGE = '#8ea58b', DUSK = '#7d8cb6', CLAY = '#c4643f'

/** A closed, smooth outline from a radius that changes with the angle: suns, scallops, bursts, blobs. */
function polar(r: (t: number) => number, cx = 32, cy = 33, n = 120): string {
  const pts = Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2 - Math.PI / 2; const d = r(t); return [cx + Math.cos(t) * d, cy + Math.sin(t) * d] })
  const f = (v: number) => Math.round(v * 10) / 10
  return pts.map(([x, y], i) => { const [x1, y1] = pts[(i + 1) % n]; return `${i ? '' : `M${f((x + x1) / 2)} ${f((y + y1) / 2)}`}Q${f(x1)} ${f(y1)} ${f((x1 + pts[(i + 2) % n][0]) / 2)} ${f((y1 + pts[(i + 2) % n][1]) / 2)}` }).join('') + 'Z'
}
const SUN = polar(t => 17 + 6.2 * ((Math.cos(12 * t) + 1) / 2) ** 2.4)
const SUN_RIM = polar(t => 14.2 + 0 * t)
const BLOB = polar(t => 20.5 + 1.8 * Math.sin(3 * t + 1) + 1.1 * Math.sin(5 * t + 2.2), 32, 35)
const FLOWER = polar(t => 16 + 6 * Math.abs(Math.cos(3.5 * t + Math.PI / 4)) ** 0.7, 32, 34)
const BURST = polar(t => 15.5 + 8.5 * ((Math.cos(8 * t) + 1) / 2) ** 3)

/** Two dot eyes and a small smile. `tone` is the face colour: ink on light shapes, cream on dark ones. */
const Eyes = ({ x = 32, y = 33, tone = INK, wide = 8.6, size = 2.1 }: { x?: number; y?: number; tone?: string; wide?: number; size?: number }) => (
  <g className="sq-av-face">
    <g className="sq-av-eyes"><circle cx={x - wide / 2} cy={y} r={size} fill={tone} /><circle cx={x + wide / 2} cy={y} r={size} fill={tone} /></g>
    <path d={`M${x - 3.2} ${y + 4.2}Q${x} ${y + 7.2} ${x + 3.2} ${y + 4.2}`} fill="none" stroke={tone} strokeWidth="1.8" strokeLinecap="round" />
  </g>
)
const FOREST = '#4f6650', PALE = '#c9d6c4', BUTTER = '#f0cf7a'

/** Each figure: the name read out to screen readers, the paper it sits on, and the drawing. */
export const FIGURES: Record<FigureId, { name: string; paper: string; art: ReactNode }> = {
  'hum-gold': { name: 'Gold hummingbird', paper: MAROON, art: null },
  'hum-rose': { name: 'Rose hummingbird', paper: '#f6efe4', art: null },
  'hum-green': { name: 'Green hummingbird', paper: '#f6efe4', art: null },
  'hum-lilac': { name: 'Lilac hummingbird', paper: '#f6efe4', art: null },
  sun: { name: 'Sun', paper: '#f7ecd9', art: <><path d={SUN} fill={GOLD} /><path d={SUN_RIM} fill={BUTTER} opacity=".55" /><Eyes y={32} /></> },
  blob: { name: 'Round one', paper: FOREST, art: <><path d={BLOB} fill={PALE} /><Eyes y={34} /></> },
  cloud: { name: 'Cloud', paper: GOLD, art: <><path d="M17.5 47C10.5 47 7.6 40.6 10.6 35.6C8.4 29.4 14.4 24 20.6 26C21.6 18.6 30.2 14.6 36.4 19C41.6 15 49.6 19.2 49.4 26C55.8 26.2 58.8 32.4 55.6 37.2C58.4 42.2 54.4 47.6 48.4 47Z" fill={CREAM} /><Eyes y={34.5} wide={10} size={2.4} /><circle cx="24.6" cy="38.6" r="2.4" fill={ROSE} opacity=".45" /><circle cx="39.4" cy="38.6" r="2.4" fill={ROSE} opacity=".45" /></> },
  flower: { name: 'Flower', paper: BUTTER, art: <><path d={FLOWER} fill={FOREST} /><Eyes y={33} tone={CREAM} /></> },
  peak: { name: 'Triangle', paper: PALE, art: <><path d="M32 12.5C34.8 12.5 36.6 14.2 38.4 17.4L52.6 43.2C54.8 47.4 52.2 51.5 47.4 51.5L16.6 51.5C11.8 51.5 9.2 47.4 11.4 43.2L25.6 17.4C27.4 14.2 29.2 12.5 32 12.5Z" fill={FOREST} /><Eyes y={38} tone={CREAM} /></> },
  burst: { name: 'Burst', paper: '#f3d9d9', art: <><path d={BURST} fill={CLAY} /><Eyes y={32.5} tone={CREAM} /></> },
  star: { name: 'Star', paper: MAROON, art: <><path d="M32 7C34.4 20.4 43.6 29.6 57 32C43.6 34.4 34.4 43.6 32 57C29.6 43.6 20.4 34.4 7 32C20.4 29.6 29.6 20.4 32 7Z" fill={GOLD} /><Eyes y={30.5} /></> },
  ticket: { name: 'Ticket', paper: '#dadff0', art: <g transform="rotate(-8 32 33)"><path d="M10 22a2 2 0 0 1 2-2h40a2 2 0 0 1 2 2v7a4 4 0 0 0 0 8v7a2 2 0 0 1-2 2h-40a2 2 0 0 1-2-2v-7a4 4 0 0 0 0-8Z" fill={CREAM} /><path d="M10 22a2 2 0 0 1 2-2h10v26h-10a2 2 0 0 1-2-2v-7a4 4 0 0 0 0-8Z" fill={MAROON} /><path d="M22 23v20" fill="none" stroke={CREAM} strokeWidth="1.4" strokeDasharray="2.4 2.6" /><Eyes x={38} y={30} wide={8} size={1.9} /></g> },
}

/** Your picture as a round token. Decorative when a name sits beside it: pass `label` when it stands alone.
 *  `alive`: a hummingbird hovers (its loop) instead of holding still, unless motion is reduced. */
export function Avatar({ picture, size = 40, label, alive = false }: { picture: ProfilePicture; size?: number; label?: string; alive?: boolean }) {
  const style = { width: size, height: size }
  const role = label ? 'img' : undefined
  if ('photo' in picture) return <span className="sq-av sq-av-photo" style={style} role={role} aria-label={label}><img src={picture.photo} alt="" /></span>
  const figure = FIGURES[picture.figure]
  if (isBird(picture.figure)) {
    const bird = BIRDS[picture.figure]
    return (
      <span className={`sq-av sq-av-bird sq-av-${picture.figure}`} style={{ ...style, background: figure.paper }} role={role} aria-label={label}>
        {alive ? <picture><source srcSet={bird.still} media="(prefers-reduced-motion: reduce)" /><img src={bird.loop} alt="" /></picture> : <img src={bird.still} alt="" />}
      </span>
    )
  }
  return (
    <span className={`sq-av sq-av-${picture.figure}`} style={{ ...style, background: figure.paper }} role={role} aria-label={label}>
      <svg viewBox="0 0 64 64" aria-hidden="true">{figure.art}</svg>
    </span>
  )
}
