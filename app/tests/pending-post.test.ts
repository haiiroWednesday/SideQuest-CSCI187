import { describe, expect, it } from 'vitest'
import { PENDING_POST_KEY, pendingPostStore } from './fixtures/pendingPostPrototype'
import type { EventDraft } from '../src/model/eventCatalog'

const id = '11111111-1111-4111-8111-111111111111'
const nextId = '22222222-2222-4222-8222-222222222222'
const draft: EventDraft = { title: 'Workshop', hostName: 'Club', description: 'A workshop', location: 'Library', date: '2030-01-01', start: '12:00', end: '13:00' }
function memory() {
  const data = new Map<string, string>()
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: (key: string) => { data.delete(key) } }
}

describe('pending event submission identity', () => {
  it('retains the exact operation across a new store instance and rotates only after completion', () => {
    const storage = memory()
    const first = pendingPostStore(storage, () => id).prepare(draft)
    expect(pendingPostStore(storage, () => nextId).prepare(draft)).toEqual(first)
    pendingPostStore(storage, () => nextId).complete(id)
    expect(pendingPostStore(storage, () => nextId).prepare(draft).operationId).toBe(nextId)
  })
  it('blocks a changed payload and does not erase the uncertain operation', () => {
    const storage = memory(), store = pendingPostStore(storage, () => id)
    const original = store.prepare(draft)
    expect(() => store.prepare({ ...draft, title: 'Different' })).toThrow('Resolve')
    expect(() => store.complete(nextId)).toThrow('changed')
    expect(store.read()).toEqual(original)
  })
  it('fails closed when storage is blocked, fails to retain data, or contains corrupt state', () => {
    expect(() => pendingPostStore({ ...memory(), setItem: () => { throw Error() } }, () => id).prepare(draft)).toThrow('unavailable')
    expect(() => pendingPostStore({ ...memory(), setItem: () => {} }, () => id).prepare(draft)).toThrow('retain')
    const storage = memory(); storage.setItem(PENDING_POST_KEY, '{bad')
    expect(() => pendingPostStore(storage, () => id).prepare(draft)).toThrow('cannot be read')
    expect(storage.getItem(PENDING_POST_KEY)).toBe('{bad')
  })
})
