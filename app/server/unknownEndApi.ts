import type { IncomingMessage, ServerResponse } from 'node:http'
import type { UnknownEndEvent } from '../src/model/undatedEndEvent'

export function createUnknownEndApi(list: () => Promise<UnknownEndEvent[]>) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<boolean> => {
    if (req.url?.split('?')[0] !== '/api/discover/unknown-end') return false
    const reply = (status: number, value: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(JSON.stringify(value))
    }
    if (req.method !== 'GET') { reply(405, { error: 'Read only.' }); return true }
    if (req.url !== '/api/discover/unknown-end') { reply(400, { error: 'Unsupported query.' }); return true }
    try { reply(200, await list()) } catch { reply(503, { error: 'Additional listings are temporarily unavailable.' }) }
    return true
  }
}
