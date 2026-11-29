// CONTROLLER: the note a plan carries when the student goes to part of an event: "Leave at 6pm" or
// "Arrive at 3:30pm". It is a reminder on this device, kept beside the plan and never sent anywhere.
// The plan itself is still the whole event in My Schedule.
import { goNoteText } from './presentFitWhy'

export type GoNote = { kind: 'leave' | 'arrive'; at: string }
const KEY = 'sidequest.go-notes.v1'
const listeners = new Set<() => void>()

function readAll(): Record<string, GoNote> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, GoNote>
    const out: Record<string, GoNote> = {}
    for (const [id, note] of Object.entries(raw)) {
      if (note && (note.kind === 'leave' || note.kind === 'arrive') && /^([01]\d|2[0-3]):[0-5]\d$/.test(note.at)) out[id] = { kind: note.kind, at: note.at }
    }
    return out
  } catch { return {} }
}
function writeAll(all: Record<string, GoNote>) {
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* a browser that will not save: the note lasts until the page closes */ }
  cache = all
  listeners.forEach(tell => tell())
}
let cache: Record<string, GoNote> | null = null
const all = () => (cache ??= readAll())

export function goNote(eventId: string): GoNote | null { return all()[eventId] ?? null }
export function goNoteLine(eventId: string): string | null { const note = goNote(eventId); return note ? goNoteText(note) : null }
export function setGoNote(eventId: string, note: GoNote) { writeAll({ ...all(), [eventId]: note }) }
export function clearGoNote(eventId: string) { if (all()[eventId]) { const next = { ...all() }; delete next[eventId]; writeAll(next) } }
export function onGoNotes(tell: () => void): () => void { listeners.add(tell); return () => { listeners.delete(tell) } }
/** Tests only. */
export function resetGoNotes() { cache = null }
