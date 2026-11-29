// Runs only through test-disposable-supabase.mjs, which guards loopback endpoints
// and owns the disposable database lifecycle. No browser routes are mocked.
import { expect } from '@playwright/test'

const card = (page, title) => page.getByRole('button', { name: 'View details for ' + title, exact: true })
const planButton = page => page.getByRole('button', { name: /^(Plan it|\+ Plan to attend)$/ })
const removeButton = (page, title) => page.getByRole('button', { name: 'Remove ' + title + ' from My Schedule', exact: true })
const detail = page => page.locator('.sq-sticker-card:visible')

export async function verifyDatabaseCatalog({ browser, base, admin, app, json, pass, runId }) {
  const config = await json(await app('/api/catalog'), 200, 'Catalog configuration')
  expect(config.shared).toBe(true)
  const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  const title = ('Disposable ' + runId + ' student art and technology workshop with extended title').padEnd(80, 'x')
  const draft = {
    title, hostName: 'Disposable test organizer', description: 'First database occurrence ' + runId,
    location: 'Library, second floor, room near the east entrance',
    date, start: '14:00', end: '15:00',
  }
  const first = await json(await app('/api/events', undefined, draft), 201, 'Create first fixture')
  const second = await json(await app('/api/events', undefined, {
    ...draft, description: 'Second database occurrence ' + runId, start: '14:30', end: '15:30',
  }), 201, 'Create overlapping fixture')
  expect(first.id).not.toBe(second.id)
  const bad = await app('/api/events', undefined, { ...draft, title: 'Invalid ' + runId, end: '' })
  expect(bad.status).toBe(400)
  const stored = await admin.from('events').select('id,title,description,event_date,start_time,end_time').in('id', [first.id, second.id])
  expect(stored.error).toBeNull()
  expect(stored.data).toHaveLength(2)
  for (const event of [first, second]) {
    const row = stored.data.find(item => item.id === event.id)
    expect(row).toMatchObject({ title, description: event.description, event_date: date })
    expect(row.start_time.slice(0, 5)).toBe(event.start)
    expect(row.end_time.slice(0, 5)).toBe(event.end)
  }
  const rejected = await admin.from('events').select('id').eq('title', 'Invalid ' + runId)
  expect(rejected.error).toBeNull()
  expect(rejected.data).toHaveLength(0)
  pass('Real public API writes preserve database identity, times and validation')

  // Fresh independent browser profiles, one on a narrow phone, one desktop.
  // The actual built index.html, not demo.html, is the only page loaded.
  for (const width of [320, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    try {
      const page = await context.newPage()
      await page.goto(base + '/#discover')
      const cards = card(page, title)
      await expect(cards).toHaveCount(2, { timeout: 20_000 })
      await expect(page.getByTestId('catalog-not-shared')).toHaveCount(0)
      expect(await page.evaluate(() => localStorage.getItem('sidequest.demo-seed.v7'))).toBeNull()
      // Read both same-title occurrences separately, by their chronological order.
      for (const [index, event] of [first, second].entries()) {
        await cards.nth(index).click()
        await expect(detail(page)).toContainText(event.description)
        if (width === 320) await page.getByRole('button', { name: 'Close details' }).click()
      }
      await page.reload()
      await expect(card(page, title)).toHaveCount(2, { timeout: 20_000 })
    } finally {
      await context.close()
    }
  }
  pass('Two clean browser profiles read distinct persisted occurrences at 320px and 1280px and after reload')
}

export async function verifyAccountPlan({ page, userId, otherUserId, event, admin, pass }) {
  await page.setViewportSize({ width: 320, height: 900 })
  await page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: 'Discover', exact: true }).click()
  await card(page, event.title).click()
  await expect(detail(page)).toContainText(event.description)
  await planButton(page).click()
  async function savedIds() {
    const rows = await admin.from('my_plans').select('user_id,event_id').eq('event_id', event.id)
    expect(rows.error).toBeNull()
    return rows.data.map(row => row.user_id)
  }
  await expect.poll(savedIds, { timeout: 15_000 }).toEqual([userId])
  expect(await savedIds()).not.toContain(otherUserId)
  await removeButton(page, event.title).click()
  await expect.poll(savedIds, { timeout: 15_000 }).toEqual([])
  const stillPublic = await admin.from('events').select('id').eq('id', event.id)
  expect(stillPublic.error).toBeNull()
  expect(stillPublic.data).toEqual([{ id: event.id }])
  await page.getByRole('button', { name: 'Close details' }).click()
  await page.setViewportSize({ width: 1280, height: 900 })
  pass('Real signed-in mobile card save/remove writes the correct account row and preserves the public event')
}
