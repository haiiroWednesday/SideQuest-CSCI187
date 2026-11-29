import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it, vi } from 'vitest'
import { createAiProviderBudget } from '../server/aiProviderBudget'
import { createServerHandlers, runHandlers } from '../server/handlers'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'

const event: CampusEvent = {
  id: '11111111-1111-4111-8111-111111111111', title: 'Workshop', hostName: 'Club',
  description: 'Bring a notebook', location: 'Library', date: '2030-11-14', start: '12:00', end: '13:00',
}

describe('shared AI provider admission', () => {
  it('caps large configuration, refuses invalid configuration and supports an explicit zero', () => {
    const cap = createAiProviderBudget(1000)
    expect(Array.from({ length: 100 }, () => cap.reserve()).every(Boolean)).toBe(true)
    expect(cap.reserve()).toBe(false)
    for (const value of [0, -1, 0.5, NaN, Infinity]) expect(createAiProviderBudget(value).reserve()).toBe(false)
  })

  it('resets at UTC midnight, rather than campus midnight', () => {
    let now = new Date('2026-11-29T23:59:59Z')
    const budget = createAiProviderBudget(1, () => now)
    expect(budget.reserve()).toBe(true)
    expect(budget.reserve()).toBe(false)
    now = new Date('2026-11-30T00:00:00Z')
    expect(budget.reserve()).toBe(true)
    expect(budget.reserve()).toBe(false)
  })

  it('uses one budget in the actual server composition for Discover, busy and concurrent Someday', async () => {
    const nativeFetch = globalThis.fetch
    const provider = vi.fn(async (url: RequestInfo | URL) => {
      expect(String(url)).toBe('https://api.openai.com/v1/responses')
      return new Response('fixture provider unavailable', { status: 503 })
    })
    // Only outbound provider requests use this fake; loopback requests below use native fetch.
    vi.stubGlobal('fetch', provider)
    let release!: () => void
    let allReads!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const entered = new Promise<void>(resolve => { allReads = resolve })
    let reads = 0
    const catalog: EventCatalogPort = {
      async listUpcoming() { if (++reads === 3) allReads(); await gate; return [event] },
      async getById() { return event },
      async create() { throw new Error('read-only fixture') },
    }
    const handlers = createServerHandlers({ OPENAI_API_KEY: 'fixture-key', SIDEQUEST_AI_DAILY_LIMIT: '2' }, { catalog })
    const server = createServer((req, res) => {
      void runHandlers(handlers, req, res).then(done => { if (!done) { res.statusCode = 404; res.end() } })
        .catch(() => { if (!res.headersSent) res.statusCode = 500; res.end() })
    })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
    const post = (route: string, body: unknown) => nativeFetch(base + '/api/ai/' + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    try {
      // Three requests are waiting on catalog reads. A busy-time call reserves
      // one slot before they resume; only one of the other three may call AI.
      const pending = [post('someday', { text: 'try ceramics' }), post('someday', { text: 'try painting' }),
        post('discover', { query: 'art workshop' })]
      await entered
      expect((await post('busy', { text: 'class 10 to 11' })).status).toBe(503)
      release()
      const results = await Promise.all(pending)
      expect(results.map(r => r.status).sort()).toEqual([429, 429, 503])
      expect(provider).toHaveBeenCalledTimes(2)
      expect((await post('busy', { text: 'lab 10 to 11' })).status).toBe(429)
      expect(provider).toHaveBeenCalledTimes(2)
    } finally {
      release()
      await new Promise<void>(resolve => server.close(() => resolve()))
      vi.unstubAllGlobals()
    }
  })
})
