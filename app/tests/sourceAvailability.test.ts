import { describe, expect, it, vi } from 'vitest'
import { readUnavailableSources } from '../src/controller/sourceAvailability'

describe('campus source availability client', () => {
  it('reads and deduplicates unavailable sources and distinguishes an empty status', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ unavailable: ['Club B', 'Club A', 'Club A'] })))
    expect(await readUnavailableSources(fetcher)).toEqual(['Club A', 'Club B'])
    expect(fetcher.mock.calls.length).toBe(1)
    expect(await readUnavailableSources(async () => new Response(JSON.stringify({ unavailable: [] })))).toEqual([])
  })
  it('never interprets an invalid or failed response as all sources available', async () => {
    expect(await readUnavailableSources(async () => new Response('offline', { status: 503 }))).toBeNull()
    expect(await readUnavailableSources(async () => new Response(JSON.stringify({ unavailable: [7] })))).toBeNull()
    expect(await readUnavailableSources(async () => { throw new Error('offline') })).toBeNull()
  })
})
