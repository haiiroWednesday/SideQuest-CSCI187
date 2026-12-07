import { expect, test } from '@playwright/test'
import { editBusy, open, shooter } from './helpers'

// Dec 1 playtest: busy time drawn on the week could only be removed from the list under it, and that list sat
// past the fold. Now the window itself shows a × (on hover, or after a tap on a phone), removal offers Undo,
// and "Edit busy times" also opens from the top of Your week. Demo day: Tuesday 24 Nov, 10:40am, free 6 to 9pm.
const STEPS = 204
const openDay = (page: import('@playwright/test').Page) => page.locator('.sq-wk-open')
const cellY = async (page: import('@playwright/test').Page, hhmm: string) => {
  const box = (await openDay(page).boundingBox())!
  const [h, m] = hhmm.split(':').map(Number), i = (h * 60 + m - 420) / 5
  return { x: box.x + box.width / 2, y: box.y + ((i + .5) / STEPS) * box.height }
}
const draw = async (page: import('@playwright/test').Page) => {
  await openDay(page).scrollIntoViewIfNeeded()
  const from = await cellY(page, '18:30'), to = await cellY(page, '19:25')
  await page.mouse.move(from.x, from.y); await page.mouse.down()
  for (let k = 1; k <= 6; k++) await page.mouse.move(from.x, from.y + ((to.y - from.y) * k) / 6)
  await page.mouse.up()
  await expect(page.locator('.sq-wk-open .sq-wk-busy')).toHaveCount(1)
}
const listed = async (page: import('@playwright/test').Page) => (await editBusy(page), await page.locator('.sq-busy-time .sq-slip-x').count())

test('a busy window on the week shows a × on hover, removes with one click, and Undo brings it back (1280px)', async ({ page }, info) => {
  const shot = shooter(page, info)
  await open(page, 'discover/when', 1280)
  await draw(page)
  // Dragging and resting elsewhere show no ×.
  await expect(page.locator('.sq-wk-x')).toHaveCount(0)
  const mid = await cellY(page, '19:00')
  await page.mouse.move(mid.x, mid.y)
  await expect(page.locator('.sq-wk-x')).toBeVisible()
  await shot('hover-x')
  await page.locator('.sq-wk-x').click()
  await expect(page.locator('.sq-wk-open .sq-wk-busy')).toHaveCount(0)
  // The toast's entrance waits on the frozen review clock, so check it is there rather than painted.
  const toast = page.locator('.sq-toast', { hasText: 'Busy time removed.' })
  await expect(toast).toBeAttached()
  await toast.getByRole('button', { name: 'Undo', includeHidden: true }).dispatchEvent('click')
  await expect(page.locator('.sq-wk-open .sq-wk-busy')).toHaveCount(1)
  expect(await listed(page)).toBe(1)
})

test('Cmd+Z (Ctrl+Z) brings back a busy window removed by mistake (1280px)', async ({ page }) => {
  await open(page, 'discover/when', 1280)
  await draw(page)
  const mid = await cellY(page, '19:00')
  await page.mouse.move(mid.x, mid.y)
  await expect(page.locator('.sq-wk-tag')).toHaveText(/^Busy /)
  await page.locator('.sq-wk-x').click()
  await expect(page.locator('.sq-wk-open .sq-wk-busy')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.locator('.sq-wk-open .sq-wk-busy')).toHaveCount(1)
})

test.describe('on a phone', () => {
  test.use({ hasTouch: true })
  test('a tap picks the window and shows its ×; a drag never removes it (390px)', async ({ page }, info) => {
    const shot = shooter(page, info)
    await open(page, 'discover/when', 390)
    await openDay(page).scrollIntoViewIfNeeded()
    const blank = await cellY(page, '18:30')
    await page.touchscreen.tap(blank.x, blank.y)
    await expect(page.locator('.sq-wk-open .sq-wk-busy')).toHaveCount(0)
    await draw(page)
    await expect(page.locator('.sq-wk-x')).toHaveCount(0)
    const mid = await cellY(page, '19:00')
    await page.touchscreen.tap(mid.x, mid.y)
    await expect(page.locator('.sq-wk-x')).toBeVisible()
    const x = (await page.locator('.sq-wk-x').boundingBox())!
    // The visible circle is 28px; the hit area around it reaches 44px.
    expect(x.width).toBeGreaterThanOrEqual(24)
    await shot('tap-x')
    await page.locator('.sq-wk-x').tap()
    await expect(page.locator('.sq-wk-open .sq-wk-busy')).toHaveCount(0)
    await page.locator('.sq-toast', { hasText: 'Busy time removed.' }).getByRole('button', { name: 'Undo', includeHidden: true }).dispatchEvent('click')
    await expect(page.locator('.sq-wk-open .sq-wk-busy')).toHaveCount(1)
  })
})

test('"Edit busy times" opens from the top of Your week on a phone (390px)', async ({ page }, info) => {
  const shot = shooter(page, info)
  await open(page, 'discover/when', 390)
  await shot('top-link')
  const top = page.locator('.sq-edit-busy-top')
  expect((await top.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
  await top.click()
  await expect(page.locator('.sq-edit-busy')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#sq-edit-busy')).toBeInViewport()
  await expect(page.locator('#sq-edit-busy :focus')).toHaveCount(1)
  await shot('editor-open')
})

test('a laptop keeps only the editor button under the week (1280px)', async ({ page }) => {
  await open(page, 'discover/when', 1280)
  await expect(page.locator('.sq-edit-busy-top')).toBeHidden()
  await expect(page.locator('.sq-edit-busy')).toHaveCount(1)
})

// Dec 2 playtest: removing a plan was hard to find. A plan tapped to the front shows the same ×.
for (const width of [390, 1280]) {
  test(`a plan tapped on the week shows a ×; removing it offers Undo, and Cmd+Z works too (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await open(page, 'schedule', width)
    const plans = page.locator('.sq-wk-open .sq-wk-plan')
    // The demo schedule loads its catalog asynchronously; count only after a real plan has rendered.
    await expect(plans.first()).toBeVisible()
    const before = await plans.count()
    expect(before).toBeGreaterThan(0)
    const first = plans.first()
    const title = await first.locator('b').textContent()
    await first.scrollIntoViewIfNeeded()
    // Dec 5: the tap opens the plan's card; closing it leaves the plan in front with its ×.
    await first.click()
    await expect(page.locator('.sq-lift-layer #sq-detail-title')).toHaveText(title!)
    await page.keyboard.press('Escape')
    await expect(page.locator('.sq-lift-layer')).toHaveCount(0)
    const x = first.locator('.sq-wk-x')
    await expect(x).toBeVisible()
    await shot('plan-x')
    await x.click()
    await expect(plans).toHaveCount(before - 1)
    await page.keyboard.press('ControlOrMeta+z')
    await expect(plans).toHaveCount(before)
    await expect(page.locator('.sq-wk-open .sq-wk-plan b', { hasText: title! })).toHaveCount(1)
  })
}

test('a tapped plan keeps its name clear of the × (Dec 2)', async ({ page }) => {
  await open(page, 'schedule', 1280)
  const plan = page.locator('.sq-wk-open .sq-wk-plan').first()
  await plan.scrollIntoViewIfNeeded()
  await plan.click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.sq-lift-layer')).toHaveCount(0)
  const x = await plan.locator('.sq-wk-x').boundingBox()
  const name = await plan.locator('b').evaluate(b => { const r = document.createRange(); r.selectNodeContents(b); return [...r.getClientRects()].map(c => ({ left: c.left, right: c.right, top: c.top, bottom: c.bottom })) })
  for (const line of name) {
    const overlaps = line.right > x!.x && line.left < x!.x + x!.width && line.bottom > x!.y && line.top < x!.y + x!.height
    expect(overlaps).toBe(false)
  }
})
