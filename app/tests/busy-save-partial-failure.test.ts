// Dec 4 audit (ADV-07): changing a saved busy stretch means deleting the old row and adding a new one. If the add
// failed after the delete, a reload showed less busy time than the student ever had. New rows are now saved first,
// so a failed save leaves the server with the last saved week.
import { describe, expect, it, vi } from 'vitest'
import { createAccountBusyController } from '../src/controller/accountData'
import { CELL, DAY_START } from '../src/controller/freeMarks'
import { MAX_BUSY, PersonalStoreError, createMemoryPersonalTables } from '../src/model/personalData'

const USER = '11111111-1111-4111-8111-111111111111'
const DAY = '2030-11-08'
const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const cells = (a: string, b: string) => Array.from({ length: (min(b) - min(a)) / CELL }, (_, i) => (min(a) - DAY_START) / CELL + i)
const saved = async (store: ReturnType<ReturnType<typeof createMemoryPersonalTables>['forUser']>) =>
  (await store.listBusy()).map(r => `${r.start}-${r.end}`).sort()

describe('a busy-time save that fails part way', () => {
  it('keeps the old stretch when the new one cannot be saved', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const busy = createAccountBusyController(store)
    await busy.save({ [DAY]: cells('09:00', '10:00') })
    vi.spyOn(store, 'addBusy').mockRejectedValueOnce(new PersonalStoreError('unavailable', 'SideQuest could not be reached.'))
    const result = await busy.save({ [DAY]: cells('09:00', '11:00') })
    expect(result.error).toBe('SideQuest could not be reached.')
    expect(await saved(store)).toEqual(['09:00-10:00'])
    // The bar goes back to what is saved, and the next save still works.
    expect(result.marks).toEqual({ [DAY]: cells('09:00', '10:00') })
    await busy.save({ [DAY]: cells('09:00', '11:00') })
    expect(await saved(store)).toEqual(['09:00-11:00'])
  })

  it('restores a confirmed deletion if the next deletion fails', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const busy = createAccountBusyController(store)
    const initial = { [DAY]: [...cells('09:00', '10:00'), ...cells('13:00', '14:00')] }
    await busy.save(initial)
    const remove = store.removeBusy.bind(store)
    vi.spyOn(store, 'removeBusy').mockImplementationOnce(remove).mockRejectedValueOnce(new PersonalStoreError('unavailable', 'Network unavailable.'))
    const result = await busy.save({})
    expect(result.error).toBe('Network unavailable.')
    expect(result.marks).toEqual(initial)
    expect(await saved(store)).toEqual(['09:00-10:00', '13:00-14:00'])
    const reloaded = createAccountBusyController(store)
    expect((await reloaded.load()).marks).toEqual(initial)
  })

  it('removes a newly inserted stretch when a later insertion fails', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const busy = createAccountBusyController(store)
    const add = store.addBusy.bind(store)
    vi.spyOn(store, 'addBusy').mockImplementationOnce(add).mockRejectedValueOnce(new PersonalStoreError('unavailable', 'Network unavailable.'))
    const result = await busy.save({ [DAY]: [...cells('09:00', '10:00'), ...cells('13:00', '14:00')] })
    expect(result.error).toBe('Network unavailable.')
    expect(result.marks).toEqual({})
    expect(await saved(store)).toEqual([])
  })

  it('reports an incomplete rollback and displays confirmed remaining data', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const busy = createAccountBusyController(store)
    await busy.save({ [DAY]: [...cells('09:00', '10:00'), ...cells('13:00', '14:00')] })
    const remove = store.removeBusy.bind(store)
    vi.spyOn(store, 'removeBusy').mockImplementationOnce(remove).mockRejectedValueOnce(new Error('offline'))
    vi.spyOn(store, 'addBusy').mockRejectedValueOnce(new Error('offline'))
    const result = await busy.save({})
    expect(result.error).toContain('could not be fully confirmed or restored')
    expect(result.marks).toEqual({ [DAY]: cells('13:00', '14:00') })
    expect(await saved(store)).toEqual(['13:00-14:00'])
  })

  it('never deletes before the new stretch is saved', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const busy = createAccountBusyController(store)
    await busy.save({ [DAY]: cells('09:00', '10:00') })
    const calls: string[] = []
    const add = store.addBusy.bind(store), remove = store.removeBusy.bind(store)
    vi.spyOn(store, 'addBusy').mockImplementation(async d => { calls.push('add'); return add(d) })
    vi.spyOn(store, 'removeBusy').mockImplementation(async id => { calls.push('remove'); return remove(id) })
    await busy.save({ [DAY]: cells('13:00', '14:00') })
    expect(calls).toEqual(['add', 'remove'])
    expect(await saved(store)).toEqual(['13:00-14:00'])
  })

  it('at the saved-stretch cap, makes room first and puts the old stretch back if the add still fails', async () => {
    const store = createMemoryPersonalTables().forUser(USER)
    const busy = createAccountBusyController(store)
    await busy.save({ [DAY]: cells('09:00', '10:00') })
    const add = store.addBusy.bind(store)
    let n = 0
    vi.spyOn(store, 'addBusy').mockImplementation(async d => {
      n++
      if (n === 1) throw new PersonalStoreError('limit', `You have more than ${MAX_BUSY} busy times saved.`)
      if (n === 2) throw new PersonalStoreError('unavailable', 'SideQuest could not be reached.')
      return add(d)
    })
    const result = await busy.save({ [DAY]: cells('13:00', '14:00') })
    expect(result.error).toBe('SideQuest could not be reached.')
    expect(await saved(store)).toEqual(['09:00-10:00'])
  })
})
