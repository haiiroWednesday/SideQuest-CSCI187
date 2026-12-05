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
export function arrangeVisits(plans: readonly PlanSpan[]): Visit[] | null {
  if (plans.some(p => !Number.isInteger(p.a) || !Number.isInteger(p.b) || p.a < 0 || p.b > 1440 || p.a >= p.b)) return null
  const fixed = plans.filter(p => !p.dropin).map(p => ({ from: p.a, to: p.b })).sort((a, b) => a.from - b.from)
  if (fixed.some((visit, i) => i > 0 && clashes(fixed[i - 1], visit))) return null
  const visits: (Visit | null)[] = plans.map(p => p.dropin ? null : { from: p.a, to: p.b })
  const order = plans.map((p, i) => ({ p, i })).filter(x => x.p.dropin)
  if (order.some(({ p }) => p.b - p.a < MIN_DROP_IN_MINUTES)) return null
  order.sort((x, y) => x.p.b - y.p.b || x.p.a - y.p.a)

  // For a chosen chronological order, the earliest feasible start cannot hurt later visits.
  function earliestStart(p: PlanSpan, after: number): number {
    let from = Math.max(p.a, after)
    for (const block of fixed) {
      if (from + MIN_DROP_IN_MINUTES <= block.from) break
      if (from < block.to) from = block.to
    }
    return from
  }

  // A failed state stays impossible if the same remaining visits start even later.
  const failedAt = new Map<string, number>()
  function place(remaining: typeof order, after: number): boolean {
    if (!remaining.length) return true
    const key = remaining.map(({ i }) => i).join(',')
    const failed = failedAt.get(key)
    if (failed !== undefined && failed <= after) return false
    const candidates = remaining.map(({ p, i }) => ({ p, i, from: earliestStart(p, after) }))
    if (candidates.some(({ p, from }) => from + MIN_DROP_IN_MINUTES > p.b)) {
      failedAt.set(key, after)
      return false
    }
    // Equal-length visits sharing an earliest start can be exchanged in deadline order.
    const triedStarts = new Set<number>()
    for (const { i, from } of candidates) {
      if (triedStarts.has(from)) continue
      triedStarts.add(from)
      const to = from + MIN_DROP_IN_MINUTES
      visits[i] = { from, to }
      if (place(remaining.filter(item => item.i !== i), to)) return true
      visits[i] = null
    }
    failedAt.set(key, after)
    return false
  }
  if (!place(order, 0)) return null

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
