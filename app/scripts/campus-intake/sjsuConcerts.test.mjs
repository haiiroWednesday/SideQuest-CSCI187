import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collectSjsuConcerts } from './sjsuConcerts.mjs'

const now = new Date('2026-12-10T06:00:00Z')
const concert = {
  id: 10, title: 'Winter concert', private: false, publish_status: 'published',
  show_in_listings: true, status: 'live', experience: 'inperson',
  location_name: 'Mission Santa Clara de Asís', address: '500 El Camino Real, Santa Clara, CA 95053',
  groups: [{ id: 43837759380849 }],
  localist_url: 'https://events.sjsu.edu/event/winter-concert',
  event_instances: [{ event_instance: {
    id: 11, event_id: 10, all_day: false, start: '2026-12-12T19:30:00-08:00', end: null,
  } }],
}

function response(events, current = 1, total = 1) {
  return Response.json({ events: events.map(event => ({ event })), page: { current, total } })
}

test('keeps a timed Mission concert with its occurrence ID and no invented end', async () => {
  const result = await collectSjsuConcerts({ approvedRead: true, now, fetchImpl: async href => {
    const url = new URL(href)
    assert.equal(url.origin, 'https://events.sjsu.edu')
    assert.equal(url.searchParams.get('start'), '2026-12-09')
    return response([concert])
  } })
  const [event] = result.records
  assert.equal(event.occurrenceKey, 'sjsu-concerts-scu:11')
  assert.equal(event.start, '19:30')
  assert.equal(event.end, null)
  assert.equal(event.reviewState, 'held')
  assert.ok(event.reasons.includes('eligibility-review'))
  assert.equal(event.sourceUrl, concert.localist_url)
})

test('excludes private, off-campus, all-day, and untimed records', async () => {
  const instance = concert.event_instances[0].event_instance
  const result = await collectSjsuConcerts({ approvedRead: true, now, fetchImpl: async () => response([
    { ...concert, private: true },
    { ...concert, address: 'San Jose, CA' },
    { ...concert, event_instances: [{ event_instance: { ...instance, all_day: true } }] },
    { ...concert, event_instances: [{ event_instance: { ...instance, start: '2026-12-12' } }] },
    { ...concert, localist_url: concert.localist_url + '?token=private' },
  ]) })
  assert.deepEqual(result.records, [])
})

test('rejects a partial or oversized pagination response', async () => {
  await assert.rejects(collectSjsuConcerts({ approvedRead: true, now,
    fetchImpl: async () => response([concert], 1, 2),
  }), /incomplete Localist/)
  await assert.rejects(collectSjsuConcerts({ approvedRead: true, now,
    fetchImpl: async () => response([concert], 1, 5),
  }), /incomplete Localist/)
})

test('requires approval before reading the feed', async () => {
  await assert.rejects(collectSjsuConcerts({ fetchImpl: async () => {
    assert.fail('Disabled source should never make a request')
  } }), /requires source approval/)
})

test('accepts a healthy empty group and reads every page of a nonempty group', async () => {
  const empty = await collectSjsuConcerts({ approvedRead: true, now,
    fetchImpl: async () => response([], 1, 0),
  })
  assert.deepEqual(empty.records, [])

  const campusOnlyOnPageTwo = await collectSjsuConcerts({ approvedRead: true, now,
    fetchImpl: async href => {
      const page = Number(new URL(href).searchParams.get('page'))
      return page === 1 ? response([{ ...concert, address: 'San Jose, CA' }], 1, 2)
        : response([concert], 2, 2)
    },
  })
  assert.equal(campusOnlyOnPageTwo.pages, 2)
  assert.equal(campusOnlyOnPageTwo.records.length, 1)
})

test('malformed Localist rows and contradictory totals fail visibly', async () => {
  for (const reply of [response([concert], 1, 0), response([], 1, 2),
    Response.json({ events: [{}], page: { current: 1, total: 1 } })]) {
    await assert.rejects(collectSjsuConcerts({ approvedRead: true, now,
      fetchImpl: async () => reply }), /incomplete Localist/)
  }
})

test('accepts the explicit empty first page served by Localist on December 13', async () => {
  const result = await collectSjsuConcerts({ approvedRead: true, now, fetchImpl: async () =>
    Response.json({ events: [], page: { current: 1, size: 25, total: 1, total_items: 0 } }) })
  assert.deepEqual(result.records, [])
})
