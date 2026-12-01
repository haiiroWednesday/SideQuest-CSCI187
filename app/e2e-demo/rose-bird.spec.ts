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
// A flight lasts under a second of real time, and a slow runner can miss it if the test only looks at the
// bird once (Nov 30, Daven: CI failed on this now and then). So every stage and picture each bird passes
// through is written down as it happens, and the checks read that record.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const log: Record<string, { stages: string[]; srcs: string[] }> = {}
    ;(window as unknown as { __birds: typeof log }).__birds = log
    const note = (el: Element | null) => {
      const span = el?.closest?.('.sq-rosebird') as HTMLElement | null
      const act = span && [...span.classList].find(c => c.startsWith('sq-rosebird-'))?.slice('sq-rosebird-'.length)
      if (!span || !act) return
      const rec = log[act] ??= { stages: [], srcs: [] }
      const stage = span.dataset.stage, src = span.querySelector('img')?.getAttribute('src')
      if (stage && rec.stages.at(-1) !== stage) rec.stages.push(stage)
      if (src && rec.srcs.at(-1) !== src) rec.srcs.push(src)
    }
    new MutationObserver(changes => {
      for (const c of changes) {
        if (c.type === 'attributes') note(c.target as Element)
        for (const n of c.addedNodes) if (n instanceof Element) { note(n); n.querySelectorAll('.sq-rosebird, .sq-rosebird img').forEach(note) }
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-stage', 'src'] })
  })
})
const seen = (page: Page, act: string) => page.evaluate(a => (window as unknown as { __birds: Record<string, { stages: string[]; srcs: string[] }> }).__birds[a] ?? { stages: [], srcs: [] }, act)
/** The bird is decoration. It flies in when it comes into view, then settles into its loop. */
async function moving(page: Page, act: string, settledSrc = `bird-${act}.webp`) {
  const b = bird(page, act)
  // The dart rides a toast that leaves on its own real-time timer, so it may already be gone: read the record.
  if (act !== 'dart') {
    await b.scrollIntoViewIfNeeded()
    await expect(b).toHaveAttribute('aria-hidden', 'true')
  }
  await expect.poll(async () => (await seen(page, act)).stages, { message: `the ${act} bird flew` }).toContain('flying')
  await expect.poll(async () => (await seen(page, act)).srcs.some(s => /-in\.webp|bird-dart/.test(s)), { message: `the ${act} bird showed its flight` }).toBe(true)
  if (act === 'dart') return b
  await page.clock.runFor(5000)
  await expect(b).toHaveAttribute('data-stage', 'settled')
  await expect(b.locator('img')).toHaveAttribute('src', new RegExp(settledSrc.replace('.', '[^/]*\\.')))
  await expect.poll(() => b.locator('img').evaluate(i => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  return b
}

for (const width of [390, 1280]) {
  test(`hovers on sign in, sips at the end of Discover (${width}px)`, async ({ page }, info) => {
    await open(page, 'discover', width)
    const end = await moving(page, 'sip')
    await end.scrollIntoViewIfNeeded()
    const [b, p] = [await end.boundingBox(), await page.getByText("That's everything.").boundingBox()]
    // Above the words, never over them.
    expect(b!.y).toBeLessThan(p!.y)
    await page.screenshot({ path: info.outputPath(`sip-${width}.png`) })
    await page.goto('/demo.html?login#login')
    await moving(page, 'hover')
    const h = await bird(page, 'hover').boundingBox()
    // The words of the heading, not its full-width box.
    const t = await page.getByRole('heading', { name: 'Sign in' }).evaluate(el => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, height: b.height } })
    // Beside the heading, never over its words.
    // The settled bird fills the left 78% of its box; its bill stops short of the words.
    expect(h!.x + h!.width * 0.78).toBeLessThanOrEqual(t!.x + 6)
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
    // open() hides toasts for steady screenshots; this test is about the toast the bird darts from.
    await page.addStyleTag({ content: '[class*=toast]{visibility:visible!important}' })
    const main = page.locator('main')
    await main.getByLabel('Event name').fill('Moonlight Sketch Walk')
    await main.getByLabel('Host name').fill('Art Club')
    await main.getByLabel('Description').fill('Bring a sketchbook and a warm layer.')
    await main.getByLabel('Location').fill('Mission Gardens')
    await pickDate(page, 'Date', '2026-11-25', main)
    await pickTime(page, 'Start', '19:00', main)
    await pickTime(page, 'End', '20:30', main)
    await page.getByRole('button', { name: /Post event/ }).click()
    // The new event opens in full on Discover, and the "Your event is posted." toast carries the dart.
    await moving(page, 'dart')
    await expect(page).toHaveURL(/#discover\/events$/)
    await expect(page.getByRole('heading', { name: 'Moonlight Sketch Walk' }).first()).toBeInViewport()
    await expect(page.getByText('Event ID')).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`dart-${width}.png`) })
    await page.screenshot({ path: `/tmp/posted-${width}.png` })
    // A second and a half on, the dart has flown off and is gone. Its toast leaves on a real-time CSS timer,
    // so the bird may already have left with it; either way none is flying or showing.
    await page.clock.runFor(1500)
    await expect(page.locator('.sq-rosebird-dart[data-stage="flying"]')).toHaveCount(0)
    await expect(bird(page, 'dart')).toBeHidden()
  })
}

test('with reduced motion the bird holds still, and the dart does not show', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'discover', 390)
  await bird(page, 'sip').scrollIntoViewIfNeeded()
  await expect(bird(page, 'sip')).toHaveAttribute('data-stage', 'still')
  await expect(bird(page, 'sip').locator('img')).toHaveAttribute('src', /bird-sip-still/)
  await page.goto('/demo.html?login#login')
  await expect(bird(page, 'hover').locator('img')).toHaveAttribute('src', /bird-hover-still/)
  await page.goto('/demo.html#post')
  await expect(page.locator('.sq-rosebird-dart')).toHaveCount(0)
})
