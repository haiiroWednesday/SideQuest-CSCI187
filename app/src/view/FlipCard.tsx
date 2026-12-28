// VIEW: an event card that turns over into its full details, in place or lifted
// to the middle of the screen. Pure presentation: the parent decides which card is open.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { DiscoverLayout } from '../controller/viewPreferences'
import './flip.css'

export type Box = { x: number; y: number; w: number; h: number }
export const boxOf = (el: Element): Box => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }
// The design-review demo plays full motion so the team can judge it, even with Reduce Motion on.
const reviewMotion = () => typeof document !== 'undefined' && document.documentElement.dataset.sqMotion === 'review'
const reduced = () => !reviewMotion() && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const localBox = (box: Box, zoom: number): Box => ({ ...box, w: box.w / zoom, h: box.h / zoom })
const canAnimate = (el: Element) => typeof (el as HTMLElement).animate === 'function'

export function FlipCard({ mode, from: origin, front, children, closing, onClosed, phone, reveal = false }: {
  mode: Exclude<DiscoverLayout, 'panel'>
  from: Box | null
  front: ReactNode
  children: ReactNode
  closing: boolean
  onClosed: () => void
  phone: boolean
  reveal?: boolean
}) {
  const scale = useRef(1)
  const card = useRef<HTMLDivElement>(null)
  const turn = useRef<HTMLDivElement>(null)
  const frontRef = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const axis = mode === 'flip-down' ? 'X' : 'Y'
  const lift = mode === 'lift'
  // Dec 12: quicker, and moving from the first frame. The old curve barely moved for the first third, so a turning
  // card sat edge-on (a thin line where the ticket was) for about 0.4 s. Ease-out passes the edge in a few frames and
  // spends its time settling, which is what reads as smooth on a phone.
  const D = 460, ease = 'cubic-bezier(.25,1,.5,1)'

  useLayoutEffect(() => {
    const el = card.current, t = turn.current, fr = frontRef.current
    if (!el || !t || !fr) return
    const done = () => { el.classList.add('sq-flip-done'); el.getAnimations?.().forEach(a => a.cancel()); t.getAnimations?.().forEach(a => a.cancel()); fr.getAnimations?.().forEach(a => a.cancel()) }
    if (reveal && origin && !lift) revealTicket(el, phone)
    if (!origin || !canAnimate(el)) { done(); focusTitle(el); return }
    if (reduced()) { done(); el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' }); focusTitle(el); return }
    const last = boxOf(el)
    // offsetWidth rounds away fractions that affect wrapping on zoomed phones.
    const openWidth = getComputedStyle(el).width
    // Boxes use viewport pixels. Width, height and transform origins on a
    // Compact phone use CSS pixels instead (the page is zoomed to 88%).
    scale.current = lift || !el.offsetWidth ? 1 : last.w / el.offsetWidth || 1
    const from = localBox(origin, scale.current)
    const opening: Animation[] = []
    if (!lift) {
      // The list reserves the expanding back while the front turns.
      el.classList.add('sq-flip-running')
      if (axis === 'X') el.classList.add('sq-flip-running-x')
    }
    // One beat, the same as closing: turn over and unfold together.
    const DO = 420
    fr.style.width = `${from.w}px`; fr.style.height = `${from.h}px`
    // Turning top over bottom pivots on the middle of the small card, so the back unfolds downward like a postcard.
    if (axis === 'X' && !lift) {
      t.style.transformOrigin = `50% ${from.h / 2 + 14}px`
      const back = t.querySelector<HTMLElement>('.sq-flip-back')
      if (back) back.style.transformOrigin = `50% ${from.h / 2 + 14}px`
    }
    if (lift) {
      fr.style.transformOrigin = '0 0'
      fr.style.transform = `scale(${last.w / from.w}, ${last.h / from.h})`
      opening.push(el.animate([
        { transformOrigin: '0 0', transform: `translate(${from.x - last.x}px, ${from.y - last.y}px) scale(${from.w / last.w}, ${from.h / last.h})` },
        { transformOrigin: '0 0', transform: 'none' },
      ], { duration: D, easing: ease, fill: 'forwards' }))
      if (scrim.current) opening.push(scrim.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: D * .7, fill: 'forwards' }))
    } else {
      // A pending ticket gains its details during the turn. Reveal up to
      // a viewport, without pinning it to the shorter loading message.
      const h = Math.max(t.offsetHeight, (reveal ? innerHeight : last.h) / scale.current)
      // Size and position are two animations, as closing already does. One animation that mixes a size with a
      // transform let Safari hold the card at its small size until the end, so on an iPhone the turned card showed
      // only its picture for a beat and then the rest jumped in.
      opening.push(el.animate([{ transform: `translate(${from.x - last.x}px, ${from.y - last.y}px)` }, { transform: 'none' }], { duration: DO, easing: ease, fill: 'forwards' }))
      opening.push(el.animate([
        { width: `${from.w}px`, maxHeight: `${from.h}px` },
        { width: openWidth, maxHeight: `${h}px` },
      ], { duration: DO, easing: ease, fill: 'forwards' }))
    }
    // A card opened with a mouse was already tipped back by the hover hint (flip.css). The turn carries on
    // from that tilt instead of snapping flat first.
    const start = axis === 'X' && openedByPointer() ? HOVER_TILT_DEG : 0
    opening.push(t.animate([{ transform: `rotate${axis}(${start}deg)` }, { transform: `rotate${axis}(180deg)` }], { duration: lift ? D : DO, easing: ease, fill: 'forwards' }))
    let active = true
    const reset = () => el.classList.remove('sq-flip-running', 'sq-flip-running-x')
    Promise.all(opening.map(motion => motion.finished)).then(() => {
      if (!active) return
      reset()
      done()
      focusTitle(el)
    }).catch(() => {})
    // React can replay this layout effect on the same ticket. Release the
    // animated stub width before the next layout measures the open card.
    return () => {
      active = false
      opening.forEach(motion => motion.cancel())
      reset()
    }
  // Runs once per opened card.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!closing) return
    const el = card.current, t = turn.current, fr = frontRef.current
    if (!el || !t || !fr || !origin || reduced() || !canAnimate(el)) { onClosed(); return }
    const now = localBox(boxOf(el), scale.current), from = localBox(origin, scale.current)
    el.classList.remove('sq-flip-done')
    if (!lift) el.classList.add('sq-flip-running')
    if (axis === 'X' && !lift) { t.style.transformOrigin = `50% ${from.h / 2 + 14}px`; const back = t.querySelector<HTMLElement>('.sq-flip-back'); if (back) back.style.transformOrigin = `50% ${from.h / 2 + 14}px` }
    fr.style.width = `${from.w}px`; fr.style.height = `${from.h}px`
    const DC = 320
    if (lift) {
      el.animate([{ transformOrigin: '0 0', transform: 'none' }, { transformOrigin: '0 0', transform: `translate(${from.x - now.x}px, ${from.y - now.y}px) scale(${from.w / now.w}, ${from.h / now.h})` }], { duration: DC, easing: ease, fill: 'forwards' })
      scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DC, fill: 'forwards' })
    } else {
      el.animate([{ width: `${now.w}px`, height: `${Math.max(now.h, t.offsetHeight)}px` }, { width: `${from.w}px`, height: `${from.h}px` }], { duration: DC, easing: ease, fill: 'forwards' })
    }
    t.animate([{ transform: `rotate${axis}(180deg)` }, { transform: `rotate${axis}(360deg)` }], { duration: DC, easing: ease, fill: 'forwards' })
      .finished.then(onClosed).catch(onClosed)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing])

  // A lifted card's ticket holes are cut through it (flip.css), at the line where the stub tears off. The line moves
  // when the card scrolls, grows or finishes turning over, so it is measured again then.
  useEffect(() => {
    if (!lift) return
    const root = card.current
    if (!root) return
    let frame = 0
    const place = () => {
      frame = 0
      const sheet = root.querySelector<HTMLElement>('.sq-flip-back .sq-carded')
      const top = sheet?.querySelector<HTMLElement>(':scope > .sq-quiet-top')
      if (!sheet || !top) return
      const y = top.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top
      const scale = sheet.getBoundingClientRect().height / (sheet.offsetHeight || 1)
      sheet.style.setProperty('--sq-hole-y', `${Math.round(y / (scale || 1)) - 11}px`)
    }
    const ask = () => { if (!frame) frame = requestAnimationFrame(place) }
    place()
    const settle = window.setTimeout(place, D + 120)
    root.addEventListener('scroll', ask, true)
    addEventListener('resize', ask)
    // Older browsers (and the unit-test DOM) have no ResizeObserver: scrolling and resizing still move the holes.
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(ask)
    root.querySelectorAll('.sq-flip-back .sq-carded, .sq-flip-back .sq-quiet-top').forEach(el => watch?.observe(el))
    return () => { cancelAnimationFrame(frame); clearTimeout(settle); root.removeEventListener('scroll', ask, true); removeEventListener('resize', ask); watch?.disconnect() }
  }, [lift])

  const body = (
    <div ref={card} className={`sq-flip sq-flip-${mode}${phone ? ' sq-flip-phone' : ''}`} data-axis={axis}
      role={lift ? 'dialog' : 'region'} aria-modal={lift || undefined} aria-labelledby="sq-detail-title">
      <div ref={turn} className="sq-flip-turn">
        <div ref={frontRef} className="sq-flip-face sq-flip-front" aria-hidden="true">{front}</div>
        <div className="sq-flip-face sq-flip-back">{children}</div>
      </div>
    </div>
  )
  if (!lift) return body
  return (
    <div className="sq-lift-layer">
      <div ref={scrim} className="sq-lift-scrim" aria-hidden="true" />
      {body}
    </div>
  )
}

export function pinnedCategoryHeight(page: Element) {
  const filters = page.querySelector<HTMLElement>('.sq-categories')
  return filters && getComputedStyle(filters).position === 'sticky' ? filters.getBoundingClientRect().height : 0
}

// A ticket opened near the bottom can otherwise show only its artwork and
// Plan button. Move once, leaving room for the pinned filters and tab bar.
// Never schedule a follow-up scroll that could fight the reader.
function revealTicket(root: HTMLElement, phone: boolean) {
  const page = root.closest('.sq-catalog')
  const title = root.querySelector<HTMLElement>('#sq-detail-title')
  if (!page || !title || !root.offsetWidth) return
  const top = pinnedCategoryHeight(page)
  const nav = phone ? page.querySelector('.sq-nav')?.getBoundingClientRect().height ?? 0 : 0
  const y = root.getBoundingClientRect().top
  const zoom = root.getBoundingClientRect().width / root.offsetWidth
  // Measure the untransformed title, before the back face has turned upright.
  const header = root.querySelector<HTMLElement>('.sq-quiet-top')
  const titleBottom = y + ((header?.offsetHeight ?? 0) + title.offsetHeight + 64) * zoom
  if (y >= top && titleBottom < innerHeight - nav - 88) return
  window.scrollBy({ top: y - top - 4, behavior: reduced() ? 'instant' : 'smooth' })
}

function focusTitle(root: HTMLElement) {
  const h = root.querySelector<HTMLElement>('#sq-detail-title')
  if (!h) return
  h.tabIndex = -1
  h.focus({ preventScroll: true })
}

/** Slide the other cards from where they were to where they are now. */
export function slideOthers(list: Element | null, before: Map<string, Box> | null, skip?: string | null) {
  if (!list || !before || reduced()) return
  // Read all geometry before starting any animations. Interleaving layout
  // reads and animation writes can force repeated style/layout updates.
  const moves: { el: HTMLElement; dx: number; dy: number }[] = []
  const H = innerHeight
  list.querySelectorAll<HTMLElement>('[data-flip-id]').forEach(li => {
    const id = li.dataset.flipId!
    if (id === skip || !canAnimate(li)) return
    const old = before.get(id); if (!old) return
    const now = boxOf(li), dx = old.x - now.x, dy = old.y - now.y
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
    // Cards that stay off screen need no animation.
    if ((old.y > H && now.y > H) || (old.y + old.h < 0 && now.y + now.h < 0)) return
    moves.push({ el: li, dx, dy })
  })
  for (const { el, dx, dy } of moves) {
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.25,1,.5,1)' })
  }
}

export function snapCards(list: Element | null): Map<string, Box> {
  const m = new Map<string, Box>()
  list?.querySelectorAll<HTMLElement>('[data-flip-id]').forEach(li => m.set(li.dataset.flipId!, boxOf(li)))
  return m
}

/** The hover hint's tilt, matched by eye to flip.css (rotateX 9deg at a closer perspective). */
const HOVER_TILT_DEG = 14
function openedByPointer(): boolean {
  return document.documentElement.dataset.input === 'pointer' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
}
