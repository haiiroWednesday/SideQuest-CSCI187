// Signed in, a plan of a campus listing (SCU calendar, club calendars) cannot go to my_plans, whose
// event_id must name a stored event. It is kept in this browser instead and still comes back after a
// reload; plans of posted events keep going to the account.
import { describe, expect, it, vi } from 'vitest'
import { ACCOUNT_LISTING_PLANS_KEY, createAccountScheduleController } from '../src/controller/accountData'
import { createMemoryPersonalTables } from '../src/model/personalData'
import { scuCalendarId } from '../src/model/scuCalendarId'
import { campusCalendarId } from '../src/model/campusCalendarId'
import type { DeviceStorage } from '../src/model/deviceStorage'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'

const USER = '11111111-1111-4111-8111-111111111111'
const POSTED = '00000000-0000-4000-8000-000000000001'
const SCU = scuCalendarId(424242)
const CLUB = campusCalendarId('abcdef0123456789')
const ev = (id: string, start: string, end: string): CampusEvent => ({ id, title: id, description: 'x', hostName: 'Club', location: 'Benson', date: '2030-11-08', start, end })
const events = [ev(POSTED, '09:00', '10:00'), ev(SCU, '12:00', '13:00'), ev(CLUB, '15:00', '16:00')]
const catalog: EventCatalogPort = { create: vi.fn(), listUpcoming: async () => events, getById: async id => events.find(e => e.id === id) ?? null }
const device = (initial: Record<string, string> = {}): DeviceStorage & { data: Map<string, string> } => {
  const data = new Map(Object.entries(initial))
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v) }, removeItem: k => { data.delete(k) } }
}

describe('signed-in plans of campus listings', () => {
  it('keeps listing plans in the browser and posted-event plans in the account', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const add = vi.spyOn(store, 'addPlan')
    const browser = device()
    const schedule = createAccountScheduleController(catalog, store, () => browser)
    await schedule.add(POSTED)
    const result = await schedule.add(SCU)
    await schedule.add(CLUB)
    expect(result.error ?? null).toBeNull()
    expect(add.mock.calls.map(([id]) => id)).toEqual([POSTED])
    expect(await store.listPlans()).toEqual([POSTED])
    expect(JSON.parse(browser.data.get(ACCOUNT_LISTING_PLANS_KEY)!)).toEqual([SCU, CLUB])
  })

  it('brings every plan back after a reload', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const browser = device()
    const first = createAccountScheduleController(catalog, store, () => browser)
    await first.add(SCU)
    await first.add(POSTED)
    const reloaded = createAccountScheduleController(catalog, store, () => browser)
    expect([...(await reloaded.read()).schedule.ids].sort()).toEqual([POSTED, SCU].sort())
  })

  it('removes a listing plan from the browser only', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const remove = vi.spyOn(store, 'removePlan')
    const browser = device()
    const schedule = createAccountScheduleController(catalog, store, () => browser)
    await schedule.add(SCU)
    const result = await schedule.remove(SCU)
    expect(result.schedule.ids).toEqual([])
    expect(remove).not.toHaveBeenCalled()
    expect(JSON.parse(browser.data.get(ACCOUNT_LISTING_PLANS_KEY)!)).toEqual([])
  })

  it('undoes a listing plan the browser refused to save, and says so', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const refusing: DeviceStorage = { getItem: () => null, setItem: () => { throw new Error('full') }, removeItem: () => {} }
    const schedule = createAccountScheduleController(catalog, store, () => refusing)
    const result = await schedule.add(SCU)
    expect(result.schedule.ids).toEqual([])
    expect(result.error).toBe('This browser could not save that plan. Try again.')
  })

  it('ignores damaged browser data and anything that is not a listing ID', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const damaged = createAccountScheduleController(catalog, store, () => device({ [ACCOUNT_LISTING_PLANS_KEY]: '{oops' }))
    expect((await damaged.read()).schedule.ids).toEqual([])
    const foreign = createAccountScheduleController(catalog, store, () => device({ [ACCOUNT_LISTING_PLANS_KEY]: JSON.stringify([POSTED, 7, SCU]) }))
    expect((await foreign.read()).schedule.ids).toEqual([SCU])
  })
})
