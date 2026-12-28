import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DiscoverScreen } from '../controller/presentScreens'

// A full term can contain hundreds of illustrated tickets. Keep the whole
// catalog searchable, then mount the next batch of days just before it appears.
const BATCH_SIZE = 32

export function useTicketBatch(days: DiscoverScreen['days'], enabled: boolean, requested: string | null) {
  const [limit, setLimit] = useState(BATCH_SIZE)
  const next = useRef<HTMLButtonElement>(null)
  const target = requested ? days.findIndex(day => day.events.some(ticket => ticket.id === requested)) : -1
  let end = 0, count = 0
  while (end < days.length && (!enabled || count < limit || end <= target)) count += days[end++].events.length
  const more = end < days.length
  // A deep link or a result from Ask can open well beyond the first page.
  // Keep its row mounted when the card turns back.
  useLayoutEffect(() => {
    if (enabled && target >= 0 && count > limit) setLimit(count)
  }, [count, enabled, limit, target])
  useEffect(() => {
    const button = next.current
    if (!button || !more || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && document.activeElement !== button) {
        observer.disconnect()
        setLimit(count + BATCH_SIZE)
      }
    }, { rootMargin: '800px 0px' })
    observer.observe(button)
    return () => observer.disconnect()
  }, [more, count])
  const firstNew = days[end]?.date
  const nextDay = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!nextDay.current) return
    document.getElementById('sq-day-' + nextDay.current)?.parentElement?.querySelector<HTMLElement>('.sq-stub')?.focus()
    nextDay.current = null
  }, [limit])
  const showMore = () => {
    nextDay.current = firstNew
    setLimit(count + BATCH_SIZE)
  }
  return { shown: days.slice(0, end), more, next, showMore }
}
