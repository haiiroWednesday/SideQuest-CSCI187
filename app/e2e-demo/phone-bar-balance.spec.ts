import { expect, test } from '@playwright/test'
import { open } from './helpers'

// Nov 29, Cyn on staging (Groups off): Post an event sat right of centre in a four-place bar.
test('phone bar: Post an event is in the middle, with Groups and without', async ({ page }) => {
  await open(page, 'discover', 390)
  const centre = async (sel: string) => { const b = (await page.locator(sel).first().boundingBox())!; return b.x + b.width / 2 }
  expect(Math.abs(await centre('.sq-nav > .sq-post') - 195)).toBeLessThan(2)
  // The live site without Groups: take the Groups tab away and check again.
  await page.evaluate(() => document.querySelector('.sq-nav > .sq-tab-groups')?.remove())
  expect(Math.abs(await centre('.sq-nav > .sq-post') - 195)).toBeLessThan(2)
  // Each side balances: My Schedule sits in the middle of the right half.
  expect(Math.abs(await centre('.sq-nav > .sq-tab-schedule') - 312)).toBeLessThan(4)
  await page.screenshot({ path: '/tmp/rc/bar-3tabs.png', clip: { x: 0, y: 700, width: 390, height: 144 } })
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
