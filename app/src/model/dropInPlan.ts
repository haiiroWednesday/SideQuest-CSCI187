// MODEL: whether overlapping plans can all be kept once drop-in events are counted the way Discover counts them.
// A set-time plan needs all of its time. A drop-in plan needs only MIN_DROP_IN_MINUTES of its own time, at any
// point while it runs. So coffee and
// donuts from 10 to 12 and a panel from 11 to 12 are no clash: drop in from 10 to 11, then go to the panel.
// Walking time is left out on purpose, as everywhere else: a walk is an estimate and never decides a fit.
import { attendOf, MIN_DROP_IN_MINUTES } from './attend'
import { toMinutes } from './events'

/** One plan in minutes after midnight. */
export type PlanSpan = { a: number; b: number; dropin: boolean }
/** The time a plan is actually attended. A set-time plan's visit is the plan itself. */
export type Visit = { from: number; to: number }

const clashes = (x: Visit, y: Visit) => x.from < y.to && y.from < x.to

/**
 * A way to keep every plan: each set-time plan whole, each drop-in for MIN_DROP_IN_MINUTES or more, never two at
 * once. Returns one visit per plan, in the plans' order, or null when no such way exists.
 * Each drop-in then gets all the clear time around its visit, so the advice reads "drop in 10–11", not "10–10:20".
 */
export function arrangeVisits(input: readonly PlanSpan[]): Visit[] | null {
  if (input.some(p => !Number.isInteger(p.a) || !Number.isInteger(p.b) || p.a < 0 || p.b > 1440 || p.b <= p.a)) return null
  // Discover permits a whole short drop-in. It needs its entire interval, just like a set-time plan.
  const plans = input.map(p => p.dropin && p.b - p.a < MIN_DROP_IN_MINUTES ? { ...p, dropin: false } : p)
  const fixed = plans.map((p, i) => ({ p, i })).filter(x => !x.p.dropin)
  for (let k = 0; k < fixed.length; k++) for (let j = k + 1; j < fixed.length; j++) {
    if (clashes({ from: fixed[k].p.a, to: fixed[k].p.b }, { from: fixed[j].p.a, to: fixed[j].p.b })) return null
  }
  const visits: (Visit | null)[] = plans.map(p => p.dropin ? null : { from: p.a, to: p.b })
  const drops = plans.map((p, i) => ({ p, i })).filter(x => x.p.dropin)
  const blocks = visits.filter((v): v is Visit => v !== null).sort((x, y) => x.from - y.from)

  // The earliest start at or after `t` that gives this drop-in MIN_DROP_IN_MINUTES clear of every set-time plan.
  const earliest = (p: PlanSpan, t: number): number | null => {
    let from = Math.max(p.a, t)
    for (let moved = true; moved;) {
      moved = false
      for (const v of blocks) if (clashes(v, { from, to: from + MIN_DROP_IN_MINUTES })) { from = v.to; moved = true }
    }
    return from + MIN_DROP_IN_MINUTES <= p.b ? from : null
  }

  // Any way to keep every plan visits the drop-ins in some order. For a given order, starting each visit as early as
  // it can never hurt a later one. So it is enough to try every order, earliest start each time (Dec 4: the old
  // earliest-closing-first search missed a drop-in that opens first and closes later; see dropInPlan.test.ts).
  // An order already found hopeless from the same point is not tried again.
  // Even ignoring individual release times, this many visits can fit before a deadline.
  // Fixed plans divide the available time into separate, non-interchangeable gaps.
  const slotsBefore = (from: number, until: number): number => {
    let slots = 0
    for (const block of blocks) {
      if (block.to <= from) continue
      if (block.from >= until) break
      slots += Math.floor(Math.max(0, block.from - from) / MIN_DROP_IN_MINUTES)
      from = Math.max(from, block.to)
    }
    return slots + Math.floor(Math.max(0, until - from) / MIN_DROP_IN_MINUTES)
  }
  const bits = drops.map((_, k) => 1n << BigInt(k))
  const byDeadline = drops.map((_, k) => k).sort((a, b) => drops[a].p.b - drops[b].p.b)
  const hopeless = new Set<string>()
  const place = (left: bigint, cursor: number): boolean => {
    if (left === 0n) return true
    const key = `${left}:${cursor}`
    if (hopeless.has(key)) return false
    const starts = new Map<number, number>()
    let first = Infinity
    for (const k of byDeadline) {
      if (!(left & bits[k])) continue
      const from = earliest(drops[k].p, cursor)
      if (from === null) { hopeless.add(key); return false }
      starts.set(k, from)
      first = Math.min(first, from)
      if (slotsBefore(first, drops[k].p.b) < starts.size) { hopeless.add(key); return false }
    }
    // Identical windows are interchangeable; exploring their permutations cannot change feasibility.
    const tried = new Set<string>()
    for (let k = 0; k < drops.length; k++) {
      const from = starts.get(k)
      if (from === undefined) continue
      const window = `${drops[k].p.a}:${drops[k].p.b}`
      if (tried.has(window)) continue
      tried.add(window)
      visits[drops[k].i] = { from, to: from + MIN_DROP_IN_MINUTES }
      if (place(left & ~bits[k], from + MIN_DROP_IN_MINUTES)) return true
      visits[drops[k].i] = null
    }
    hopeless.add(key)
    return false
  }
  if (!place((1n << BigInt(drops.length)) - 1n, -Infinity)) return null

  // Widen each drop-in into the clear time around it, earliest first, so two drop-ins never grow into each other.
  const placed = visits as Visit[]
  const byStart = placed.map((v, i) => ({ v, i })).sort((x, y) => x.v.from - y.v.from)
  byStart.forEach(({ i }, k) => {
    const p = plans[i]
    if (!p.dropin) return
    const before = k > 0 ? Math.max(...byStart.slice(0, k).map(x => placed[x.i].to)) : -Infinity
    const after = k < byStart.length - 1 ? Math.min(...byStart.slice(k + 1).map(x => placed[x.i].from)) : Infinity
    placed[i] = { from: Math.max(p.a, before), to: Math.min(p.b, after) }
  })
  return placed
}

/** True when these plans can all be kept. */
export const allFit = (plans: readonly PlanSpan[]) => arrangeVisits(plans) !== null

type Timed = { id: string; date: string; start: string; end: string; attend?: unknown }

/** An event as a PlanSpan, or null when its times cannot be read. */
export function planSpanOf(event: Timed): PlanSpan | null {
  const a = toMinutes(event.start), b = toMinutes(event.end)
  return a === null || b === null || b <= a ? null : { a, b, dropin: attendOf(event) === 'dropin' }
}

/**
 * Plans that overlap in time but can all be kept, with the visit each drop-in needs.
 * Overlapping plans are taken together (a chain of overlaps is one group). A group that fits is no clash, and its
 * drop-ins are told when to go. Keys are event ids. Groups that do not fit are left to the clash sheet.
 */
export function dropInVisits(events: readonly Timed[]): Map<string, Visit> {
  const timed = events.flatMap(e => { const s = planSpanOf(e); return s ? [{ e, s }] : [] })
    .sort((x, y) => x.e.date.localeCompare(y.e.date) || x.s.a - y.s.a || x.s.b - y.s.b)
  const groups: (typeof timed)[] = []
  for (const t of timed) {
    const g = groups[groups.length - 1]
    if (g && g[0].e.date === t.e.date && t.s.a < Math.max(...g.map(x => x.s.b))) g.push(t)
    else groups.push([t])
  }
  const out = new Map<string, Visit>()
  for (const g of groups) {
    if (g.length < 2) continue
    const visits = arrangeVisits(g.map(x => x.s))
    if (!visits) continue
    g.forEach((x, k) => { if (x.s.dropin) out.set(x.e.id, visits[k]) })
  }
  return out
}

/** Ids of plans that overlap others but all fit once drop-ins are timed: no clash for them. */
export function fittingOverlapIds(events: readonly Timed[]): Set<string> {
  const timed = events.flatMap(e => { const s = planSpanOf(e); return s ? [{ e, s }] : [] })
    .sort((x, y) => x.e.date.localeCompare(y.e.date) || x.s.a - y.s.a || x.s.b - y.s.b)
  const out = new Set<string>()
  let g: typeof timed = []
  const flush = () => { if (g.length > 1 && allFit(g.map(x => x.s))) g.forEach(x => out.add(x.e.id)); g = [] }
  for (const t of timed) {
    if (g.length && (g[0].e.date !== t.e.date || t.s.a >= Math.max(...g.map(x => x.s.b)))) flush()
    g.push(t)
  }
  flush()
  return out
}
