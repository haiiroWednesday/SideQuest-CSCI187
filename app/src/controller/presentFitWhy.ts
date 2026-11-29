// CONTROLLER: "why it fits", for an opened ticket. The fit mark says whether an event fits. This says why,
// in two short rows, and names where each fact came from: a plan of yours, busy time you added, or
// Google Calendar's busy time. When an event almost fits it offers the part you can make:
// "Plan to leave at 6pm" or "Plan to arrive at 3:30pm". Nothing here decides fit. It reads the mark the Model made.
import { clockSpan, clockText, hhmmOf, toMinutes } from '../model/events'
import { MIN_DROP_IN_MINUTES } from '../model/fitAssessment'
import type { FitWindow } from '../model/fitAssessment'
import { spanText } from './screenModels'
import type { FitMarkModel } from './presentFitMark'

/** What ends a free stretch on one side. Busy time carries no title: SideQuest only knows "busy". */
export type FitEdge = { kind: 'plan'; title: string } | { kind: 'busy' } | { kind: 'google' } | { kind: 'now' } | { kind: 'night' } | { kind: 'day' }
export type EdgedWindow = FitWindow & { before?: FitEdge; after?: FitEdge }

export type FitWhyRow = { ok: boolean; text: string; source?: string }
/** The part of an almost-fitting event the student can make. `at` is HH:MM, for the plan's note. */
export type FitGo = { kind: 'leave' | 'arrive'; at: string; label: string; gets: string }
export type FitWhy = {
  tone: 'fits' | 'almost' | 'no'
  head: string
  rows: FitWhyRow[]
  go?: FitGo
  /** The strip: clock words for the two ends of the free stretch. */
  ends: { from: string; to: string } | null
}

/** Staying for less than half an hour is not worth offering, and never less than a drop-in needs. */
const MIN_STAY = Math.max(30, MIN_DROP_IN_MINUTES)

/** How an edge is named. Busy time has no title, so it is only ever "busy time". */
const edgeName = (edge: FitEdge | undefined): string =>
  !edge ? '' : edge.kind === 'plan' ? edge.title : edge.kind === 'busy' ? 'busy time' : edge.kind === 'google' ? 'Google Calendar busy time' : ''
/** What the event runs into at the end of the free time: "Conflicts with Dinner at 6pm". */
const conflict = (edge: FitEdge | undefined, at: number): string | undefined =>
  edgeName(edge) ? `Conflicts with ${edgeName(edge)} at ${clockText(at)}` : undefined
/** What holds the start of the free time: "Busy time ends at 3pm". */
const endsAt = (edge: FitEdge | undefined, at: number): string | undefined =>
  edgeName(edge) ? `${edgeName(edge).charAt(0).toUpperCase()}${edgeName(edge).slice(1)} ends at ${clockText(at)}` : undefined
/** Where a free stretch sits: "Between Dinner and Open Mic Night", "After busy time", "Before Open Mic Night". */
function between(win: EdgedWindow | undefined): string | undefined {
  const before = edgeName(win?.before), after = edgeName(win?.after)
  if (before && before === after) return `Between ${before}s`
  return before && after ? `Between ${before} and ${after}` : before ? `After ${before}` : after ? `Before ${after}` : undefined
}

export function presentFitWhy(mark: FitMarkModel, windows: readonly EdgedWindow[] = []): FitWhy {
  const { freeStart, freeEnd, eventStart, eventEnd } = mark
  if (freeStart === null || freeEnd === null) {
    return { tone: 'no', head: "Doesn't fit", rows: [{ ok: false, text: 'Outside your free time' }], ends: null }
  }
  const win = windows.find(w => toMinutes(w.start) === freeStart && (toMinutes(w.end) === freeEnd || toMinutes(w.end) === freeEnd - 1 || toMinutes(w.end) === 24 * 60 - 1))
  // A stretch that runs to the end of the day is saved as 11:59pm. People say "midnight".
  const toMidnight = freeEnd >= 24 * 60 - 1
  const strip = { from: clockText(freeStart), to: toMidnight ? 'midnight' : clockText(freeEnd) }
  const free = toMidnight ? `Free from ${clockText(freeStart)}` : `Free ${clockSpan(freeStart, freeEnd)}`
  const early = Math.max(0, freeStart - eventStart), over = Math.max(0, eventEnd - freeEnd)
  const shared = Math.min(eventEnd, freeEnd) - Math.max(eventStart, freeStart)

  if (mark.dropIn) {
    return mark.kind === 'fits'
      ? { tone: 'fits', head: 'Why it fits', ends: strip, rows: [{ ok: true, text: 'Drop-in event' }, { ok: true, text: `${spanText(shared)} overlaps your free time`, source: between(win) }] }
      : { tone: 'no', head: "Doesn't fit", ends: strip, rows: [{ ok: true, text: 'Drop-in event' }, { ok: false, text: `Only ${spanText(shared)} overlaps your free time`, source: between(win) }] }
  }
  if (mark.kind === 'fits') {
    const spare = (eventStart - freeStart) + (freeEnd - eventEnd)
    return { tone: 'fits', head: 'Why it fits', ends: strip, rows: [
      { ok: true, text: free, source: between(win) },
      { ok: true, text: spare === 0 ? 'Uses the full time' : `Leaves ${spanText(spare)} free` },
    ] }
  }
  if (over && !early) {
    const stay = freeEnd - eventStart
    return { tone: 'almost', head: 'Almost fits', ends: strip, rows: [
      { ok: true, text: 'Starts during your free time' },
      { ok: false, text: `Ends ${spanText(over)} after your free time`, source: conflict(win?.after, freeEnd) },
    ], ...(stay >= MIN_STAY ? { go: { kind: 'leave' as const, at: hhmmOf(freeEnd), label: `Plan to leave at ${clockText(freeEnd)}`, gets: `Attend the first ${spanText(stay)}.` } } : {}) }
  }
  if (early && !over) {
    const stay = eventEnd - freeStart
    return { tone: 'almost', head: 'Almost fits', ends: strip, rows: [
      { ok: false, text: `Starts ${spanText(early)} before your free time`, source: endsAt(win?.before, freeStart) },
      { ok: true, text: `Last ${spanText(stay)} fits your free time` },
    ], ...(stay >= MIN_STAY ? { go: { kind: 'arrive' as const, at: hhmmOf(freeStart), label: `Plan to arrive at ${clockText(freeStart)}`, gets: `Attend the last ${spanText(stay)}.` } } : {}) }
  }
  return { tone: 'no', head: "Doesn't fit", ends: strip, rows: [{ ok: false, text: `Runs ${spanText(early + over)} longer than your free time`, source: free }] }
}

/** The note a plan carries after "Go, and leave at 6pm": "Leave at 6pm" or "Arrive at 3:30pm". */
export function goNoteText(go: { kind: 'leave' | 'arrive'; at: string }): string {
  const at = toMinutes(go.at)
  return at === null ? '' : `${go.kind === 'leave' ? 'Leave at' : 'Arrive at'} ${clockText(at)}`
}
