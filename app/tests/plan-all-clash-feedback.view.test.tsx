// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { useSharedSchedule } from '../src/view/useSharedSchedule'
import { createMemoryPersonalTables } from '../src/model/personalData'
import { PLANNED_IDS_KEY } from '../src/model/schedule'
import type { CampusEvent, EventCatalogPort } from '../src/model/eventCatalog'

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const event = (n: number, title: string, start: string, end: string, attend?: 'dropin'): CampusEvent =>
  ({ id: id(n), title, hostName: 'Club', description: 'Campus activity', location: 'Benson', date: '2030-11-08', start, end, ...(attend ? { attend } : {}) })
const ceramics = event(1, 'Ceramics', '14:00', '15:00')
const choir = event(2, 'Choir', '14:30', '15:30')
const film = event(3, 'Film', '18:00', '19:00')
const food = event(4, 'Coffee', '14:00', '16:00', 'dropin')
const events = [ceramics, choir, film, food]
const catalog = (): EventCatalogPort => ({
  create: vi.fn(),
  listUpcoming: vi.fn(async () => events),
  getById: vi.fn(async value => events.find(e => e.id === value) ?? null),
})
const saved = () => JSON.parse(localStorage.getItem(PLANNED_IDS_KEY) ?? '[]') as string[]
beforeEach(() => localStorage.clear())
afterEach(cleanup)

async function setup() {
  const port = catalog()
  const { result } = renderHook(() => useSharedSchedule(port))
  await waitFor(() => expect(result.current.loading).toBe(false))
  return result
}

describe('bulk planning feedback', () => {
  it('warns about earlier additions even when the last event does not clash, and keeps Undo available', async () => {
    const result = await setup()
    await act(async () => { await result.current.addMany([ceramics.id, choir.id, film.id]) })
    expect(result.current.message).toBe('3 plans added.')
    expect(result.current.warning).toContain('Schedule overlap')
    expect(result.current.warning).toContain('Ceramics')
    expect(result.current.warning).toContain('Choir')
    expect(result.current.warning).not.toContain('Film')
    expect(saved()).toEqual([ceramics.id, choir.id, film.id])
    expect(result.current.change).toMatchObject({ kind: 'added', ids: [ceramics.id, choir.id, film.id] })
    await act(async () => { await result.current.removeMany(result.current.change!.ids) })
    expect(saved()).toEqual([])
  })

  it('does not warn about a drop-in with at least 20 minutes available around a set-time event', async () => {
    const result = await setup()
    await act(async () => { await result.current.addMany([ceramics.id, food.id]) })
    expect(result.current.message).toBe('2 plans added.')
    expect(result.current.warning).toBeNull()
  })

  it('reports which plans were removed and offers Undo when a later removal fails', async () => {
    const store = createMemoryPersonalTables().forUser(id(9))
    await store.addPlan(ceramics.id)
    await store.addPlan(choir.id)
    const original = store.removePlan.bind(store)
    const remove = vi.spyOn(store, 'removePlan')
    remove.mockImplementationOnce(original).mockRejectedValueOnce(new Error('network unavailable'))
    const port = catalog()
    const { result } = renderHook(() => useSharedSchedule(port, store))
    await waitFor(() => expect(result.current.loading).toBe(false))
    await act(async () => { await result.current.removeMany([ceramics.id, choir.id]) })
    expect(result.current.error).toBeTruthy()
    expect(result.current.message).toBe('Removed “Ceramics” from My Schedule.')
    expect(result.current.change).toMatchObject({ kind: 'removed', ids: [ceramics.id] })
    expect(await store.listPlans()).toEqual([choir.id])
    await act(async () => { await result.current.addMany(result.current.change!.ids) })
    expect((await store.listPlans()).sort()).toEqual([ceramics.id, choir.id].sort())
  })

  it('counts only newly saved distinct events and reports a partial failure without hiding the clash', async () => {
    localStorage.setItem(PLANNED_IDS_KEY, JSON.stringify([ceramics.id]))
    const result = await setup()
    await act(async () => { await result.current.addMany([ceramics.id, choir.id, choir.id, id(9)]) })
    expect(result.current.error).toBeTruthy()
    expect(result.current.message).toBe('Added “Choir” to My Schedule.')
    expect(result.current.warning).toContain('Schedule overlap')
    expect(result.current.warning).toContain('Choir')
    expect(result.current.change).toMatchObject({ kind: 'added', ids: [choir.id] })
    await act(async () => { await result.current.removeMany(result.current.change!.ids) })
    expect(saved()).toEqual([ceramics.id])
  })
})
