import { expect, test } from '@playwright/test'
import { open } from './helpers'

// Nov 29, Cyn on staging (Groups off): Post an event sat right of centre in a four-place bar.
// Without Groups the account takes the fifth place, so there are two places on each side of Post.
for (const groups of [true, false]) test(`phone bar: five even places with Post in the middle (${groups ? 'Groups on' : 'Groups off'})`, async ({ page }) => {
  if (!groups) await page.addInitScript(() => history.replaceState(null, '', location.pathname + '?nogroups' + location.hash))
  await open(page, 'discover', 390)
  const centre = async (sel: string) => { const b = (await page.locator(sel).first().boundingBox())!; return b.x + b.width / 2 }
  expect(Math.abs(await centre('.sq-nav > .sq-post') - 195)).toBeLessThan(2)
  // Five equal slots inside the bar's side padding: slot k is centred at left + (k - .5) of a fifth.
  const bar = await page.locator('.sq-nav').evaluate(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { l: r.left + parseFloat(cs.paddingLeft), w: r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) } })
  const slot = (k: number) => bar.l + bar.w * (k - .5) / 5
  expect(Math.abs(await centre('.sq-nav > .sq-tab-discover') - slot(1))).toBeLessThan(2)
  expect(Math.abs(await centre('.sq-nav > .sq-tab-schedule') - slot(4))).toBeLessThan(2)
  const fifth = groups ? '.sq-nav > .sq-tab-groups' : '.sq-nav > .sq-tab-you'
  expect(Math.abs(await centre(fifth) - slot(5))).toBeLessThan(2)
  await page.screenshot({ path: `/tmp/rc/bar-${groups ? 'groups' : 'nogroups'}.png`, clip: { x: 0, y: 700, width: 390, height: 144 } })
  if (!groups) {
    await expect(page.locator('.sq-masthead-inner > .sq-acct-btn')).toBeHidden()
    await page.locator('.sq-nav > .sq-tab-you').click()
    await expect(page.getByRole('dialog')).toBeVisible()
  }
})

// Nov 29: on an ordinary iPhone width the card's stamp keeps its size and its paper frame (no zoom).
test('phone card: the stamp is full size with its paper frame at 390px', async ({ page }) => {
  await open(page, 'discover', 390)
  const stamp = page.locator('.sq-stubs .sq-stub-stamp').first()
  expect(await stamp.evaluate(e => getComputedStyle(e).zoom)).toBe('1')
  const paper = (await stamp.locator('.sq-stamp-paper').boundingBox())!, pic = (await stamp.locator('.sq-greet').boundingBox())!
  expect(paper.width - pic.width).toBeGreaterThan(5)
  expect(pic.width).toBeGreaterThan(44)
})

// Nov 29, teammate's 400% zoom test: a 1280×720 window at 400% is a 320×180 screen. The bar stays usable and small.
test('short screen: the bar keeps every place in under a third of the height', async ({ page }) => {
  await open(page, 'discover', 390)
  await page.setViewportSize({ width: 390, height: 400 })
  const bar = (await page.locator('.sq-nav').boundingBox())!
  expect(bar.height).toBeLessThan(400 / 3)
  for (const sel of ['.sq-tab-discover', '.sq-tab-map', '.sq-post', '.sq-tab-schedule']) await expect(page.locator('.sq-nav > ' + sel)).toBeVisible()
  const tap = (await page.locator('.sq-nav > .sq-tab-map').boundingBox())!
  expect(tap.height).toBeGreaterThanOrEqual(44)
})
