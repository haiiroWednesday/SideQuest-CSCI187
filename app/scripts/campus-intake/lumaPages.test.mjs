import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collectLumaPages } from './lumaPages.mjs'

const now = new Date('2026-11-01T12:00Z')
const page = (slug, change = {}, attributes = '') => {
  const event = { name: 'Student panel', url: slug, visibility: 'public', location_type: 'offline',
    start_at: '2026-11-19T21:00:00.000Z', end_at: '2026-11-19T22:00:00.000Z', ...change }
  const schema = { '@type': 'Event', name: 'Student panel', url: 'https://luma.com/' + slug,
    startDate: '2026-11-19T13:00:00-08:00', endDate: '2026-11-19T14:00:00-08:00',
    eventStatus: 'https://schema.org/EventScheduled', location: { name: 'Kenna 102' } }
  const data = { props: { pageProps: { initialData: { data: { event } } } } }
  return new Response('<script id="__NEXT_DATA__" type="application/json"' + attributes + '>' + JSON.stringify(data) +
    '</script><script type="application/ld+json">' + JSON.stringify(schema) + '</script>',
  { headers: { 'Content-Type': 'text/html' } })
}

test('deduplicates reminders before fetching and isolates inaccessible events without disclosing their URL', async () => {
  const requests = []
  const result = await collectLumaPages({ now, approvedRead: true, slugs: ['test', 'test', 'other'], fetchImpl: async (url, init) => {
    requests.push(url)
    assert.equal(init.redirect, 'error')
    return url.endsWith('/test') ? page('test') : page('other', { visibility: 'private' })
  } })
  assert.deepEqual(requests, ['https://luma.com/test', 'https://luma.com/other'])
  assert.deepEqual(result.failures, [2])
  assert.doesNotMatch(JSON.stringify(result), /other/)
  assert.equal(result.records.length, 1)
  assert.equal(result.records[0].occurrenceKey, 'scu-luma:test')
  assert.equal(result.records[0].reviewState, 'held')
})

test('accepts the current anonymous script attribute and still requires one corroborated public event', async () => {
  const read = fetchImpl => collectLumaPages({ approvedRead: true, now, slugs: ['test'], fetchImpl })
  const current = change => page('test', change, ' crossorigin="anonymous"')
  const result = await read(async () => current({}))
  assert.equal(result.records[0].occurrenceKey, 'scu-luma:test')
  assert.equal(result.records[0].reviewState, 'held')
  await assert.rejects(read(async () => current({ visibility: 'unlisted' })), /No verified/)
  await assert.rejects(read(async () => current({ start_at: '2026-11-19T21:15:00Z' })), /No verified/)
  const extraState = (await page('test', { visibility: 'private' }).text()).split('</script>')[0] + '</script>'
  await assert.rejects(read(async () => new Response(await current({}).text() + extraState,
    { headers: { 'Content-Type': 'text/html' } })), /No verified/)
})

test('requires corroboration and excludes past pages from upcoming counts', async () => {
  for (const change of [{ visibility: 'unlisted' }, { url: 'different' }, { name: 'Other' },
    { start_at: '2026-11-19T21:15:00Z' }, { end_at: null }, { location_type: 'online' }]) {
    await assert.rejects(collectLumaPages({ now, approvedRead: true, slugs: ['test'],
      fetchImpl: async () => page('test', change) }), /No verified/)
  }
  const historical = await collectLumaPages({ approvedRead: true, now: new Date('2026-11-20T00:00Z'),
    slugs: ['test'], fetchImpl: async () => page('test') })
  assert.deepEqual(historical.records, [])
  assert.equal(historical.historical, 1)
})

test('rejects arbitrary destinations, credentials and oversized lists before requesting anything', async () => {
  let requests = 0
  for (const slugs of [[], ['https://example.com'], ['../private'], ['test?token=x'], Array(13).fill('test')]) {
    await assert.rejects(collectLumaPages({ slugs, approvedRead: true, fetchImpl: () => requests++ }), /approved/)
  }
  await assert.rejects(collectLumaPages({ slugs: ['test'], fetchImpl: () => requests++ }), /approved/)
  assert.equal(requests, 0)
})
