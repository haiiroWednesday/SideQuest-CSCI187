// Calendar dates are campus day keys, independent of the viewer's time zone.
import { isValidDate } from '../model/events'
import { calendarDay } from '../model/eventTiming'

export type DiscoverFilter = { query: string; date: string }
export const ALL_EVENTS: DiscoverFilter = { query: '', date: '' }

export function discoverDayFromHash(hash: string) {
  const day = /^#discover\/(\d{4}-\d{2}-\d{2})$/.exec(hash)?.[1]
  return day && isValidDate(day) ? day : null
}

const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const shortName = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullName = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' })
const atDay = (date: string) => new Date(date + 'T12:00:00Z')

export function discoverDates(events: readonly { date: string }[], selected: string) {
  const counts = new Map<string, number>()
  for (const { date } of events) counts.set(date, (counts.get(date) ?? 0) + 1)
  // Keep the selected month reachable if the last matching event disappears.
  const months = [...new Set([...counts.keys(), selected].filter(Boolean).map(date => date.slice(0, 7)))].sort()
  return {
    selected, label: selected ? shortName.format(atDay(selected)) : 'All dates',
    count: events.length,
    months: months.map(key => {
      const first = key + '-01'
      const { year, month, weekday } = calendarDay(first)
      const length = new Date(Date.UTC(year, month, 0)).getUTCDate()
      return {
        key, name: monthName.format(atDay(first)), lead: (weekday + 6) % 7,
        days: Array.from({ length }, (_, i) => {
          const date = key + '-' + String(i + 1).padStart(2, '0')
          const count = counts.get(date) ?? 0
          return {
            date, number: i + 1, count,
            label: fullName.format(atDay(date)) + ', ' + count + (count === 1 ? ' event' : ' events'),
          }
        }),
      }
    }),
  }
}

export type DiscoverDates = ReturnType<typeof discoverDates>
