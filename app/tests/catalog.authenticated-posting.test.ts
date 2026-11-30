import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import { createCatalogApi } from '../server/api'
import { createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { createHttpEventCatalog } from '../src/model/httpEventCatalog'
import { createSupabaseEventCatalogFromEnv } from '../src/model/supabaseEventTable'
import { campusDateFromToday } from './fixtures/campusDates'

const token = 'fixture-student-token-not-a-secret'
const draft = { title: 'Verified workshop', hostName: 'Club', description: 'A workshop', location: 'Library', date: campusDateFromToday(7), start: '10:00', end: '11:00' }
const servers: Server[] = []
afterEach(async () => { await Promise.all(servers.splice(0).map(s => new Promise<void>(resolve => s.close(() => resolve())))) })
async function setup(enabled = true) {
  const publicTable = createInMemoryEventTable()
  const privateTable = createInMemoryEventTable()
  const publicCatalog = createEventCatalog(publicTable)
  const privateCatalog = createEventCatalog(privateTable)
  let active = true
  const verify = vi.fn(async (value: string) => active && value === token ? 'verified-actor' : null)
  const scoped = vi.fn((_value: string) => privateCatalog)
  const publish = vi.fn()
  const api = createCatalogApi(publicCatalog, Date.now, { publish }, { gateway: enabled ? { userFor: verify, catalogFor: scoped } : null })
  const server = createServer((req,res) => { void api(req,res) })
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0,'127.0.0.1',resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('No server address')
  const origin = 'http://127.0.0.1:' + address.port
  const fetcher: typeof fetch = (input, init) => fetch(origin + String(input), init)
  const post = (value?: string, body: unknown = draft) => fetcher('/api/events',{method:'POST',headers:{'Content-Type':'application/json',...(value ? {Authorization:'Bearer '+value}: {})},body:JSON.stringify(body)})
  return { publicTable, privateTable, fetcher, post, verify, scoped, publish, revoke: () => { active = false } }
}

describe('verified posting API', () => {
  it('allows public reading, rejects missing and invalid sessions, forwards the real session and rechecks after revocation', async () => {
    const s = await setup()
    expect(await (await s.fetcher('/api/catalog')).json()).toEqual({ shared: true, postingRequiresSignIn: true })
    expect(await (await s.fetcher('/api/events')).json()).toEqual([])
    expect((await s.post()).status).toBe(401)
    expect((await s.post('invalid-token-long-enough')).status).toBe(401)
    expect(s.scoped).not.toHaveBeenCalled()
    expect((await s.post(token)).status).toBe(201)
    expect(s.scoped).toHaveBeenCalledWith(token)
    expect(s.privateTable.rows.size).toBe(1)
    expect(s.publicTable.rows.size).toBe(0)
    expect(s.publish).toHaveBeenCalledOnce()
    s.revoke()
    expect((await s.post(token)).status).toBe(401)
    expect(s.privateTable.rows.size).toBe(1)
    expect(s.verify).toHaveBeenCalledTimes(3)
  })
  it('fails closed when auth gateway is missing', async () => {
    const s = await setup(false)
    expect((await s.post(token)).status).toBe(503)
    expect(s.publicTable.rows.size).toBe(0)
  })
  it('checks the current tab token at submit time, never sends it on public GET, and refuses missing token', async () => {
    const s = await setup()
    let current: string | null = token
    const seen: (string | null)[] = []
    const fetcher: typeof fetch = (input, init) => { seen.push(new Headers(init?.headers).get('authorization')); return s.fetcher(input, init) }
    const catalog = createHttpEventCatalog(fetcher, async () => current)
    await catalog.listUpcoming()
    await catalog.create(draft)
    current = null
    await expect(catalog.create(draft)).rejects.toThrow('Sign in')
    expect(seen).toEqual([null,'Bearer '+token])
  })
  it('uses the supplied actor token for actual Supabase SDK requests and never for an unrelated public client', async () => {
    const seen: {method:string;auth:string|null;key:string|null}[] = []
    const id='11111111-1111-4111-8111-111111111111'
    const key='sb_publishable_fixture_not_real'
    const env={SUPABASE_URL:'https://posting.example.test',SUPABASE_PUBLISHABLE_KEY:key}
    const fetchImpl: typeof fetch = async (input,init) => {
      const req=new Request(input,init)
      seen.push({method:req.method,auth:req.headers.get('authorization'),key:req.headers.get('apikey')})
      const body=req.method==='POST'?{...await req.json(),id,start_time:'10:00:00',end_time:'11:00:00'}:[]
      return new Response(JSON.stringify(body),{status:req.method==='POST'?201:200,headers:{'content-type':'application/json'}})
    }
    const scoped=createSupabaseEventCatalogFromEnv(env,{accessToken:token,fetchImpl})!
    const publicRead=createSupabaseEventCatalogFromEnv(env,{fetchImpl})!
    await scoped.create(draft)
    await publicRead.listUpcoming()
    expect(seen.map(r=>r.method)).toEqual(['GET','POST','GET'])
    expect(seen.slice(0,2).every(r=>r.auth==='Bearer '+token && r.key===key)).toBe(true)
    expect(seen[2].auth).not.toBe('Bearer '+token)
  })
})
