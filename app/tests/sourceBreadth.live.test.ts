// Compare public departmental calendars with central Discover coverage at the same horizon.
import { expect, it } from 'vitest'
import { createScuCalendarCatalog } from '../server/scuCalendar'
import { campusNow, createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'

const groups = ['Campus Calendar', 'Arts & Sciences', 'School of Law', 'Global Engagement', 'Office for Multicultural Learning']
const run = process.env.SIDEQUEST_LIVE_SOURCE_BREADTH === '1' ? it : it.skip

run('counts incremental public department listings within 45 days', async () => {
  const now = new Date()
  const cutoff = campusNow(new Date(now.getTime() + 45 * 86_400_000)).date
  async function read(group?: string) {
    const base = createEventCatalog(createInMemoryEventTable())
    const source = createScuCalendarCatalog(base, { publish: () => {} }, {
      clock: () => now.getTime(),
      fetcher: (input, init) => {
        const url = new URL(String(input))
        url.pathname = url.pathname.replace(/\/end_date\/[^/]+/, '/end_date/%2B45%20days')
        if (group) url.pathname = url.pathname.replace('/events/', '/events/group/' + encodeURIComponent(group) + '/')
        return fetch(url, init)
      },
    })
    await source.refresh()
    return {
      group: group ?? 'central',
      available: source.unavailableSources().length === 0,
      events: (await source.catalog.listUpcoming()).filter(event => event.date <= cutoff),
    }
  }

  const baseline = await read()
  const official = new Set(baseline.events.map(event => event.id))
  const results = []
  for (const group of groups) {
    const result = await read(group)
    const extra = result.events.filter(event => !official.has(event.id))
    results.push({
      group, available: result.available, eligible: result.available ? result.events.length : null,
      extra: result.available && baseline.available ? extra.map(event => ({
        title: event.title, date: event.date, start: event.start, id: event.id,
      })) : null,
    })
  }
  console.log('SOURCE_BREADTH ' + JSON.stringify({ baseline: baseline.events.length, results }))
  expect(baseline.available).toBe(true)
  expect(results.every(result => result.available)).toBe(true)
}, 180_000)
