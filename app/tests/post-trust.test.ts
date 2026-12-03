// Dec 3, Cyn: students' posts are confirmed by official listings and hidden by enough reports,
// with no team member approving. These pin the rules that decide which post is which.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import { createCatalogApi } from '../server/api'
import { withHiddenPosts, HIDDEN_TTL_MS, type ReportGateway } from '../server/eventReports'
import { isOfficialListing } from '../src/model/postTrust'
import { createEventCatalog, type CampusEvent, type EventCatalogPort } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'
import { createHttpEventCatalog } from '../src/model/httpEventCatalog'
import { scuCalendarId } from '../src/model/scuCalendarId'
import { campusCalendarId } from '../src/model/campusCalendarId'
import { canReport, sendReport } from '../src/controller/reportPost'
import { campusDateFromToday } from './fixtures/campusDates'

const post = (over: Partial<CampusEvent> = {}): CampusEvent => ({
  id: '00000000-0000-4000-8000-000000000001', title: 'Watercolor Night', hostName: 'Art club', description: 'x',
  location: 'Benson Center', date: '2030-11-08', start: '18:00', end: '19:30', ...over,
})
const scu = (over: Partial<CampusEvent> = {}) => post({ id: scuCalendarId(4242), hostName: 'SCU', ...over })
const club = (over: Partial<CampusEvent> = {}) => post({ id: campusCalendarId('abcdef123456'), hostName: 'Club', ...over })

describe('which events are students\u2019 posts', () => {
  it('tells a student post from an official listing', () => {
    expect(isOfficialListing(post())).toBe(false)
    expect(isOfficialListing(scu())).toBe(true)
    expect(isOfficialListing(club())).toBe(true)
    expect(isOfficialListing(post({ source: 'scu-calendar' }))).toBe(true)
  })
})

describe('hidden posts', () => {
  const events = [post(), post({ id: '00000000-0000-4000-8000-000000000002', title: 'Real one' }), scu()]
  const base: EventCatalogPort = { create: vi.fn(), listUpcoming: async () => events, getById: async id => events.find(e => e.id === id) ?? null }

  it('leaves reported posts out of the list and details, but never an official listing', async () => {
    let now = 0
    const gateway: ReportGateway = { report: vi.fn(async () => {}), hiddenIds: vi.fn(async () => new Set([events[0].id, events[2].id.toLowerCase()])) }
    const { catalog, reports } = withHiddenPosts(base, gateway, () => now)
    expect((await catalog.listUpcoming()).map(e => e.title)).toEqual(['Real one', 'Watercolor Night'])
    expect((await catalog.listUpcoming()).map(e => e.id)).not.toContain(events[0].id)
    expect(await catalog.getById(events[0].id)).toBeNull()
    expect(await catalog.getById(events[2].id)).not.toBeNull()
    // Reused for HIDDEN_TTL_MS, read again after, and at once after a report from this server.
    await catalog.listUpcoming()
    expect(gateway.hiddenIds).toHaveBeenCalledTimes(1)
    now += HIDDEN_TTL_MS
    await catalog.listUpcoming()
    expect(gateway.hiddenIds).toHaveBeenCalledTimes(2)
    await reports.report('token', events[1].id, 'not_real')
    await catalog.listUpcoming()
    expect(gateway.hiddenIds).toHaveBeenCalledTimes(3)
  })

  it('hides nothing when reports cannot be read, so a database hiccup never empties Discover', async () => {
    const gateway: ReportGateway = { report: vi.fn(), hiddenIds: vi.fn(async () => { throw new Error('down') }) }
    expect(await withHiddenPosts(base, gateway).catalog.listUpcoming()).toHaveLength(3)
  })
})

const STUDENT = 'student-token-fixture-not-a-secret'
const servers: Server[] = []
afterEach(async () => { await Promise.all(servers.splice(0).map(s => new Promise<void>(resolve => s.close(() => resolve())))) })

async function setup(reporting = true) {
  const catalog = createEventCatalog(createInMemoryEventTable())
  const posted = await catalog.create({ title: 'Free iPads', hostName: 'Totally real', description: 'x', location: 'Benson Center', date: campusDateFromToday(2), start: '18:00', end: '19:00' })
  const publish = vi.fn()
  const reports: ReportGateway = { report: vi.fn(async () => {}), hiddenIds: vi.fn(async () => new Set<string>()) }
  const gateway = { userFor: vi.fn(async (token: string) => token === STUDENT ? 'student-account' : null), catalogFor: vi.fn(() => catalog) }
  const official = scuCalendarId(77)
  const withOfficial: EventCatalogPort = { ...catalog, getById: async id => id === official ? { ...posted, id: official } : catalog.getById(id) }
  const api = createCatalogApi(withOfficial, Date.now, { publish }, { gateway, reports: reporting ? reports : null })
  const server = createServer((req, res) => { void api(req, res) })
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('No server address')
  const origin = `http://127.0.0.1:${address.port}`
  const fetcher: typeof fetch = (input, init) => fetch(origin + String(input), init)
  const report = (id: string, token?: string, body: unknown = { reason: 'not_real' }) => fetcher(`/api/events/report?id=${encodeURIComponent(id)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
  })
  return { posted, official, publish, reports, fetcher, report }
}

describe('report API', () => {
  it('says whether reporting is on, and refuses reports while it is off', async () => {
    const on = await setup()
    expect(await (await on.fetcher('/api/catalog')).json()).toMatchObject({ reporting: true })
    const off = await setup(false)
    expect(await (await off.fetcher('/api/catalog')).json()).not.toHaveProperty('reporting')
    expect((await off.report(off.posted.id, STUDENT)).status).toBe(404)
  })

  it('takes a report only from a signed-in account, on a student post, with a known reason', async () => {
    const s = await setup()
    expect((await s.report(s.posted.id)).status).toBe(401)
    expect((await s.report(s.posted.id, 'not-a-real-session-token')).status).toBe(401)
    expect((await s.report(s.posted.id, STUDENT, { reason: 'spam' })).status).toBe(400)
    expect((await s.report(s.posted.id, STUDENT, { reason: 'not_real', who: 'x' })).status).toBe(400)
    expect((await s.report(s.official, STUDENT)).status).toBe(404)
    expect((await s.report('00000000-0000-4000-8000-0000000000ff', STUDENT)).status).toBe(404)
    expect(s.reports.report).not.toHaveBeenCalled()
    const ok = await s.report(s.posted.id, STUDENT, { reason: 'wrong_details' })
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ reported: s.posted.id })
    // The reporter's own session goes to the database, which records who reported.
    expect(s.reports.report).toHaveBeenCalledWith(STUDENT, s.posted.id, 'wrong_details')
    expect(s.publish).toHaveBeenCalledWith(s.posted.id)
  })

  it('goes through the browser catalog with the signed-in session', async () => {
    const s = await setup()
    const http = createHttpEventCatalog(s.fetcher, async () => STUDENT)
    await http.reportPost!(s.posted.id, 'not_real')
    expect(s.reports.report).toHaveBeenCalledWith(STUDENT, s.posted.id, 'not_real')
    expect(await sendReport(createHttpEventCatalog(s.fetcher, async () => null), s.posted.id, 'not_real')).toMatch(/Sign in/)
  })
})

describe('who sees Report', () => {
  const catalog: EventCatalogPort = { create: vi.fn(), listUpcoming: vi.fn(), getById: vi.fn(), reportPost: vi.fn() }
  const on = { reporting: true, signedIn: true, owns: false, catalog }
  it('a signed-in student, on someone else’s post, when the server takes reports', () => {
    expect(canReport(on, post())).toBe(true)
    expect(canReport({ ...on, reporting: false }, post())).toBe(false)
    expect(canReport({ ...on, signedIn: false }, post())).toBe(false)
    expect(canReport({ ...on, owns: true }, post())).toBe(false)
    expect(canReport(on, scu())).toBe(false)
    expect(canReport({ ...on, catalog: { ...catalog, reportPost: undefined } }, post())).toBe(false)
  })
})
