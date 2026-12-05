// CONTROLLER: free time on Discover.
// The day is cut into five-minute steps over all 24 hours. My Schedule's plans are busy already.
// The student marks when they are busy. Every run of steps left over from 7am on, 20 minutes or longer, is free.
// (A Free mode, marking free time to the minute, was dropped with the Busy/Free switch on Nov 25. Its code below
// still serves the review build's tests; the app never turns it on.)
// Discover shows the events that fit fully inside a free stretch. My Schedule reads the same
// stretches, so the two pages never disagree about when you are free.
// Views never do this time math: they render the model and report drags, taps and typed times.
import { clockSpan, clockText, hhmmOf, toMinutes, type LegacyCampusEvent } from '../model/events'
import type { FitEdge } from './presentFitWhy'
import { campusNow } from '../model/eventCatalog'
import { categoryOfPlan, type EventCategory } from './eventCategory'

/** Minutes in one step of the bar. Drags and typed times land on these. */
export const CELL = 5
// The day is all 24 hours (Nov 28). It used to stop at 8am and 11pm so a day fit a phone screen, which left
// no room for a 7am practice or a midnight study session.
export const DAY_START = 0
export const DAY_END = 24 * 60
/** Free time is counted from 7am. Before that is the night: drawn, plannable, but not offered as free time. */
export const FREE_FROM = 7 * 60
export const CELLS = (DAY_END - DAY_START) / CELL
export const NIGHT_CELLS = (FREE_FROM - DAY_START) / CELL
const HOUR = 60 / CELL
const WEEK = 7
/** A free gap is what is left over between busy times and plans. It counts once it could hold a short
 *  visit: 20 minutes, the same as the least a drop-in event must share (model/attend.ts). It was an hour
 *  while a separate Free mode covered short breaks; that mode's switch was removed on Nov 25. */
export const MIN_GAP_MINUTES = 20
const MIN_GAP_CELLS = MIN_GAP_MINUTES / CELL

/** Steps the student marked, by campus date. Each list is sorted and has no repeats. */
export type FreeMarks = Readonly<Record<string, readonly number[]>>
/** What the marks on the bar mean: time you're busy, or time you're free. */
export type MarkMode = 'busy' | 'free'
export type Shortcut = 'now' | 'afternoon' | 'tonight'
export type When = 'week' | Shortcut
/** 'unset' is a step nobody marked in Free mode: not known to be free. */
export type CellState = 'past' | 'busy' | 'mine' | 'free' | 'unset' | 'night'

export type MarkDay = { date: string; dow: string; day: number; month: string; today: boolean; marked: number; selected: boolean }
export type MarkWindow = { date: string; start: string; end: string; label: string; dayLabel: string; first: number; last: number }
export type MarkCell = { i: number; state: CellState; label: string }
export type MarkRun = { first: number; last: number; left: number; width: number; label: string; start: string; end: string }
/** One day of the week view: what is drawn in its column. Runs are five-minute steps from DAY_START. */
/** `assumed`: the source gave no end, so the block's length is the assumed two hours and it fades out. */
export type WeekPlan = { id: string; title: string; first: number; last: number; label: string; category: EventCategory; assumed?: true }
export type WeekDay = { date: string; dow: string; day: number; today: boolean; selected: boolean; past: number;
  mine: MarkRun[]; google: MarkRun[]; plans: WeekPlan[]; free: MarkRun[] }
export type MarkModel = {
  mode: MarkMode
  days: MarkDay[]
  date: string
  cells: MarkCell[]
  busy: MarkRun[]
  /** The stretches the student drew in the current mode: busy blocks, or free blocks in Free mode. */
  mine: MarkRun[]
  /** Exact Google times shown under the selected day. */
  importedBusyWindows?: { start: string; end: string }[]
  /** The busy stretches that came from Google Calendar (Busy mode only). */
  google: MarkRun[]
  /** All seven days for the week view, the selected one included. */
  week: WeekDay[]
  free: MarkRun[]
  windows: MarkWindow[]
  ticks: { left: number; label: string }[]
  shortcuts: { key: When; label: string; on: boolean }[]
  /** Said under the choice when "Now" had to look ahead, or today has no free time left. */
  whenNote: string | null
  stamp: { dow: string; day: number; month: string; year: number }
  /** Every day this week for the fit mark on a ticket: its free stretches, and whether the student
   *  has said anything about the day. Nothing known means no mark is drawn. */
  fitDays: { date: string; known: boolean; windows: { date: string; start: string; end: string; before?: FitEdge; after?: FitEdge }[] }[]
}
export type MarkInput = {
  importedBusyWindows?: readonly { date: string; start: string; end: string }[]
  events: readonly LegacyCampusEvent[]
  plannedIds: readonly string[]
  now: Date
  /** Busy time the student marked. */
  marks: FreeMarks
  /** Display cells for Google blue in the week editor. */
  calendar?: FreeMarks
  /** Free time the student marked in Free mode. */
  open?: FreeMarks
  mode?: MarkMode
  when?: When
  date?: string
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DOW_LONG = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const toMin = (t: string) => toMinutes(t) ?? NaN
/** The step's start, in minutes after midnight. */
export const cellStart = (i: number) => DAY_START + i * CELL
const pct = (i: number) => Math.round((i / CELLS) * 10000) / 100

/** Kept for callers that already import these names; both are the model's one 12-hour clock. */
export const clock = clockText
// A stretch that runs to midnight reads "11pm–12am" and is saved as ending 23:59, the last time of that day.
export const span = (from: number, to: number) => (to >= 24 * 60 ? `${clockText(from)}–12am` : clockSpan(from, to))
const endOf = (minutes: number) => hhmmOf(Math.min(minutes, 24 * 60 - 1))

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
function parts(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return { y, m, d, w: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }
}
/** Steps that touch [a, b) minutes. */
function cellsTouching(a: number, b: number): number[] {
  const out: number[] = []
  for (let i = 0; i < CELLS; i++) if (cellStart(i) < b && cellStart(i) + CELL > a) out.push(i)
  return out
}
function scheduleCells(input: MarkInput, date: string): Set<number> {
  const planned = new Set(input.plannedIds), out = new Set<number>()
  for (const e of input.events) {
    if (!planned.has(e.id) || e.date !== date || !e.start || !e.end) continue
    for (const i of cellsTouching(toMin(e.start), toMin(e.end))) out.add(i)
  }
  return out
}
function pastCells(date: string, now: Date): Set<number> {
  const campus = campusNow(now), out = new Set<number>()
  if (date < campus.date) { for (let i = 0; i < CELLS; i++) out.add(i); return out }
  if (date > campus.date) return out
  const n = toMin(campus.time)
  for (let i = 0; i < CELLS; i++) if (cellStart(i) + CELL <= n) out.add(i)
  return out
}
function runsOf(cells: Iterable<number>): [number, number][] {
  const out: [number, number][] = []
  for (const i of [...cells].sort((a, b) => a - b)) {
    const last = out[out.length - 1]
    if (last && i === last[1] + 1) last[1] = i
    else out.push([i, i])
  }
  return out
}
const PART_RANGE: Record<Shortcut, (nowCell: number) => [number, number]> = {
  now: n => [n, Math.min(CELLS - 1, n + 2 * HOUR - 1)],
  afternoon: () => [(12 * 60 - DAY_START) / CELL, (17 * 60 - DAY_START) / CELL - 1],
  tonight: () => [(17 * 60 - DAY_START) / CELL, CELLS - 1],
}
const modeOf = (input: MarkInput): MarkMode => input.mode ?? 'busy'
/** The steps the student draws in the current mode. */
export function drawnMarks(input: MarkInput): FreeMarks {
  return modeOf(input) === 'free' ? input.open ?? {} : input.marks
}

/** The free steps of one day: not over, not in My Schedule, and either not marked busy (Busy mode) or marked free (Free mode). */
function freeCells(input: MarkInput, date: string): Set<number> {
  const past = pastCells(date, input.now), sched = scheduleCells(input, date)
  const free = modeOf(input) === 'free'
  const marked = new Set((free ? input.open?.[date] : input.marks[date]) ?? [])
  const out = new Set<number>()
  for (let i = free ? 0 : NIGHT_CELLS; i < CELLS; i++) if (!past.has(i) && !sched.has(i) && marked.has(i) === free) out.add(i)
  return out
}
/** Subtract imported windows at minute precision. A fractional cell position is
 * only a drawing coordinate. Google ranges never enter the editable marks. */
function availableRuns(input: MarkInput, date: string, cells: Iterable<number>): [number, number][] {
  let spans = runsOf(cells).map(([a, b]) => ({ start: cellStart(a), end: cellStart(b + 1) }))
  for (const busy of input.importedBusyWindows ?? []) {
    if (busy.date !== date) continue
    const start = toMin(busy.start), end = toMin(busy.end)
    spans = spans.flatMap(s => {
      if (s.end <= start || s.start >= end) return [s]
      return [
        ...(s.start < start ? [{ start: s.start, end: start }] : []),
        ...(s.end > end ? [{ start: end, end: s.end }] : []),
      ]
    })
  }
  return spans.map(s => [(s.start - DAY_START) / CELL, (s.end - DAY_START) / CELL - 1])
}
function gapsOf(input: MarkInput, date: string): [number, number][] {
  // Free mode: the student said exactly when they are free, so even 45 minutes counts.
  const least = modeOf(input) === 'free' ? 1 : MIN_GAP_CELLS
  return availableRuns(input, date, freeCells(input, date)).filter(([a, b]) => cellStart(b + 1) - cellStart(a) >= least * CELL)
}

/** Today's free time for one choice. "Now" means the gap you're in, or the next one if you're busy. */
function todayFor(input: MarkInput, when: Shortcut): { runs: [number, number][]; note: string | null } {
  const nowExact = Math.max(0, (toMin(campusNow(input.now).time) - DAY_START) / CELL)
  const nowCell = Math.floor(nowExact)
  const free = freeCells(input, campusNow(input.now).date)
  if (when === 'now') {
    const run = availableRuns(input, campusNow(input.now).date, free).find(([, b]) => b + 1 > nowExact)
    if (!run) return { runs: [], note: 'No free time left today' }
    const a = Math.max(run[0], nowExact)
    return { runs: [[a, run[1]]], note: a > nowExact ? `Busy now. Free at ${clock(cellStart(a))}` : null }
  }
  const [a, b] = PART_RANGE[when](nowCell)
  const keep = [...free].filter(i => i >= a && i <= b)
  const runs = availableRuns(input, campusNow(input.now).date, keep)
  return runs.length ? { runs, note: null } : { runs: [], note: `No free time ${when === 'afternoon' ? 'this afternoon' : 'tonight'}` }
}

/** The free stretches Discover filters by: every one this week, or today's for the chosen time. */
export function freeWindows(input: MarkInput): { date: string; start: string; end: string }[] {
  const today = campusNow(input.now).date
  const when = input.when ?? 'week'
  if (when !== 'week') return todayFor(input, when).runs.map(([a, b]) => ({ date: today, start: hhmmOf(cellStart(a)), end: endOf(cellStart(b + 1)) }))
  return [...Array(WEEK).keys()].flatMap(k => {
    const date = addDays(today, k)
    return gapsOf(input, date).map(([a, b]) => ({ date, start: hhmmOf(cellStart(a)), end: endOf(cellStart(b + 1)) }))
  })
}

/** One day for the fit mark. Busy mode knows a day once it holds a plan or a busy mark: the rest of
 *  it is free. Free mode knows a day only once free time is marked on it, because a plan alone
 *  says nothing about when you are free. */
function fitDay(input: MarkInput, date: string): MarkModel['fitDays'][number] {
  const marked = (drawnMarks(input)[date] ?? []).length > 0
  const known = marked || (modeOf(input) === 'busy' && (scheduleCells(input, date).size > 0 || !!input.importedBusyWindows?.some(row => row.date === date)))
  return { date, known, windows: gapsOf(input, date).map(([a, b]) => ({ date, start: hhmmOf(cellStart(a)), end: endOf(cellStart(b + 1)), before: edgeAt(input, date, a - 1), after: edgeAt(input, date, b + 1) })) }
}

/** What takes the step next to a free stretch, so an opened ticket can say where the stretch comes from. */
function edgeAt(input: MarkInput, date: string, cell: number): FitEdge {
  if (cell < 0 || cell >= CELLS) return { kind: 'day' }
  if (pastCells(date, input.now).has(cell)) return { kind: 'now' }
  const from = cellStart(cell), planned = new Set(input.plannedIds)
  const plan = input.events.find(e => planned.has(e.id) && e.date === date && e.start && e.end && toMin(e.start) < from + CELL && toMin(e.end) > from)
  if (plan) return { kind: 'plan', title: plan.title }
  if (modeOf(input) === 'busy') {
    if (input.importedBusyWindows?.some(row => row.date === date &&
      toMin(row.start) < from + CELL && toMin(row.end) > from)) return { kind: 'google' }
    if ((input.calendar?.[date] ?? []).includes(cell)) return { kind: 'google' }
    if ((input.marks[date] ?? []).includes(cell)) return { kind: 'busy' }
    if (cell < NIGHT_CELLS) return { kind: 'night' }
  }
  return { kind: 'day' }
}

/** True once the student has said anything about their time in the current mode. */
export function hasTold(input: Pick<MarkInput, 'marks' | 'open' | 'mode' | 'when' | 'importedBusyWindows'>): boolean {
  const drawn = (input.mode ?? 'busy') === 'free' ? input.open ?? {} : input.marks
  return Boolean(input.mode !== 'free' && input.importedBusyWindows?.length) || Object.keys(drawn).length > 0 || (input.when ?? 'week') !== 'week'
}

/** One day's own time for My Schedule, from the same marks Discover draws: what the student
 *  marked (busy or free) and how many free minutes lie between two clock times. */
export type DayTime = {
  mode: MarkMode
  /** The student's stretches that are still ahead, outside My Schedule: "Busy 1–2:30pm" or "Free 1:10–1:55pm". */
  marked: { from: number; to: number; label: string }[]
}
export function dayTime(input: MarkInput, date: string): DayTime {
  const mode = modeOf(input)
  const past = pastCells(date, input.now), sched = scheduleCells(input, date)
  const drawn = new Set((mode === 'free' ? input.open?.[date] : input.marks[date]) ?? [])
  const marked = runsOf([...drawn].filter(i => !past.has(i) && !sched.has(i))).map(([a, b]) => {
    const from = cellStart(a), to = cellStart(b + 1)
    return { from, to, label: `${mode === 'free' ? 'Free' : 'Busy'} ${span(from, to)}` }
  })
  return { mode, marked }
}
/** Free minutes between two times on a day, by the same rule Discover filters with. */
export function freeMinutesBetween(input: MarkInput, date: string, from: number, to: number): number {
  const free = freeCells(input, date)
  let minutes = 0
  for (const [a, b] of availableRuns(input, date, free)) minutes += Math.max(0, Math.min(to, cellStart(b + 1)) - Math.max(from, cellStart(a)))
  return minutes
}

export function presentMarks(input: MarkInput): MarkModel {
  const campus = campusNow(input.now), today = campus.date
  const mode = modeOf(input)
  const drawn = drawnMarks(input)
  const date = input.date && input.date >= today && input.date <= addDays(today, WEEK - 1) ? input.date : today
  const days: MarkDay[] = [...Array(WEEK).keys()].map(k => {
    const d = addDays(today, k), p = parts(d)
    return { date: d, dow: k === 0 ? 'Today' : DOW[p.w], day: p.d, month: MON[p.m - 1], today: k === 0, marked: (drawn[d] ?? []).length + (input.importedBusyWindows?.filter(row => row.date === d).length ?? 0), selected: d === date }
  })
  const past = pastCells(date, input.now), sched = scheduleCells(input, date), mine = new Set(drawn[date] ?? [])
  const imported = new Set((input.importedBusyWindows ?? []).filter(row => row.date === date)
    .flatMap(row => cellsTouching(toMin(row.start), toMin(row.end))))
  const occupied = new Set([...sched, ...imported])
  const said = mode === 'free' ? 'you said free' : 'you said busy'
  const cells: MarkCell[] = [...Array(CELLS).keys()].map(i => {
    const state: CellState = past.has(i) ? 'past' : occupied.has(i) ? 'busy' : mine.has(i) ? 'mine' : mode === 'free' ? 'unset' : i < NIGHT_CELLS ? 'night' : 'free'
    const what = state === 'past' ? 'already over' : state === 'busy' ? (imported.has(i) ? 'Google Calendar busy time' : 'in My Schedule') : state === 'mine' ? said : state === 'unset' ? 'not marked' : state === 'night' ? 'night' : 'free'
    return { i, state, label: `${span(cellStart(i), cellStart(i) + CELL)}, ${what}` }
  })
  const toRun = ([a, b]: [number, number]): MarkRun => ({ first: a, last: b, left: pct(a), width: pct(b + 1) - pct(a), label: span(cellStart(a), cellStart(b + 1)), start: hhmmOf(cellStart(a)), end: endOf(cellStart(b + 1)) })
  const d = days.find(x => x.selected)!
  const windows = gapsOf(input, date).map(([a, b]) => ({ date, first: Math.ceil(a), last: Math.floor(b), start: hhmmOf(cellStart(a)), end: endOf(cellStart(b + 1)), label: span(cellStart(a), cellStart(b + 1)), dayLabel: d.today ? 'Today' : `${d.dow} ${d.day}` }))
  const p = parts(today), when = input.when ?? 'week'
  const shortcuts = (['week', 'now', 'afternoon', 'tonight'] as When[]).map(key => ({
    key, on: key === when,
    label: key === 'week' ? 'This week' : key === 'now' ? 'Now' : key === 'afternoon' ? 'This afternoon' : 'Tonight',
  }))
  const whenNote = when === 'week' ? null : todayFor(input, when).note
  return {
    mode, days, date, cells, windows, shortcuts, whenNote,
    importedBusyWindows: input.importedBusyWindows?.filter(row => row.date === date),
    fitDays: days.map(day => fitDay(input, day.date)),
    week: days.map(day => weekDay(input, day, mode, drawn, toRun)),
    busy: runsOf([...sched].filter(i => !past.has(i))).map(toRun),
    mine: runsOf([...mine].filter(i => !past.has(i) && !sched.has(i))).map(toRun),
    google: mode === 'free' ? [] : runsOf((input.calendar?.[date] ?? []).filter(i => (mine.has(i) || !!input.importedBusyWindows?.length) && !past.has(i) && !sched.has(i))).map(toRun),
    free: gapsOf(input, date).map(toRun),
    ticks: [9, 12, 15, 18, 21].map(h => ({ left: pct((h * 60 - DAY_START) / CELL), label: h === 12 ? 'noon' : h < 12 ? `${h}am` : `${h - 12}pm` })),
    stamp: { dow: DOW_LONG[p.w], day: p.d, month: MON[p.m - 1].toUpperCase(), year: p.y },
  }
}

function weekDay(input: MarkInput, day: MarkDay, mode: MarkMode, drawn: FreeMarks,
  toRun: (r: [number, number]) => MarkRun): WeekDay {
  const past = pastCells(day.date, input.now), sched = scheduleCells(input, day.date), mine = new Set(drawn[day.date] ?? [])
  const planned = new Set(input.plannedIds)
  const plans: WeekPlan[] = input.events
    .filter(e => planned.has(e.id) && e.date === day.date && e.start && e.end)
    .flatMap(e => {
      const cells = cellsTouching(toMin(e.start!), toMin(e.end!))
      return cells.length ? [{ id: e.id, title: e.title, first: cells[0], last: cells[cells.length - 1], label: span(toMin(e.start!), toMin(e.end!)),
        category: categoryOfPlan({ title: e.title, host: (e as { host?: string | null }).host, description: e.description, location: e.location }),
        ...(e.endAssumed ? { assumed: true as const, label: `${clockText(toMin(e.start!))}, end not given` } : {}) }] : []
    })
  const pastCount = [...past].length
  return {
    date: day.date, dow: day.dow, day: day.day, today: day.today, selected: day.selected, past: pastCount, plans,
    mine: runsOf([...mine].filter(i => !past.has(i) && !sched.has(i))).map(toRun),
    google: mode === 'free' ? [] : runsOf((input.calendar?.[day.date] ?? []).filter(i => (mine.has(i) || !!input.importedBusyWindows?.length) && !past.has(i) && !sched.has(i))).map(toRun),
    free: gapsOf(input, day.date).map(toRun),
  }
}

/** Paints `input.marks` (the set being drawn) across a drag. My Schedule steps and past steps never change. */
export function paintMarks(input: MarkInput & { date: string }, from: number, to: number, add: boolean): FreeMarks {
  const set = new Set(input.marks[input.date] ?? []), sched = scheduleCells(input, input.date), past = pastCells(input.date, input.now)
  const [a, b] = from <= to ? [from, to] : [to, from]
  for (let i = Math.max(0, a); i <= Math.min(CELLS - 1, b); i++) {
    if (sched.has(i) || past.has(i)) continue
    if (add) set.add(i); else set.delete(i)
  }
  return withDay(input.marks, input.date, [...set])
}

/** Typed time, "13:10" to "13:55", onto `input.marks`. Returns null when the times make no sense, so the form can say so. */
export function addBusy(input: MarkInput & { date: string }, start: string, end: string): FreeMarks | null {
  const a = toMinutes(start), b = toMinutes(end)
  if (a === null || b === null || b <= a) return null
  const first = Math.max(0, Math.floor((a - DAY_START) / CELL)), last = Math.min(CELLS - 1, Math.ceil((b - DAY_START) / CELL) - 1)
  if (last < first) return null
  return paintMarks(input, first, last, true)
}

/** Typed new times for a busy stretch you already have (Nov 25: "I want to type in something"): the old
 *  stretch is lifted and the new one laid down, in one change so Undo restores it whole. Null when the
 *  times make no sense. */
export function editBusy(input: MarkInput & { date: string }, from: { first: number; last: number }, start: string, end: string): FreeMarks | null {
  const a = toMinutes(start), b = toMinutes(end)
  if (a === null || b === null || b <= a) return null
  const first = Math.max(0, Math.floor((a - DAY_START) / CELL)), last = Math.min(CELLS - 1, Math.ceil((b - DAY_START) / CELL) - 1)
  if (last < first) return null
  return reshapeBusy(input, from, first, last)
}

/** A drag on the day bar: the old stretch (if any) is lifted and the new one is laid down.
 *  My Schedule steps and past steps never change, the same as paintMarks. */
export function reshapeBusy(input: MarkInput & { date: string }, from: { first: number; last: number } | null, first: number, last: number): FreeMarks {
  const lifted = from ? paintMarks(input, from.first, from.last, false) : input.marks
  return paintMarks({ ...input, marks: lifted }, first, last, true)
}

/** "I'm busy then": the whole free gap becomes busy. */
export function fillGap(input: MarkInput, w: Pick<MarkWindow, 'date' | 'first' | 'last'>): FreeMarks {
  return paintMarks({ ...input, date: w.date }, w.first, w.last, true)
}

/** The step a pointer at `x` is over, on a bar `width` wide starting at `left`. Lands on whole five-minute steps. */
export function cellAtX(x: number, left: number, width: number): number {
  return Math.max(0, Math.min(CELLS - 1, Math.floor(((x - left) / width) * CELLS)))
}
/** A tap with no drag marks this many steps: one hour. */
export const TAP_CELLS = HOUR

/**
 * Takes back one change (`before` → `after`) from `current`, leaving every step that changed
 * since alone. A refused save undoes only its own change, never a newer one.
 */
export function undoChange(current: FreeMarks, before: FreeMarks, after: FreeMarks): FreeMarks {
  const next: Record<string, readonly number[]> = { ...current }
  const dates = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const date of dates) {
    const was = new Set(before[date] ?? []), now = new Set(after[date] ?? []), cur = new Set(current[date] ?? [])
    for (const i of now) if (!was.has(i) && cur.has(i)) cur.delete(i)
    for (const i of was) if (!now.has(i) && !cur.has(i)) cur.add(i)
    const sorted = [...cur].sort((a, b) => a - b)
    if (sorted.length) next[date] = sorted; else delete next[date]
  }
  return next
}

function withDay(marks: FreeMarks, date: string, cells: number[]): FreeMarks {
  const next: Record<string, readonly number[]> = { ...marks }
  const sorted = [...new Set(cells)].sort((a, b) => a - b)
  if (sorted.length) next[date] = sorted; else delete next[date]
  return next
}

/** Busy time brought in from outside (a calendar file, Google, a sentence), after the student ticks
 *  what to keep: every stretch is laid down in one change, so one Undo lifts them all.
 *  Times outside the day bar are trimmed to it; My Schedule and past steps never change. */
export function addBusyBlocks(input: MarkInput, blocks: readonly { date: string; start: string; end: string }[]): FreeMarks {
  let marks = input.marks
  for (const b of blocks) {
    const next = addBusy({ ...input, marks, date: b.date }, b.start, b.end)
    if (next) marks = next
  }
  return marks
}
