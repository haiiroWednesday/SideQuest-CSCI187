import { test, expect, type Page } from '@playwright/test'
import type { EventDraft } from '../src/model/eventCatalog'
import type { PendingPost } from '../tests/fixtures/pendingPostPrototype'

const path = '/tests/fixtures/pendingPostPrototype.ts'
const lockName = 'sidequest.pending-post'
const draft: EventDraft = {
  title: 'Fixture workshop', hostName: 'Fixture club', description: 'Synthetic',
  location: 'Fixture room', date: '2030-01-01', start: '12:00', end: '13:00',
}

async function prepare(page: Page, payload = draft): Promise<PendingPost> {
  return page.evaluate(async ({ path, payload }) => {
    const m: typeof import('../tests/fixtures/pendingPostPrototype') = await import(path)
    return m.pendingPostStore(localStorage, () => crypto.randomUUID(),
      () => m.randomPendingPostCapability(crypto), m.webLocksPendingPostLock(navigator.locks)).prepare(payload)
  }, { path, payload })
}

async function complete(page: Page, record: PendingPost) {
  return page.evaluate(async ({ path, record }) => {
    const m: typeof import('../tests/fixtures/pendingPostPrototype') = await import(path)
    await m.pendingPostStore(localStorage, () => crypto.randomUUID(),
      () => m.randomPendingPostCapability(crypto), m.webLocksPendingPostLock(navigator.locks))
      .complete(record.operationId, record.retryCapability)
  }, { path, record })
}

test('real same-origin tabs retain one uncertain operation under Web Locks @cross-browser', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage()
  await Promise.all([a, b].map(page => page.goto('/e2e/fixtures/pending-post.html')))
  expect(await a.evaluate(() => Boolean(navigator.locks && crypto.randomUUID))).toBe(true)

  // Hold the actual origin-wide lock before either tab can prepare its record.
  // Querying the pending requests proves both contenders queued before release.
  await a.evaluate(async name => {
    await new Promise<void>((entered, reject) => {
      void navigator.locks.request(name, { mode: 'exclusive' }, async () => {
        await new Promise<void>(release => {
          ;(window as Window & { releasePendingFixture?: () => void }).releasePendingFixture = release
          entered()
        })
      }).catch(reject)
    })
  }, lockName)
  const contenders = Promise.all([prepare(a), prepare(b)])
  // Attach a rejection handler while the lock is deliberately held.
  void contenders.catch(() => {})
  try {
    await expect.poll(async () => b.evaluate(async name =>
      (await navigator.locks.query()).pending?.filter(lock => lock.name === name).length ?? 0,
    lockName)).toBe(2)
  } finally {
    await a.evaluate(() => (window as Window & { releasePendingFixture?: () => void }).releasePendingFixture?.())
  }
  const [first, second] = await contenders
  expect(first).toEqual(second)
  expect(first.retryCapability).not.toBe(first.editCapability)
  await b.reload()
  expect(await prepare(b)).toEqual(first)
  await expect(prepare(b, { ...draft, title: 'Different fixture' })).rejects.toThrow('Resolve')
  await complete(a, first)
  const next = await prepare(b)
  expect(next.operationId).not.toBe(first.operationId)
  await expect(complete(a, first)).rejects.toThrow('changed')
  expect(await prepare(b)).toEqual(next)
  await complete(b, next)
})
