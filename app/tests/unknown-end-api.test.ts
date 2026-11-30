import { describe, expect, it, vi } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createUnknownEndApi } from '../server/unknownEndApi'

function request(url: string, method = 'GET') {
  const req = { url, method } as IncomingMessage
  const writeHead = vi.fn(), end = vi.fn()
  const res = { writeHead, end } as unknown as ServerResponse
  return { req, res, writeHead, end }
}

describe('unknown-end read-only API', () => {
  it('does not claim unrelated routes, and rejects writes and queries', async () => {
    const list = vi.fn(async () => [])
    const handle = createUnknownEndApi(list)
    const other = request('/api/events')
    expect(await handle(other.req, other.res)).toBe(false)
    expect(other.writeHead).not.toHaveBeenCalled()
    for (const [url, method, status] of [
      ['/api/discover/unknown-end', 'POST', 405],
      ['/api/discover/unknown-end?private=1', 'GET', 400],
    ] as const) {
      const r = request(url, method)
      expect(await handle(r.req, r.res)).toBe(true)
      expect(r.writeHead).toHaveBeenCalledWith(status, expect.objectContaining({ 'Cache-Control': 'no-store' }))
    }
    expect(list).not.toHaveBeenCalled()
  })
  it('distinguishes a successful empty feed from an outage', async () => {
    const list = vi.fn(async () => [])
    const handle = createUnknownEndApi(list)
    const ok = request('/api/discover/unknown-end')
    expect(await handle(ok.req, ok.res)).toBe(true)
    expect(ok.writeHead).toHaveBeenCalledWith(200, expect.anything())
    expect(ok.end).toHaveBeenCalledWith('[]')
    list.mockRejectedValueOnce(new Error('private internal error'))
    const bad = request('/api/discover/unknown-end')
    expect(await handle(bad.req, bad.res)).toBe(true)
    expect(bad.writeHead).toHaveBeenCalledWith(503, expect.anything())
    expect(bad.end.mock.calls[0][0]).not.toContain('private internal error')
  })
})
