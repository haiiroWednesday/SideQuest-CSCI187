import { expect, test, type Page } from '@playwright/test'
import { open, pickDate, pickTime } from './helpers'

// The rose hummingbird from Cyn's kit, in motion, one behaviour per place (Nov 29). It is
// decoration: hidden from screen readers, and still (or gone, for the dart) with reduced motion.
// A new student: no events, plans, ideas or groups. Written inside the page, so "today" is the test clock's day.
async function empty(page: Page) {
  await page.evaluate(() => {
    const d = new Date(), p = (n: number) => String(n).padStart(2, '0'), today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    for (const k of ['sidequest.demo-seed.v7', 'sidequest.demo-extras.v1', 'sidequest.demo-dropin.v1']) localStorage.setItem(k, today)
    for (const k of ['sidequest.local-catalog.v1', 'sidequest.planned-event-ids.v1', 'sidequest.someday-intentions.v1', 'sidequest.posted-ids.v1', 'sidequest.demo-friend-groups.v3']) localStorage.setItem(k, '[]')
  })
  await page.reload()
}
const bird = (page: Page, act: string) => page.locator(`.sq-rosebird-${act}`)
async function moving(page: Page, act: string) {
  const b = bird(page, act)
  await b.scrollIntoViewIfNeeded()
  await expect(b).toHaveAttribute('aria-hidden', 'true')
  await expect(b.locator('img')).toHaveAttribute('src', new RegExp(`bird-${act}`))
  await expect.poll(() => b.locator('img').evaluate(i => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  return b
}

for (const width of [390, 1280]) {
  test(`hovers on sign in, sips at the end of Discover (${width}px)`, async ({ page }, info) => {
    await open(page, 'discover', width)
    const end = await moving(page, 'sip')
    await end.scrollIntoViewIfNeeded()
    const [b, p] = [await end.boundingBox(), await page.getByText("That's everything.").boundingBox()]
    expect(b!.x + b!.width).toBeLessThanOrEqual(p!.x + 4)
    await page.screenshot({ path: info.outputPath(`sip-${width}.png`) })
    await page.goto('/demo.html?login#login')
    await moving(page, 'hover')
    const h = await bird(page, 'hover').boundingBox()
    // The words of the heading, not its full-width box.
    const t = await page.getByRole('heading', { name: 'Sign in' }).evaluate(el => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, height: b.height } })
    // Beside the heading, never over its words.
    expect(h!.x + h!.width).toBeLessThanOrEqual(t!.x + 6)
    expect(h!.y).toBeLessThan(t!.y + t!.height)
    await page.screenshot({ path: info.outputPath(`hover-${width}.png`) })
    // The code step has a longer heading: the bird has done its job and steps aside.
    await page.getByLabel('SCU email address').fill('cjiao@scu.edu')
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('heading', { name: 'Enter verification code' })).toBeVisible()
    await expect(bird(page, 'hover')).toHaveCount(0)
  })

  test(`tilts its head when nothing is found, rests when nothing is planned (${width}px)`, async ({ page }, info) => {
    await open(page, 'discover', width)
    await empty(page)
    await moving(page, 'tilt')
    await expect(page.getByRole('heading', { name: 'No events to show yet.' })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`tilt-${width}.png`) })
    await page.goto('/demo.html#schedule')
    await moving(page, 'rest')
    await expect(page.getByText('Nothing planned yet.')).toBeVisible()
    await page.screenshot({ path: info.outputPath(`rest-${width}.png`) })
  })

  test(`darts off once when an event is posted (${width}px)`, async ({ page }, info) => {
    await open(page, 'post', width)
    const main = page.locator('main')
    await main.getByLabel('Event name').fill('Moonlight Sketch Walk')
    await main.getByLabel('Host name').fill('Art Club')
    await main.getByLabel('Description').fill('Bring a sketchbook and a warm layer.')
    await main.getByLabel('Location').fill('Mission Gardens')
    await pickDate(page, 'Date', '2026-11-25', main)
    await pickTime(page, 'Start', '19:00', main)
    await pickTime(page, 'End', '20:30', main)
    await page.getByRole('button', { name: /Post event/ }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Posted' })).toBeVisible()
    await moving(page, 'dart')
    await page.screenshot({ path: info.outputPath(`dart-${width}.png`) })
    await page.clock.runFor(3000)
    await expect(bird(page, 'dart')).toBeHidden()
  })
}

test('with reduced motion the bird holds still, and the dart does not show', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'discover', 390)
  await bird(page, 'sip').scrollIntoViewIfNeeded()
  await expect.poll(() => bird(page, 'sip').locator('img').evaluate(i => (i as HTMLImageElement).currentSrc)).toMatch(/bird-sip-still/)
  await page.goto('/demo.html?login#login')
  await expect.poll(() => bird(page, 'hover').locator('img').evaluate(i => (i as HTMLImageElement).currentSrc)).toMatch(/bird-hover-still/)
  await page.goto('/demo.html#post')
  await expect(page.locator('.sq-rosebird-dart')).toHaveCount(0)
})
