import { createServer } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { createAiProviderBudget } from '../server/aiProviderBudget'
import { createAiDiscoverApi } from '../server/aiDiscover'
import { createAiAssistApi } from '../server/aiAssist'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'

describe('shared AI provider admission', () => {
  it('supports zero, caps oversized limits, and resets at Pacific midnight', () => {
    const before = new Date('2026-11-25T07:59:00Z')
    const after = new Date('2026-11-25T08:00:00Z')
    expect(createAiProviderBudget(0).reserve(before)).toBe(false)
    const one = createAiProviderBudget(1)
    expect(one.reserve(before)).toBe(true)
    expect(one.reserve(before)).toBe(false)
    expect(one.reserve(after)).toBe(true)
    const capped = createAiProviderBudget(10000)
    expect(Array.from({ length: 101 }, () => capped.reserve(before)).filter(Boolean)).toHaveLength(100)
  })

  it('disables paid calls for malformed explicit configuration, and defaults only when omitted', () => {
    const now = new Date('2026-11-29T20:00:00Z')
    for (const value of [-1, 0.5, NaN, Infinity, -Infinity]) {
      expect(createAiProviderBudget(value).reserve(now)).toBe(false)
    }
    const unset = createAiProviderBudget()
    expect(Array.from({ length: 101 }, () => unset.reserve(now)).filter(Boolean)).toHaveLength(100)
  })

  it('shares one ceiling across concurrent Discover and busy/Someday HTTP calls', async () => {
    const now = new Date('2026-11-24T17:00:00Z')
    const event: CampusEvent = { id: '11111111-1111-4111-8111-111111111111', title: 'Art workshop', hostName: 'Art Club',
      description: 'Painting', location: 'Library', date: '2026-11-25', start: '10:00', end: '11:00' }
    const catalog: EventCatalogPort = { listUpcoming: async () => [event], getById: async () => event, create: async () => event }
    const provider = vi.fn(async () => new Response('down', { status: 503 })) as unknown as typeof fetch
    const config = { apiKey: 'fixture', fetcher: provider, clock: () => now, budget: createAiProviderBudget(2) }
    const discover = createAiDiscoverApi(catalog, config)
    const assist = createAiAssistApi(catalog, config)
    const server = createServer((req, res) => { void (async () => {
      if (!await discover(req, res) && !await assist(req, res)) { res.writeHead(404); res.end() }
    })() })
    try {
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
      const addr = server.address()
      if (!addr || typeof addr === 'string') throw Error('No test port')
      const post = (path: string, body: object) => fetch('http://127.0.0.1:' + addr.port + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const responses = await Promise.all([
        post('/api/ai/discover', { query: 'art workshop' }),
        post('/api/ai/busy', { text: 'class 10 to 11' }),
        post('/api/ai/someday', { text: 'try art' }),
        post('/api/ai/someday', { text: 'try pottery' }),
      ])
      expect(responses.map(r => r.status).sort()).toEqual([429, 429, 503, 503])
      expect(provider).toHaveBeenCalledTimes(2)
      // No paid call is needed for an empty recognized weekend.
      expect((await post('/api/ai/discover', { query: 'art next weekend' })).status).toBe(200)
      expect(provider).toHaveBeenCalledTimes(2)
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  })
})
