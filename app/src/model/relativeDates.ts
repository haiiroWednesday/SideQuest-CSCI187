// MODEL: explicit, bounded campus-local weekend interpretation for public-event search.
// Do not guess what "the weekend" alone means or silently shift ambiguous dates.
// The caller must show the resolved dates to the student.
import { isValidDate } from './events'

export type WeekendDateRange = { from: string; through: string }

function atUtcNoon(date: string): Date {
  return new Date(date + 'T12:00:00.000Z')
}
function shifted(date: Date, days: number): string {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

export function recognizeWeekendRange(query: string, californiaToday: string): WeekendDateRange | null {
  if (!isValidDate(californiaToday)) return null
  const match = /\b(this|next)\s+weekend\b/i.exec(query)
  if (!match) return null

  // "This" refers to the current Sat/Sun if today is already the weekend,
  // otherwise the next approaching Sat/Sun. "Next" refers to the one after.
  const today = atUtcNoon(californiaToday)
  const day = today.getUTCDay()
  const untilSaturday = day === 0 ? -1 : (6 - day + 7) % 7
  const offset = untilSaturday + (match[1].toLowerCase() === 'next' ? 7 : 0)
  return { from: shifted(today, offset), through: shifted(today, offset + 1) }
}

export type DateWindow = { from: string; through: string }
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/**
 * The days a plain-English question clearly names, for narrowing what AI search looks at.
 * "today"/"tonight", "tomorrow", a weekday name (the next one, today included), "this week"
 * (today to Sunday) and "next week" (Monday to Sunday). Two different cues, or none: null,
 * so nothing is narrowed on a guess. Weekends are recognizeWeekendRange's job.
 */
export function recognizeDateWindow(query: string, californiaToday: string): DateWindow | null {
  if (!isValidDate(californiaToday)) return null
  const today = atUtcNoon(californiaToday)
  const day = today.getUTCDay()
  const text = query.toLowerCase()
  const found: DateWindow[] = []
  if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(text)) found.push({ from: californiaToday, through: californiaToday })
  if (/\btomorrow\b/.test(text)) { const d = shifted(today, 1); found.push({ from: d, through: d }) }
  if (/\bthis week\b/.test(text)) found.push({ from: californiaToday, through: shifted(today, (7 - day) % 7) })
  if (/\bnext week\b/.test(text)) { const monday = (8 - day) % 7 || 7; found.push({ from: shifted(today, monday), through: shifted(today, monday + 6) }) }
  for (const [index, name] of WEEKDAYS.entries()) {
    if (new RegExp(`\\b${name}s?\\b`).test(text)) { const d = shifted(today, (index - day + 7) % 7); found.push({ from: d, through: d }) }
  }
  if (found.length === 0) return null
  return found.every(w => w.from === found[0].from && w.through === found[0].through) ? found[0] : null
}
