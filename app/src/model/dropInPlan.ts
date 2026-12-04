// MODEL: whether overlapping plans can all be kept once drop-in events are counted the way Discover counts them.
// A set-time plan needs all of its time. A drop-in plan needs only MIN_DROP_IN_MINUTES of its own time, at any
// point while it runs (Cyn, Dec 4: "a drop-in should only count" as a clash when it cannot get that). So coffee and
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
  const fixed = plans.map((p, i) => ({ p, i })).filter(x => !x.p.dropin)
  for (let k = 0; k < fixed.length; k++) for (let j = k + 1; j < fixed.length; j++) {
    if (clashes({ from: fixed[k].p.a, to: fixed[k].p.b }, { from: fixed[j].p.a, to: fixed[j].p.b })) return null
  }
  const visits: (Visit | null)[] = plans.map(p => p.dropin ? null : { from: p.a, to: p.b })
  // Earliest end first: the drop-in with the least room left chooses first.
  const order = plans.map((p, i) => ({ p, i })).filter(x => x.p.dropin && x.p.b - x.p.a >= MIN_DROP_IN_MINUTES)
  if (order.length !== plans.filter(p => p.dropin).length) return null
  order.sort((x, y) => x.p.b - y.p.b || x.p.a - y.p.a)

  const place = (k: number): boolean => {
    if (k === order.length) return true
    const { p, i } = order[k]
    const taken = visits.filter((v): v is Visit => v !== null)
    // A visit starts when the drop-in opens or right after something else ends: any other start only wastes time.
    const starts = [...new Set([p.a, ...taken.map(v => v.to)])].filter(s => s >= p.a && s + MIN_DROP_IN_MINUTES <= p.b).sort((x, y) => x - y)
    for (const from of starts) {
      const visit = { from, to: from + MIN_DROP_IN_MINUTES }
      if (taken.some(v => clashes(v, visit))) continue
      visits[i] = visit
      if (place(k + 1)) return true
      visits[i] = null
    }
    return false
  }
  if (!place(0)) return null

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
