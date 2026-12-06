// VIEW: one colour per suggested category, shared by Discover filters, event stubs and My Schedule.
// Bright enough to tell apart at a glance, warm enough to sit with the maroon and gold.
// [ink, tint, deep]: ink for icons and lines, tint for light fills, deep for text on the tint.
import type { EventCategory } from '../controller/eventCategory'
import type { CSSProperties } from 'react'

export const CATEGORY_COLORS: Record<EventCategory | 'all', [string, string, string]> = {
  // Brighter and further apart (Nov 2026), still warm enough to sit beside the maroon and gold.
  all: ['#b3203d', '#f6dbe0', '#7f1929'],
  arts: ['#b8327a', '#f7dcea', '#7d1f52'],
  learning: ['#2f6fbf', '#dce8f7', '#1f4c85'],
  social: ['#e8961c', '#fcebd0', '#8a530b'],
  // Dec 6: lime, so Sports no longer reads as a second Wellness green.
  sports: ['#7d9f16', '#eef4d3', '#4c6309'],
  // Dec 6: still red, with a touch more orange.
  service: ['#dc4d26', '#fbe1d8', '#8f2c15'],
  wellness: ['#169c8f', '#d5f1ed', '#0e655d'],
  faith: ['#6f4bb8', '#e9e1f7', '#47297f'],
  other: ['#8a7b72', '#eee7e1', '#5c504a'],
}

export function categoryStyle(category: EventCategory | 'all' | string): CSSProperties {
  const [ink, tint, deep] = CATEGORY_COLORS[category as EventCategory] ?? CATEGORY_COLORS.other
  return { '--cat': ink, '--cat-tint': tint, '--cat-deep': deep } as CSSProperties
}
