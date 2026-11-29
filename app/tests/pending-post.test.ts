import { describe, expect, it } from 'vitest'
import { PENDING_POST_KEY, pendingPostStore, webLocksPendingPostLock, type ExclusiveLock } from './fixtures/pendingPostPrototype'
import type { EventDraft } from '../src/model/eventCatalog'

const id = '11111111-1111-4111-8111-111111111111'
const nextId = '22222222-2222-4222-8222-222222222222'
const draft: EventDraft = { title: 'Workshop', hostName: 'Club', description: 'A workshop', location: 'Library', date: '2030-01-01', start: '12:00', end: '13:00' }
const cap = (n: number) => n.toString(16).padStart(64, '0')
function capabilities(start = 1) { let n = start; return () => cap(n++) }
function memory() {
  const data = new Map<string, string>()
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: (key: string) => { data.delete(key) } }
}
// Deterministic fake of one origin-wide exclusive lock shared by independent stores.
function queue(): ExclusiveLock {
  let tail = Promise.resolve()
  return <T>(action: () => T) => {
    const result = tail.then(action)
    tail = result.then(() => undefined, () => undefined)
    return result
  }
}
function store(storage = memory(), makeId = () => id, lock = queue(), makeCapability = capabilities()) {
  return pendingPostStore(storage, makeId, makeCapability, lock)
}

describe('pending event submission identity', () => {
  it('retains the exact operation and both capabilities across a new store instance and rotates only after completion', async () => {
    const storage = memory(), lock = queue()
    const first = await store(storage, () => id, lock).prepare(draft)
    expect(first.retryCapability).not.toBe(first.editCapability)
    expect(await store(storage, () => nextId, lock, capabilities(3)).prepare(draft)).toEqual(first)
    await store(storage, () => nextId, lock).complete(id, first.retryCapability)
    const second = await store(storage, () => nextId, lock, capabilities(3)).prepare(draft)
    expect(second.operationId).toBe(nextId)
    expect(second.retryCapability).not.toBe(first.retryCapability)
    expect(second.editCapability).not.toBe(first.editCapability)
  })
  it('blocks changed payload and incorrect completion proof without erasing the uncertain operation', async () => {
    const s = store(), original = await s.prepare(draft)
    await expect(s.prepare({ ...draft, title: 'Different' })).rejects.toThrow('Resolve')
    await expect(s.complete(nextId, original.retryCapability)).rejects.toThrow('changed')
    await expect(s.complete(id, original.editCapability)).rejects.toThrow('changed')
    expect(await s.read()).toEqual(original)
  })
  it('fails closed when storage is blocked, fails to retain data, or contains corrupt state', async () => {
    await expect(store({ ...memory(), setItem: () => { throw Error() } }).prepare(draft)).rejects.toThrow('unavailable')
    await expect(store({ ...memory(), setItem: () => {} }).prepare(draft)).rejects.toThrow('retain')
    const storage = memory(); storage.setItem(PENDING_POST_KEY, '{bad')
    await expect(store(storage).prepare(draft)).rejects.toThrow('cannot be read')
    expect(storage.getItem(PENDING_POST_KEY)).toBe('{bad')
  })
  it('serializes competing tabs and does not create a second operation for an uncertain matching draft', async () => {
    const storage = memory(), lock = queue()
    const a = store(storage, () => id, lock), b = store(storage, () => nextId, lock, capabilities(3))
    const [first, second] = await Promise.all([a.prepare(draft), b.prepare(draft)])
    expect(first).toEqual(second)
    expect(first.operationId).toBe(id)
    expect(await b.read()).toEqual(first)
  })
  it('rejects a conflicting tab and keeps the original operation intact', async () => {
    const storage = memory(), lock = queue()
    const a = store(storage, () => id, lock), b = store(storage, () => nextId, lock)
    const [first, second] = await Promise.allSettled([a.prepare(draft), b.prepare({ ...draft, title: 'Different' })])
    expect(first.status).toBe('fulfilled')
    expect(second.status).toBe('rejected')
    expect((await b.read())?.operationId).toBe(id)
  })
  it('does not let a delayed completion erase the next deliberate operation', async () => {
    const storage = memory(), lock = queue()
    const a = store(storage, () => id, lock), b = store(storage, () => nextId, lock, capabilities(3))
    const first = await a.prepare(draft)
    await a.complete(first.operationId, first.retryCapability)
    const second = await b.prepare(draft)
    await expect(a.complete(first.operationId, first.retryCapability)).rejects.toThrow('changed')
    expect(await b.read()).toEqual(second)
  })
  it('fails closed without Web Locks and rejects malformed or identical capabilities', async () => {
    await expect(store(memory(), () => id, webLocksPendingPostLock(undefined)).prepare(draft)).rejects.toThrow('coordination')
    await expect(store(memory(), () => id, queue(), () => 'bad').prepare(draft)).rejects.toThrow('independent')
    await expect(store(memory(), () => id, queue(), () => cap(1)).prepare(draft)).rejects.toThrow('independent')
  })
  it('preserves old uncertain records and detects a failed storage removal', async () => {
    const storage = memory(), old = JSON.stringify({ operationId: id, payload: JSON.stringify(draft) })
    storage.setItem(PENDING_POST_KEY, old)
    await expect(store(storage).prepare(draft)).rejects.toThrow('cannot be read')
    expect(storage.getItem(PENDING_POST_KEY)).toBe(old)
    storage.removeItem(PENDING_POST_KEY)
    const s = store({ ...storage, removeItem: () => {} }), pending = await s.prepare(draft)
    await expect(s.complete(pending.operationId, pending.retryCapability)).rejects.toThrow('Could not clear')
    expect(await s.read()).toEqual(pending)
  })
})
