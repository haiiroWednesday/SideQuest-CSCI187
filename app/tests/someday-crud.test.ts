import { describe, expect, it } from 'vitest'
import { createSomedayController } from '../src/controller/someday'
import { createAccountSomedayController } from '../src/controller/accountData'
import { createMemoryPersonalTables, PersonalStoreError } from '../src/model/personalData'
import { editIntention, removeIntention, type Intention } from '../src/model/someday'

const idea: Intention = { id: 'idea-1', title: 'Jazz', note: 'Friday', status: 'ready', eventId: 'event-1' }
const owner = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'

describe('Someday text edits and permanent removal', () => {
  it('preserves identity, event, status and unrelated ideas while editing', () => {
    const second = { ...idea, id: 'idea-2' }
    const original = [idea, second]
    expect(editIntention(original, idea.id, '  Live jazz  ', '  Saturday  ')).toEqual({
      items: [{ ...idea, title: 'Live jazz', note: 'Saturday' }, second], error: null,
    })
    expect(original[0]).toEqual(idea)
    expect(removeIntention(original, idea.id)).toEqual({ items: [second], error: null })
  })

  it('rejects missing IDs, empty titles and over-limit edits without mutation', () => {
    for (const [id, title, note] of [
      ['missing', 'valid', ''], [idea.id, ' ', ''],
      [idea.id, 'x'.repeat(121), ''], [idea.id, 'valid', 'x'.repeat(501)],
    ]) {
      const result = editIntention([idea], id, title, note)
      expect(result.error).toBeTruthy()
      expect(result.items).toEqual([idea])
    }
    expect(editIntention([idea], idea.id, 'x'.repeat(120), 'x'.repeat(500)).error).toBeNull()
    expect(removeIntention([idea], 'missing').error).toBeTruthy()
  })

  it('persists local edits and removals across controller recreation, including failed writes', () => {
    let data: string | null = null
    let fail = false
    const storage = { getItem: () => data, setItem: (_key: string, value: string) => {
      if (fail) throw new Error('quota')
      data = value
    } }
    const controller = createSomedayController(storage, () => idea.id)
    controller.add('Jazz', 'Friday')
    controller.link(idea.id, 'event-1')
    expect(controller.edit(idea.id, 'Concert', 'Saturday').error).toBeNull()
    expect(createSomedayController(storage).read().items).toEqual([{ ...idea, title: 'Concert', note: 'Saturday' }])
    fail = true
    expect(controller.remove(idea.id).error).toBeTruthy()
    expect(createSomedayController(storage).read().items).toHaveLength(1)
    fail = false
    expect(controller.remove(idea.id).items).toEqual([])
    expect(createSomedayController(storage).read().items).toEqual([])
  })

  it('persists account edits and deletes without exposing another account', async () => {
    const tables = createMemoryPersonalTables()
    const store = tables.forUser(owner)
    const otherStore = tables.forUser(other)
    const created = await store.addIdea({ title: 'Jazz', note: 'Friday', source: 'typed' })
    const unrelated = await otherStore.addIdea({ title: 'Other', note: '', source: 'typed' })
    await store.updateIdea(created.id, { eventId: 'event-1', status: 'ready' })
    const controller = createAccountSomedayController(store)
    await controller.load()
    const edit = await controller.edit(created.id, 'Concert', 'Saturday').saved!
    expect(edit.items[0]).toMatchObject({ title: 'Concert', note: 'Saturday', status: 'ready', eventId: 'event-1' })
    expect((await createAccountSomedayController(store).load()).items).toEqual(edit.items)
    expect((await controller.remove(created.id)).items).toEqual([])
    expect((await createAccountSomedayController(store).load()).items).toEqual([])
    expect(await otherStore.listIdeas()).toEqual([unrelated])
  })

  it('keeps an idea on a refused edit or deletion', async () => {
    const store = createMemoryPersonalTables().forUser(owner)
    const created = await store.addIdea({ title: 'Jazz', note: '', source: 'typed' })
    const controller = createAccountSomedayController(store)
    await controller.load()
    store.updateIdea = async () => { throw new PersonalStoreError('unavailable', 'Edit failed') }
    store.removeIdea = async () => { throw new PersonalStoreError('unavailable', 'Delete failed') }
    const edit = await controller.edit(created.id, 'Concert', '').saved!
    expect(edit).toMatchObject({ items: [created], error: 'Edit failed' })
    expect(await controller.remove(created.id)).toMatchObject({ items: [created], error: 'Delete failed' })
  })

  it('does not resurrect a deleted idea when an older read returns late', async () => {
    const store = createMemoryPersonalTables().forUser(owner)
    const created = await store.addIdea({ title: 'Jazz', note: '', source: 'typed' })
    const controller = createAccountSomedayController(store)
    await controller.load()
    let deliver!: (items: Intention[]) => void
    store.listIdeas = () => new Promise(resolve => { deliver = resolve })
    const stale = controller.load()
    expect((await controller.remove(created.id)).items).toEqual([])
    deliver([created])
    expect((await stale).items).toEqual([])
  })
  it('preserves an edit saved while a stale account read is pending', async () => {
    const store = createMemoryPersonalTables().forUser(owner)
    const created = await store.addIdea({ title: 'Jazz', note: '', source: 'typed' })
    const controller = createAccountSomedayController(store)
    await controller.load()
    let deliver!: (items: Intention[]) => void
    store.listIdeas = () => new Promise(resolve => { deliver = resolve })
    const stale = controller.load()
    const edited = await controller.edit(created.id, 'Concert', 'Saturday').saved!
    expect(edited.items[0]).toMatchObject({ title: 'Concert', note: 'Saturday' })
    deliver([created])
    expect((await stale).items).toEqual(edited.items)
  })

  it('ignores an older account read that settles after a newer read', async () => {
    const store = createMemoryPersonalTables().forUser(owner)
    const created = await store.addIdea({ title: 'Jazz', note: '', source: 'typed' })
    const controller = createAccountSomedayController(store)
    await controller.load()
    const pending: ((items: Intention[]) => void)[] = []
    store.listIdeas = () => new Promise(resolve => { pending.push(resolve) })
    const older = controller.load()
    const newer = controller.load()
    const current = { ...created, title: 'Updated on another device' }
    pending[1]([current])
    expect((await newer).items).toEqual([current])
    pending[0]([created])
    expect((await older).items).toEqual([current])
  })
})
